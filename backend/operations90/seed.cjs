const fs=require('node:fs')
const assert=require('node:assert/strict')
const {file,hash,save,read,client,identify,checkStructure,clone}=require('./local.cjs')
const {build,tables,counts,group}=require('./build.cjs')
const {asOf,seed}=require('./people.cjs')
const name='resifix90'
const model=k=>k[0].toLowerCase()+k.slice(1)
const describe=d=>({seed,asOf:asOf.toISOString(),hash:hash(d),counts:counts(d),
  ids:Object.fromEntries(tables.map(k=>[k,d[k].map(x=>x.id)]))})
const inventory='owned.json'
const secretFile='access.local.json'
function accountData(team,allowCreate) {
  if(!fs.existsSync(file(secretFile))&&allowCreate){
    const crypto=require('node:crypto')
    const rows=[team.managers[0],team.tech.N,team.owners.E402.person].map(u=>({
      role:u.role,fullName:u.fullName,id:u.id,identifier:u.role==='BMB'?u.email:u.phone,password:crypto.randomBytes(14).toString('base64url')}))
    fs.writeFileSync(file(secretFile),JSON.stringify(rows,null,2),{flag:'wx',mode:0o600})
  }
  return read(secretFile)
}
async function state(tx) {
  const rows=await tx.$queryRaw`SELECT tablename::text name FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"`
  assert.equal(rows.length,24)
  const out={}
  for(const {name} of rows) {
    assert(/^[A-Za-z_]+$/.test(name))
    const [r]=await tx.$queryRawUnsafe(`SELECT count(*)::int n,
      encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text COLLATE "C"),'[]')::text,'UTF8')),'hex') digest
      FROM public."${name}" t`)
    out[name]=r
  }
  return {size:Object.values(out).reduce((n,r)=>n+r.n,0),digest:hash(out)}
}
async function locked(db,dbName,fn) {
  return db.$transaction(async tx=>{
    await identify(tx,dbName)
    await checkStructure(tx)
    await tx.$executeRawUnsafe('SET LOCAL lock_timeout = \'3s\'')
    await tx.$executeRawUnsafe('LOCK TABLE '+tables.map(k=>'"'+k+'"').join(', ')+' IN EXCLUSIVE MODE')
    return fn(tx,await state(tx))
  },{timeout:45000,isolationLevel:'Serializable'})
}
async function fill(tx,data,credentials) {
  const bcrypt=require('bcrypt')
  for(const k of tables) {
    let rows=data[k]
    if(k==='User')rows=rows.map(u=>{
      const a=credentials.find(c=>c.id===u.id)
      return {...u,passwordHash:a?bcrypt.hashSync(a.password,10):'!NO_LOCAL_LOGIN'}
    })
    const result=await tx[model(k)].createMany({data:rows})
    assert.equal(result.count,rows.length)
  }
  return state(tx)
}
async function remove(tx,before,manifest) {
  assert.equal(before.digest,manifest.database.digest,'Unexpected modifications, refusing cleanup')
  for(const k of [...tables].reverse()) {
    const ids=manifest.ids[k]
    const result=await tx[model(k)].deleteMany({where:{id:{in:ids}}})
    assert.equal(result.count,ids.length)
  }
  const after=await state(tx)
  assert.deepEqual(after,manifest.before)
  return after
}
async function run(cmd) {
  const {data,team}=build()
  const plan=describe(data)
  console.log(plan.asOf,seed,plan.hash,plan.counts,group(data.IncidentTicket,t=>t.status))
  if(cmd==='preview') {
    fs.mkdirSync(file('.'),{recursive:true})
    save('preview.json',{plan,data})
    return
  }
  assert(['apply','verify','restore-test','remove'].includes(cmd))
  assert(asOf<=new Date())
  const target=cmd==='restore-test'?await clone('restore'):name
  const db=client(target)
  try {
    if(cmd==='restore-test') {
      const manifest=read(inventory)
      assert.equal(manifest.hash,plan.hash)
      assert.deepEqual(manifest.ids,plan.ids)
      const restored=await locked(db,target,(tx,before)=>remove(tx,before,manifest))
      const persisted=await state(db)
      assert.deepEqual(persisted,restored)
      const proof={target,before:manifest.database,restored,persisted}
      save('restore.json',proof)
      console.log('PASS restore',proof)
      return
    }
    const proof=await locked(db,target,async(tx,before)=>{
      if(before.size||cmd!=='apply') {
        const saved=read(inventory)
        assert.deepEqual(saved.ids,plan.ids)
        assert.equal(saved.hash,plan.hash)
        assert.equal(saved.database.digest,before.digest,'Drift detected, no changes allowed')
        if(cmd==='remove')return {removed:true,after:await remove(tx,before,saved)}
        const bcrypt=require('bcrypt')
        for(const a of accountData(team,false)){
          const u=await tx.user.findUniqueOrThrow({where:{id:a.id}})
          assert(await bcrypt.compare(a.password,u.passwordHash))
        }
        return {inserted:0,database:before}
      }
      const database=await fill(tx,data,accountData(team,true))
      assert.equal(database.size,Object.values(plan.counts).reduce((a,b)=>a+b,0))
      const manifest={...plan,before,database}
      save('pending.json',manifest)
      return {inserted:database.size,before,database}
    })
    if(proof.inserted)fs.renameSync(file('pending.json'),file(inventory))
    if(cmd==='apply')fs.appendFileSync(file('runs.jsonl'),JSON.stringify({at:new Date(),plan:plan.hash,...proof})+'\n')
    console.log('PASS',cmd,proof)
  } finally {await db.$disconnect()}
}
if(require.main===module)run(process.argv[2]||'preview').catch(e=>{
  console.error(e.code||e.name,e.meta?.message||e.message.slice(-240));process.exitCode=1
})
module.exports={state,describe}

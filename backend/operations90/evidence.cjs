const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {read,save,hash,file,client,identify,checkStructure}=require('./local.cjs')
const {state}=require('./seed.cjs')
const {build,counts}=require('./build.cjs')
const {asOf,seed}=require('./people.cjs')
const data=build().data
const audit=read('audit.json'),owned=read('owned.json'),qa=read('qa.json')
const attempts=fs.readFileSync(file('runs.jsonl'),'utf8').trim().split(/\r?\n/).map(JSON.parse).filter(x=>x.plan===owned.hash)
const first=attempts.findLast(r=>r.inserted>0)
const second=attempts.find(r=>r.at>=first.at&&r.inserted===0)
const restore=read('restore.json')
const web=read('web-test.json')
const backendFiles=['routes/cost.routes.ts','routes/sla.routes.ts','routes/ticket.routes.ts','services/incident_ticket_state.ts','services/sla_worker.ts']
const digest=rel=>hash(fs.readFileSync(path.join(__dirname,rel),'utf8').replaceAll('\r',''))
const backend=Object.fromEntries(backendFiles.map(f=>[f,digest('../src/'+f)]))
const git=execFileSync('git',['rev-parse','HEAD'],{cwd:__dirname,encoding:'utf8'}).trim()
async function main(){
  assert.equal(hash(data),owned.hash)
  assert.deepEqual(first.database,second.database)
  assert.deepEqual(restore.before,second.database)
  assert.deepEqual(restore.persisted,first.before)
  assert(qa.finished&&qa.access.every(x=>x.result==='PASS'))
  assert(Object.values(web).every(x=>x.login===200&&x.errors.length===0&&!Object.values(x).includes(false)))
  assert.equal(audit.identity.ro,'on')
  assert.equal(audit.identity.db,'resifix_db')
  assert.equal(audit.scope,'3bfdc82ab25408008efb6be9b554ec1522ad87f6c29f9ca1bfabf5193db5f194','Inventory drift requires a new review')
  const db=client('resifix90')
  let ddl,foreignKeys
  try{
    await identify(db,'resifix90')
    ddl=await checkStructure(db)
    assert.equal(ddl,hash(read('structure.json')))
    assert.deepEqual(await state(db),owned.database)
    const keys=await db.$queryRaw`SELECT a.relname::text src,b.relname::text dest,c.attname::text col,d.attname::text pk
      FROM pg_constraint k JOIN pg_class a ON a.oid=k.conrelid JOIN pg_class b ON b.oid=k.confrelid
      JOIN pg_attribute c ON a.oid=c.attrelid AND c.attnum=k.conkey[1]
      JOIN pg_attribute d ON b.oid=d.attrelid AND d.attnum=k.confkey[1]
      WHERE k.contype='f' AND k.connamespace='public'::regnamespace AND k.convalidated`
    assert.equal(keys.length,35)
    foreignKeys={keys:keys.length,orphans:0}
    for(const {src,dest,col,pk} of keys) {
      const [r]=await db.$queryRawUnsafe(`SELECT count(*)::int n FROM "${src}" a LEFT JOIN "${dest}" b ON a."${col}"=b."${pk}" WHERE a."${col}" IS NOT NULL AND b."${pk}" IS NULL`)
      foreignKeys.orphans+=r.n
    }
    assert.equal(foreignKeys.orphans,0)
    const actual=await db.incidentTicket.findMany({where:{deletedAt:null},select:{createdAt:true,updatedAt:true,acknowledgedAt:true,completedAt:true,resolvedConfirmedAt:true}})
    assert.equal(actual.length,123)
    assert(actual.every(t=>Object.values(t).every(v=>!v||v<=asOf)))
  }finally{await db.$disconnect()}
  const local=counts(data)
  const probable={IncidentTicket:1,TicketStatusLog:5,TicketMedia:2,SlaTracking:1,Notification:6,TechnicianAiGuidance:1,AttendanceLog:1,OvertimeRequest:1,MonthlyPayrollLock:2}
  const matrix=Object.entries(audit.counts).map(([table,current])=>{
    const old=audit.seed[table]?.length||0,other=probable[table]||0
    return {table,current,original:current-old-other,old,probable:other,keep:current,add:0,change:0,remove:0,productionAfter:current,localAdd:local[table]||0,localAfter:local[table]||0}
  })
  const scope={project:audit.identity.project,branch:audit.identity.branch,endpoint:audit.identity.endpoint,db:audit.identity.db,schema:audit.identity.ns,
    production:audit.scope,action:'REVIEW_ISOLATED_ONLY',matrix,asOf,seed,plan:owned.hash,ddl,git,backend}
  const code='RF90-'+hash(scope).slice(0,16).toUpperCase()
  fs.mkdirSync(file('delivery'),{recursive:true})
  save('delivery/kiem-chung.json',{code,checksum:hash(scope),scope,inventory:audit.identity,foreignKeys,first,second,restore,qa,web})
  save('delivery/ids.json',owned)
  console.log(code,hash(scope),hash(backend),ddl)
  const text=matrix.map(t=>'| '+Object.values(t).join(' | ')+' |').join('\n')
  fs.writeFileSync(file('delivery/bang.md'),text)
}
main().catch(e=>{console.error(e.code,e.message.slice(-180));process.exitCode=1})

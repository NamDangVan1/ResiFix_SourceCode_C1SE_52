const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const dir = path.resolve(__dirname,'../.cache/rf90')
const json = data=>JSON.stringify(data,(_,x)=>typeof x==='bigint'?x.toString():x)
const hash = data=>crypto.createHash('sha256').update(typeof data==='string'?data:json(data)).digest('hex')
const file = name=>path.join(dir,name)
const save = (name,data)=>fs.writeFileSync(file(name),JSON.stringify(data,null,2)+'\n')
const read = name=>JSON.parse(fs.readFileSync(file(name),'utf8'))
const names = /^(resifix90|rf90_(qa|web|restore)_[a-f0-9]{8})$/
function url(name) {
  assert(names.test(name)||name==='postgres','Only a local rehearsal database is allowed')
  const key=fs.readFileSync(file('db.key'),'utf8').trim()
  assert(/^[a-f0-9]{64}$/.test(key))
  return 'postgresql://rf90:'+key+'@127.0.0.1:56190/'+name+'?schema=public&connection_limit=4'
}
function client(name) {
  const {PrismaClient}=require('@prisma/client')
  return new PrismaClient({datasourceUrl:url(name)})
}
async function identify(db,name) {
  const [i]=await db.$queryRaw`SELECT current_database() db, current_schema() ns, current_user usr,
    current_setting('cluster_name') cluster, inet_server_addr()::text host, inet_server_port() port,
    current_setting('data_directory') dir, current_setting('neon.branch_id',true) neon`
  assert(names.test(name)||name==='postgres')
  assert.equal(i.db,name)
  assert.equal(i.usr,'rf90')
  assert.equal(i.ns,'public')
  assert.equal(i.host,'127.0.0.1/32')
  assert.equal(i.port,56190)
  assert.equal(i.cluster,'resifix90')
  assert(!i.neon)
  assert.equal(path.resolve(i.dir).toLowerCase(),file('cluster').toLowerCase())
}
async function checkStructure(db) {
  const ddl=await require('./structure.cjs')(db)
  assert.equal(hash(ddl),'b14203d74f580f60051aaf9be40d5a540c79ffd4ca5782ebca033974b7fbda6f','Unreviewed schema')
  return hash(ddl)
}
async function create(name,copy=false) {
  assert(names.test(name))
  const admin=client('postgres')
  try {
    await identify(admin,'postgres')
    if ((await admin.$queryRaw`SELECT datname FROM pg_database WHERE datname=${name}`).length) {
      assert(!copy,'A clone is never overwritten')
      return
    }
    await admin.$executeRawUnsafe('CREATE DATABASE "'+name+'" TEMPLATE '+(copy?'resifix90':'template0'))
  } finally {await admin.$disconnect()}
}
async function clone(kind) {
  const name='rf90_'+kind+'_'+crypto.randomBytes(4).toString('hex')
  await create(name,true)
  return name
}
async function init() {
  await create('resifix90')
  const db=client('resifix90')
  try {
    await identify(db,'resifix90')
    const sql=fs.readFileSync(path.join(__dirname,'local.sql'),'utf8').replaceAll('\r','')
    assert.equal(hash(sql),'05872e5e6947e4772e71ec4e598bf41e3430fb86a3f6a0a0a009b67cae078087')
    const [{n}]=await db.$queryRaw`SELECT count(*)::int n FROM pg_tables WHERE schemaname='public'`
    if(!n) await db.$transaction(async tx=>{
      for (const stmt of sql.split(';')) if(stmt.trim()) await tx.$executeRawUnsafe(stmt)
    },{timeout:30000})
    const [stats]=await db.$queryRaw`SELECT
      (SELECT count(*)::int FROM pg_tables WHERE schemaname='public') AS tables,
      (SELECT count(*)::int FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace AND convalidated) AS fk,
      (SELECT count(*)::int FROM information_schema.columns WHERE table_schema='public') AS columns`
    assert.equal(stats.tables,24)
    assert.equal(stats.fk,35)
    console.log({...stats,structure:await checkStructure(db)})
  } finally {await db.$disconnect()}
}
function isolate(name) {
  assert(names.test(name)&&name!=='resifix90')
  assert(!process.argv.some(x=>x==='--test'||x==='--test-env'))
  process.env.NODE_ENV='development'
  process.env.RESIFIX_ENV='isolated'
  process.env.DATABASE_URL=url(name)
  process.env.JWT_SECRET=crypto.randomBytes(48).toString('hex')
  for (const k of 'GEMINI_API_KEY SMTP_HOST SMTP_USER SMTP_APP_PASSWORD CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET GOOGLE_APPLICATION_CREDENTIALS FIREBASE_CONFIG'.split(' ')) process.env[k]=''
  // Block Node network clients before loading any backend code. Prisma uses its own engine with a pinned URL.
  const net=require('node:net')
  const connect=net.Socket.prototype.connect
  net.Socket.prototype.connect=function(...args) {
    const opts=Array.isArray(args[0])?args[0][0]:args[0]
    const host=typeof opts==='object'?opts.host:args[1]
    assert.equal(host,'127.0.0.1','External calls disabled')
    return connect.apply(this,args)
  }
  require('ts-node/register/transpile-only')
  const {prisma}=require('../src/db')
  assert(process.env.DATABASE_URL===url(name))
  return prisma
}
module.exports={file,hash,json,save,read,client,identify,checkStructure,clone,isolate,url}
if(require.main===module) init().catch(e=>{console.error(e.code||e.name,e.meta?.message||e.actual);process.exitCode=1})

const {clone,identify,checkStructure,isolate,read,file}=require('./local.cjs')
const {state}=require('./seed.cjs')
const assert=require('node:assert/strict')
const express=require('express')
async function app(kind) {
  const name=await clone(kind)
  const db=isolate(name)
  await identify(db,name)
  await checkStructure(db)
  assert.deepEqual(await state(db),read('owned.json').database)
  assert(!(await db.user.count({where:{fcmToken:{not:null}}})))
  const api=require('../src/routes').default
  const {slaWorker:sla}=require('../src/services/sla_worker')
  const {aiWorker:ai}=require('../src/services/ai_worker')
  const {technicianGuidanceWorker:guidance}=require('../src/services/technician_guidance_worker')
  const web=express()
  web.use((req,res,next)=>{
    if(req.hostname!=='127.0.0.1'||(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:5190'))return res.sendStatus(403)
    res.setHeader('Content-Security-Policy',"connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:")
    res.setHeader('Cache-Control','no-store')
    next()
  })
  web.use(express.json({limit:'10mb'}))
  web.use('/api',(req,res,next)=>{
    if(/^\/(ai|upload)(\/|$)|^\/auth\/otp|^\/tickets\/transcribe-voice/.test(req.path))
      return res.status(503).json({message:'Dịch vụ ngoài đã tắt trên bản thử cục bộ.'})
    next()
  },api)
  web.use(express.static(file('web')))
  const server=await new Promise((ok,fail)=>{
    const s=web.listen(kind==='web'?5190:0,'127.0.0.1',()=>ok(s))
    s.once('error',fail)
  })
  const origin='http://127.0.0.1:'+server.address().port
  const stop=async()=>{
    for(const w of [sla,ai,guidance])w.stop()
    server.close()
    await db.$disconnect()
  }
  return {name,db,origin,sla,ai,guidance,stop}
}
module.exports=app
if(require.main===module)app('web').then(({name,origin,stop})=>{
  console.log('READY',name,origin)
  process.once('SIGINT',stop)
  process.once('SIGTERM',stop)
}).catch(e=>{console.error(e.name,e.code,e.message.slice(-140));process.exitCode=1})

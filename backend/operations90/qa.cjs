const assert=require('node:assert/strict')
const {read,save,client,hash,url}=require('./local.cjs')
const {state}=require('./seed.cjs')
const {build,stages}=require('./build.cjs')
const {day,date,asOf}=require('./people.cjs')
const app=require('./app.cjs')
const {data,team}=build()
const creds=read('access.local.json')
const report={at:new Date(),calls:[],access:[],logins:{},ranges:{},pay:[]}
const month=day(0).slice(0,7)
const ids=rows=>rows.map(x=>x.id).sort()
const money=(rows,field)=>rows.reduce((s,x)=>s+Number(x[field]),0)
function expectedPay(t,period) {
  const sessions=data.AttendanceLog.filter(a=>a.technicianId===t.id&&a.checkOut&&a.date.startsWith(period))
  const overtime=data.OvertimeRequest.filter(o=>o.technicianId===t.id&&o.status==='APPROVED'&&o.date.startsWith(period))
  let reg=0,ot=0
  const at=(d,h)=>Date.parse(d+'T'+h+':00+07:00')
  for(const a of sessions) {
    const [f,e]=a.shiftScheduled.split(' - ')
    const start=at(a.date,f),end=at(a.date,e)+(e<f?86400000:0)
    reg+=Math.max(0,Math.min(end,+a.checkOut)-Math.max(start,+a.checkIn))/3600000
    for(const o of overtime) {
      const lo=Math.max(end,at(o.date,o.fromTime)),hi=Math.min(+a.checkOut,at(o.date,o.toTime))
      ot+=Math.min(o.approvedHours,Math.max(0,hi-lo)/3600000)
    }
  }
  const regularPay=Math.round(reg*5000000/180),otPay=Math.round(ot*7500000/180)
  return {fullName:t.fullName,regularHours:reg,otHours:ot,regularPay,otPay,totalSalary:regularPay+otPay}
}
async function test() {
  for(const bad of ['neondb','resifix_db','postgres?host=other','resifix90/../../public'])assert.throws(()=>url(bad))
  const {name,origin,db,sla,ai,guidance,stop}=await app('qa')
  report.database=name
  const tokens={}
  async function call(role,path,expected=200,body,method=body?'POST':'GET'){
    const res=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',
      ...(tokens[role]?{Authorization:'Bearer '+tokens[role]}:{})},body:body?JSON.stringify(body):undefined})
    const payload=await res.json()
    report.calls.push([role,method,path,res.status])
    if(expected)assert.equal(res.status,expected,role+' '+path+' '+(payload.message||''))
    return expected?payload:res.status
  }
  const B='BMB',T='TECHNICIAN',R='RESIDENT'
  const patch=(role,path,body,code=200)=>call(role,path,code,body,'PATCH')
  const [fresh,other,assigned,,pending,late,done,,,,kitchen]=data.IncidentTicket
  const tech=team.tech.N,resident=team.owners.E402.person
  try {
    for(const {identifier,password,id,role} of creds) {
      const login=await call(role,'/auth/login',200,{identifier,password})
      assert.equal(login.user.role,role)
      tokens[role]=login.token
      const me=await call(role,'/auth/me')
      assert.equal(me.user.id,id)
      const inbox=await call(role,'/notifications')
      const unread=await call(role,'/notifications?unreadOnly=true')
      const own=data.Notification.filter(n=>n.userId===id)
      assert.equal(inbox.total,own.length)
      assert.equal(inbox.notifications.length,Math.min(50,own.length))
      assert.deepEqual(ids(unread.notifications),ids(own.filter(n=>!n.isRead)))
      assert.equal(inbox.unreadCount,unread.notifications.length)
      const visible=data.IncidentTicket.filter(t=>role===B||t.residentId===id||t.assignedTechId===id)
      const list=(await call(role,'/tickets')).tickets
      assert.deepEqual(ids(list),ids(visible))
      assert(list.every(t=>!t.media.length&&!t.arrivalPhotoUrl))
      for(const status of stages) {
        const filtered=(await call(role,'/tickets?status='+status)).tickets
        assert.deepEqual(ids(filtered),ids(visible.filter(t=>t.status===status)))
      }
      const timeline=await call(role,'/tickets/'+kitchen.id+'/timeline')
      assert(timeline.timeline)
      const cost=(await call(role,'/costs/ticket/'+kitchen.id)).cost
      assert.equal(cost.totalCost,26000)
      report.logins[role]={tickets:list.length,notifications:inbox.total,unread:inbox.unreadCount}
      if(role===B) {
        for(const range of [1,7,30,90]) {
          const min=day(range-1)
          const selected=list.filter(t=>date(new Date(t.createdAt))>=min)
          const stats=await call(B,'/costs/admin/report?fromDate='+min+'&toDate='+day(0))
          const rows=data.RepairMaterialCost.filter(c=>c.status==='APPROVED')
          assert.equal(stats.totalApprovedAmount,money(rows.filter(c=>c.createdAt.toISOString().slice(0,10)>=min),'totalCost'))
          assert.equal(selected.length,data.IncidentTicket.filter(t=>date(t.createdAt)>=min).length)
          report.ranges[range]={tickets:selected.length,closed:selected.filter(t=>t.status==='CLOSED').length,
            spentVN:money(rows.filter(c=>date(c.createdAt)>=min),'totalCost'),spentAPI:stats.totalApprovedAmount}
        }
      }
    }
    const unread=data.Notification.find(n=>!n.isRead&&n.userId===team.managers[0].id)
    await patch(R,'/notifications/'+unread.id+'/read',{},404)
    await patch(B,'/notifications/'+unread.id+'/read',{})
    const rooms=await call(B,'/management/apartments')
    assert.equal(rooms.totalRooms,75)
    assert.equal(rooms.occupiedRooms,65)
    assert.equal((await call(R,'/management/my-apartment')).apartment.apartmentCode,'E402')
    assert.equal((await call(R,'/management/apartments/E402/repairs?all=false')).repairs.length,4)
    await call(R,'/management/apartments/G201/repairs',403)
    await call(T,'/management/apartments',403)
    await call(R,'/payroll/admin/summary',403)
    await call(R,'/tickets/'+other.id+'/timeline',404)
    await call(R,'/costs/ticket/'+pending.id,403)
    await call(T,'/costs/ticket/'+pending.id,403)
    for(const [role,path] of [[T,'/tickets/'+other.id+'/timeline'],[R,'/sla/status/'+other.id],[T,'/sla/status/'+other.id]]) {
      const status=await call(role,path,null)
      report.access.push({role,path,status,result:status===403||status===404?'PASS':'FAIL'})
    }
    const onDuty=(await call(B,'/tickets/technicians/on-duty')).technicians.filter(x=>x.isEligibleForAssignment)
    assert(onDuty.some(t=>t.id===tech.id))
    report.onDuty=onDuty.map(t=>t.fullName)
    const eligibility=require('../src/services/technician_eligibility.service')
    for(const row of data.IncidentTicket.filter(x=>x.assignedAt)){
      const t=data.User.find(u=>u.id===row.assignedTechId)
      const att=data.AttendanceLog.find(a=>a.technicianId===t.id&&a.checkIn<=row.assignedAt&&(!a.checkOut||row.assignedAt<a.checkOut))
      assert(eligibility.isWithinOfficialShiftInterval(att.date,att.shiftScheduled,row.assignedAt))
    }
    const shift=await call(T,'/schedule/my-schedule')
    assert.equal(shift.approvedLeaves.length,1)
    const logs=await call(T,'/payroll/my-attendance')
    assert.equal(logs.logs.length,data.AttendanceLog.filter(a=>a.technicianId===tech.id).length)
    const summary=await call(B,'/payroll/admin/summary?month='+month)
    const personal=(await call(T,'/payroll/my-salary?month='+month)).payroll
    assert(!summary.isLocked&&!personal.isLocked)
    for(const t of Object.values(team.tech)){
      const expected=expectedPay(t,month)
      const api=summary.payrolls.find(p=>p.techId===t.id)
      for(const [key,value] of Object.entries(expected))assert.equal(api[key],value,t.fullName+' '+key)
      report.pay.push(expected)
    }
    assert.equal(summary.totalPayout,money(report.pay,'totalSalary'))
    assert.equal(personal.totalSalary,report.pay[0].totalSalary)
    report.total=summary.totalPayout
    const manual=await call(B,'/payroll/admin/lock-month',200,{month:'2026-11'})
    const automatic=await call(B,'/payroll/admin/summary?month=2026-10')
    assert.equal(manual.lockRecord.lockedById,team.managers[0].id)
    assert.equal(automatic.lockRecord.lockedById,null)
    const locks=await db.monthlyPayrollLock.findMany({orderBy:{month:'asc'}})
    assert.equal(locks.length,2)
    report.locks=locks.map(l=>({month:l.month,total:Number(l.totalPayout),auto:!l.lockedById}))
    for(const l of locks) assert.equal(Number(l.totalPayout),money(Object.values(team.tech).map(t=>expectedPay(t,l.month)),'totalSalary'))
    await call(B,'/payroll/admin/lock-month',409,{month:'2026-11'})
    await call(B,'/payroll/admin/lock-month',400,{month})
    assert.deepEqual(locks,await db.monthlyPayrollLock.findMany({orderBy:{month:'asc'}}))
    const total=await call(B,'/costs/admin/report')
    assert.equal(total.pendingCount,1)
    assert.equal(total.totalPendingCost,319000)
    assert.equal(total.totalApprovedCost,total.totalApprovedAmount)
    assert.equal(total.tickets.find(t=>t.status==='PENDING_APPROVAL').ticketId,pending.id)
    assert.equal(total.totalRecords,data.RepairMaterialCost.length)
    assert.equal(total.totalApprovedAmount,report.ranges[90].spentVN)
    const o=data.OvertimeRequest.find(o=>o.status==='PENDING')
    await patch(B,'/payroll/admin/overtime/'+o.id,{status:'APPROVED',approvedHours:1})
    const after=await call(B,'/payroll/admin/summary?month='+month)
    assert.equal(after.totalPayout-summary.totalPayout,Math.round((report.pay[0].otHours+1)*7500000/180)-report.pay[0].otPay)
    report.otAfter=after.totalPayout
    const approved=await patch(B,'/costs/admin/ticket/'+pending.id+'/review',{status:'APPROVED',reviewNote:'Duyệt đủ hai đèn và nguồn theo dự toán.'})
    assert.equal(approved.cost.totalCost,319000)
    const before=await db.notification.count()
    try{
      sla.start()
      ai.start()
      guidance.start()
      await sla.runCheckCycle()
      await ai.pollPendingTickets()
      await guidance.pollPendingTasks()
      const once=await db.notification.count()
      const dashboard=await call(B,'/sla/admin/dashboard')
      assert.equal(dashboard.activeTrackings.length,5)
      assert.equal(dashboard.breachedCount,dashboard.summary.breachedCount)
      const twice=await db.notification.count()
      assert.equal(twice,once)
      const sent=await db.notification.findMany({where:{eventKey:{startsWith:'sla:'}}})
      assert.equal(sent.length,once-before)
      assert.deepEqual(ids(sent.filter(n=>n.ticketId===late.id).map(n=>({id:n.userId}))),[late.assignedTechId,...team.managers.map(u=>u.id)].sort())
      assert(sent.every(n=>!n.fcmSent&&[...team.managers.map(m=>m.id),data.IncidentTicket.find(t=>t.id===n.ticketId).assignedTechId].includes(n.userId)))
      assert.equal(await db.technicianAiGuidance.count(),0)
      report.worker={before,once,twice,summary:dashboard.summary}
    }finally{sla.stop();ai.stop();guidance.stop()}
    await patch(R,'/tickets/'+fresh.id+'/assign',{assignedTechId:tech.id},403)
    await patch(B,'/tickets/'+fresh.id+'/assign',{assignedTechId:team.tech.D.id},409)
    await patch(B,'/tickets/'+fresh.id+'/assign',{assignedTechId:tech.id,finalCategory:'PLUMBING',finalPriority:'MEDIUM',bmbAdminNote:'Chị Hà ở nhà đến 8 giờ. Huy kiểm tra van trước khi mở lại nước.'})
    await patch(T,'/tickets/'+fresh.id+'/acknowledge',{})
    await patch(T,'/tickets/'+fresh.id+'/arrive',{},400)
    await patch(T,'/tickets/'+fresh.id+'/complete',{proofImageUrls:[]},400)
    await patch(R,'/tickets/'+fresh.id+'/close',{ratingStars:5},400)
    await patch(R,'/tickets/'+done.id+'/close',{ratingStars:5,ratingComment:'Sáng nay tôi giặt thêm một lượt, sàn không bị trào nữa.'})
    assert.equal(await db.ticketMedia.count(),0)
    assert.equal((await db.incidentTicket.findUnique({where:{id:done.id}})).status,'CLOSED')
    const old=data.IncidentTicket.find(t=>t.status==='CLOSED'&&t.residentId===resident.id)
    const tracking=await db.slaTracking.findUnique({where:{ticketId:old.id}})
    const fetched=(await call(R,'/sla/status/'+old.id)).sla
    report.historical={ticket:old.ticketCode,before:tracking.slaStatus,after:fetched.slaStatus}
    assert.equal(fetched.slaStatus,tracking.slaStatus)
    assert(report.access.every(row=>row.result==='PASS'))
    const base=client('resifix90')
    try{assert.deepEqual(await state(base),read('owned.json').database)}finally{await base.$disconnect()}
    report.finished=true
  }finally{await stop();save('qa.json',report)}
}
test().then(()=>console.log({...report,calls:report.calls.length})).catch(e=>{
  console.error(e.name,e.message.slice(-240),e.stack.split('\n').filter(l=>l.includes('qa.cjs')).slice(-2))
  process.exitCode=1
})

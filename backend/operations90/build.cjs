const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {asOf,at,plus,day,date,id,random,makePeople}=require('./people.cjs')
const shifts=require('./shifts.cjs')
const tables=['BuildingArea','SystemSetting','Apartment','User','ResidencyRecord','AttendanceLog','ShiftScheduleRequest',
  'OvertimeRequest','IncidentTicket','TicketStatusLog','SlaTracking','RepairMaterialCost','MaterialItem','Notification']
const stages=['PENDING','ASSIGNED','IN_PROGRESS','COMPLETED','CLOSED']
const times={HIGH:[15,30,240],MEDIUM:[30,60,720],LOW:[60,120,1440]}
const group=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,a])=>[k,a.length]))
const counts=d=>Object.fromEntries(tables.map(t=>[t,d[t].length]))
function build() {
  const data=Object.fromEntries(tables.map(t=>[t,[]]))
  const team=makePeople(data)
  const {tech,owners,managers,areas}=team
  const needs=Object.fromEntries(Object.keys(tech).map(k=>[k,new Set()]))
  const stories=fs.readFileSync(path.join(__dirname,'stories.txt'),'utf8').trim().split(/\r?\n/).slice(1)
  const loads={}
  for(const [i,line] of stories.entries()){
    const [age,hm,key,where,p,title,description,repair,admin,items,comment,phase]=line.split('|').map(x=>x.trim())
    const ago=Number(age),deferred=phase==='1'
    const status=!phase||deferred?'CLOSED':phase
    const stage=stages.indexOf(status)
    assert(stage>=0&&title&&description&&!!repair===(stage>=3),line)
    const createdAt=at(ago,hm),t=tech[key],priority={H:'HIGH',M:'MEDIUM',L:'LOW'}[p]
    const manager=hm>='06:00'&&hm<'18:00'?managers[0]:managers[1]
    const area=areas[where]
    const candidates=Object.values(owners).filter(({person:r})=>r.createdAt<createdAt&&r.apartmentCode!=='E402'&&(!area||r.buildingBlock===area.buildingBlock))
    candidates.sort((a,b)=>((loads[a.person.id]||0)-(loads[b.person.id]||0))||random(title+a.person.id,100000)-random(title+b.person.id,100000))
    const {person:r,apt}=where==='-'||area?candidates[random(title,Math.min(8,candidates.length))]:owners[where]
    loads[r.id]=(loads[r.id]||0)+1
    const code='#RF-2026-'+(100000+random(title,900000))
    const ticketId=id('ticket',title),locationNote=area?area.areaName:'Căn hộ '+apt.apartmentCode+' · '+apt.buildingBlock
    const assignedAt=stage?plus(createdAt,3+random('assign'+title,8)):null
    const ack=stage>=2?plus(assignedAt,2+random('ack'+title,5)):null
    const arrival=ack?plus(ack,4+random('arrival'+title,11)):null
    const workStart=deferred?at(ago-1,key==='K'?'11:10':'15:25'):arrival
    const completedAt=stage>=3?plus(workStart,(items?35:18)+random('work'+title,24)):null
    let closed=stage===4?plus(completedAt,12+random('rate'+title,135)):null
    if(closed&&plus(closed,420).getUTCHours()<6)closed=at(ago-1,'08:'+String(10+random(title,48)))
    if(title.startsWith('Nước đọng góc trái'))closed=at(ago,'19:18')
    if(title.startsWith('Điều hòa nhỏ nước'))closed=at(ago-1,'19:02')
    if(assignedAt) {
      const shiftAgo=ago+(hm<t.shiftName.slice(0,5)?1:0)
      needs[key].add(shiftAgo)
      if(deferred)needs[key].add(ago-1)
    }
    const ratingStars=closed?Number(comment?.[0]||[5,4,5,5,4,4,5,3,5,5,4][random('stars'+title,11)]):null
    const note=admin||null
    const ticket={id:ticketId,ticketCode:code,title,description,locationNote,areaId:area?.id||null,apartmentId:area?null:apt.id,
      residentId:r.id,status,aiStatus:'MANUAL_REVIEW',isAiValidJson:false,isAiFallbackManual:true,
      finalCategory:stage?t.specialty:null,finalPriority:stage?priority:null,bmbAdminNote:note,
      assignedTechId:stage?t.id:null,bmbApprovedById:stage?manager.id:null,assignedAt,acknowledgedAt:arrival,
      techRepairNote:repair||null,completedAt,resolvedConfirmedAt:closed,ratingStars,ratingComment:comment?.slice(2)||null,
      createdAt,updatedAt:closed||completedAt||arrival||assignedAt||createdAt}
    data.IncidentTicket.push(ticket)
    let previous=null
    function log(when,user,toStatus,label,detail){
      data.TicketStatusLog.push({id:id('log',ticketId+label),ticketId,createdAt:when,changedById:user.id,
        fromStatus:previous,toStatus,title:label,note:detail})
      previous=toStatus
    }
    function notify(when,user,type,label,message,read=true){
      const eventKey=ticketId+':'+type+':'+when.getTime()
      data.Notification.push({id:id('notice',eventKey+user.id),userId:user.id,ticketId,eventKey,type,
        createdAt:when,title:label+' · '+code,message,isRead:read,fcmSent:false})
    }
    log(createdAt,r,'PENDING','Cư dân báo sự cố',description)
    notify(createdAt,manager,'AI_TIMEOUT_ALERT','Cần phân loại sự cố',locationNote+' · '+title,stage>0)
    if(assignedAt){
      log(assignedAt,manager,'ASSIGNED','Phân công '+t.fullName,note||t.fullName+' phụ trách kiểm tra tại '+locationNote+'.')
      notify(assignedAt,t,'TASK_ASSIGNED','Việc mới tại '+locationNote,title+'. '+(note||'Liên hệ người báo trước khi kiểm tra.'),stage!==1)
      notify(assignedAt,r,'STATUS_UPDATED','Đã phân công kỹ thuật viên',t.fullName+' phụ trách xử lý “'+title+'”.',stage>1)
    }
    if(ack){
      log(ack,t,'IN_PROGRESS','Đã nhận việc',t.fullName+' đã nhận yêu cầu.')
      notify(ack,r,'STATUS_UPDATED','Kỹ thuật viên đã nhận việc',t.fullName+' đang đến '+locationNote+'.')
      log(arrival,t,'IN_PROGRESS','Kỹ thuật viên đến hiện trường',t.fullName+' bắt đầu kiểm tra tại '+locationNote+'.')
      notify(arrival,r,'STATUS_UPDATED','Kỹ thuật viên đã tới',t.fullName+' đang kiểm tra “'+title+'”.',stage>2)
    }
    if(items) {
      const costId=id('cost',ticketId),proposed=plus(workStart,7),reviewedAt=stage>=3?plus(proposed,9):null
      let totalCost=0
      for(const row of items.split(';')){
        const [name,unit,qty,price]=row.split(',')
        const quantity=Number(qty),unitPrice=Number(price),totalPrice=quantity*unitPrice
        assert(Number.isInteger(totalPrice)&&totalPrice>0)
        totalCost+=totalPrice
        data.MaterialItem.push({id:id('item',costId+name),costId,materialName:name,materialCode:'VT-'+id('mat',name).slice(0,6).toUpperCase(),
          unit,quantity,unitPrice,totalPrice})
      }
      assert(totalCost<500000)
      data.RepairMaterialCost.push({id:costId,ticketId,ticketCode:code,proposedById:t.id,proposedByName:t.fullName,
        totalCost,otherCost:0,createdAt:proposed,status:reviewedAt?'APPROVED':'PENDING',updatedAt:reviewedAt||proposed,
        ...(reviewedAt?{reviewedAt,reviewedById:manager.id,reviewedByName:manager.fullName,reviewNote:'Duyệt theo số lượng và đơn giá đề xuất.'}:{})})
      if(reviewedAt)log(reviewedAt,manager,'IN_PROGRESS','Đã duyệt vật tư',items.split(';').map(x=>x.split(',')[0]).join(', ')+' · '+totalCost.toLocaleString('vi-VN')+' đồng.')
      if(!completedAt)ticket.updatedAt=proposed
    }
    if(completedAt){
      log(completedAt,t,'COMPLETED','Hoàn tất sửa chữa',repair)
      notify(completedAt,r,'STATUS_UPDATED','Mời kiểm tra kết quả',title+'. '+repair,!!closed)
    }
    if(closed){
      log(closed,r,'CLOSED','Cư dân đã nghiệm thu',ratingStars+' sao'+(comment?' · '+ticket.ratingComment:''))
      notify(closed,t,'TICKET_CLOSED','Cư dân đã xác nhận',title+' · '+ratingStars+' sao.'+(ticket.ratingComment?' '+ticket.ratingComment:''),ago>3)
    }
    const [resp,assign,resolve]=times[priority]
    const deadlines=[resp,assign,resolve].map(v=>plus(createdAt,v))
    const current=deadlines[Math.min(stage,2)]
    const elapsed=((closed||completedAt||asOf)-createdAt)/(current-createdAt)
    const tier=completedAt?0:elapsed>=1?(asOf-current>7200000?3:2):elapsed>=0.8?1:0
    data.SlaTracking.push({id:id('sla',ticketId),ticketId,ticketCode:code,priority,status,
      responseDeadline:deadlines[0],assignmentDeadline:deadlines[1],resolutionDeadline:deadlines[2],
      slaStatus:elapsed>=1?'BREACHED':tier?'AT_RISK':'ON_TRACK',escalationTier:tier,isPaused:false,
      createdAt,updatedAt:tier?asOf:ticket.updatedAt})
  }
  shifts(data,team,needs)
  validate(data,team)
  return {data,team}
}
function validate(d,team) {
  for(const k of tables){
    assert.equal(new Set(d[k].map(x=>x.id)).size,d[k].length,k)
    for(const row of d[k]) for(const [field,value] of Object.entries(row))
      if(value instanceof Date&&!field.endsWith('Deadline'))assert(value<=asOf,k+' future '+value)
  }
  for (const field of ['description','title','ticketCode'])assert.equal(new Set(d.IncidentTicket.map(x=>x[field])).size,d.IncidentTicket.length)
  for(const t of d.IncidentTicket){
    const history=d.TicketStatusLog.filter(x=>x.ticketId===t.id)
    const residence=d.ResidencyRecord.find(r=>r.residentId===t.residentId)
    assert(residence.moveInDate<t.createdAt&&(!residence.moveOutDate||residence.moveOutDate>t.createdAt))
    assert(t.areaId?team.areas&&d.BuildingArea.some(a=>a.id===t.areaId&&a.buildingBlock===residence.buildingBlock):residence.apartmentId===t.apartmentId)
    assert.equal(history.at(-1).toStatus,t.status)
    assert.deepEqual(history.filter(l=>l.fromStatus!==l.toStatus).map(l=>l.toStatus),stages.slice(0,stages.indexOf(t.status)+1))
    assert.equal(!!t.ratingStars,t.status==='CLOSED')
    assert.equal(!!t.techRepairNote,!!t.completedAt)
    for(const [i,l] of history.entries()){
      assert(!i||l.createdAt>history[i-1].createdAt,t.title)
      assert(l.createdAt<=t.updatedAt)
      if(l.changedById===t.assignedTechId||l.toStatus==='ASSIGNED'){
        const session=d.AttendanceLog.find(a=>a.technicianId===t.assignedTechId&&a.checkIn<=l.createdAt&&(!a.checkOut||a.checkOut>=l.createdAt))
        assert(session,t.title+' '+l.createdAt.toISOString())
        const [start,end]=session.shiftScheduled.split(' - ')
        const current=plus(l.createdAt,420).toISOString().slice(11,16)
        assert(start<end?current>=start&&current<end:current>=start||current<end,t.title)
        assert(!d.ShiftScheduleRequest.some(s=>s.techId===t.assignedTechId&&s.type==='LEAVE'&&s.date===session.date))
      }
    }
    for(const n of d.Notification.filter(x=>x.ticketId===t.id)){
      assert(history.some(l=>+l.createdAt===+n.createdAt))
      assert([t.assignedTechId,t.residentId,...team.managers.map(u=>u.id)].includes(n.userId))
    }
  }
  for(const c of d.RepairMaterialCost){
    const t=d.IncidentTicket.find(t=>t.id===c.ticketId)
    assert(t.acknowledgedAt<c.createdAt&&(!c.reviewedAt||c.reviewedAt<t.completedAt))
    assert.equal(c.totalCost,c.otherCost+d.MaterialItem.filter(x=>x.costId===c.id).reduce((a,b)=>a+b.unitPrice*b.quantity,0))
  }
}
module.exports={build,counts,group,tables,stages}

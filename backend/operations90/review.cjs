// Build a portable, offline review. Only simulated content and screenshots from the local app.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {file,read,hash}=require('./local.cjs')
const {build,group,stages}=require('./build.cjs')
const {date,day,plus,asOf}=require('./people.cjs')
const {data:d,team}=build()
const qa=read('qa.json'),web=read('web-test.json')
assert(qa.finished&&read('owned.json').hash===hash(d))
const out=file('delivery')
fs.mkdirSync(out,{recursive:true})
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const n=x=>Number(x).toLocaleString('vi-VN')
const money=x=>n(x)+' đ'
const dd=t=>date(t).slice(5).split('-').reverse().join('/')
const hh=t=>plus(t,420).toISOString().slice(11,16)
const person=uid=>d.User.find(u=>u.id===uid)?.fullName
const table=(headers,rows)=>'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const labels=['Chờ giao','Đã giao','Đang xử lý','Chờ nghiệm thu','Đã đóng']
const picks=[0,2,6,10,4,9,3,15,5,8,11,7]
const stories=d.IncidentTicket
const rank=t=>picks.indexOf(stories.indexOf(t))
const ordered=[...picks.map(i=>stories[i]),...stories.filter(t=>rank(t)<0).sort((a,b)=>b.createdAt-a.createdAt)]
const stats=group(stories,t=>t.status)
const daily=group(stories,t=>date(t.createdAt))
const cost=t=>d.RepairMaterialCost.find(c=>c.ticketId===t.id)
const log=t=>d.TicketStatusLog.filter(l=>l.ticketId===t.id)
const tech=team.tech.N
const jobs=stories.filter(t=>t.assignedTechId===tech.id&&date(t.createdAt)===day(7))
const session=d.AttendanceLog.find(a=>a.technicianId===tech.id&&a.date===day(7))
const ot=d.OvertimeRequest.find(a=>a.technicianId===tech.id&&a.date===day(7))
const pay=qa.pay[0]
const timeline=[
  [session.checkIn,'Vào ca','Ca chính thức từ 06:00 đến 14:00'],
  ...jobs.flatMap(t=>log(t).filter(l=>l.changedById===tech.id||l.toStatus==='ASSIGNED').map(l=>[l.createdAt,l.toStatus==='ASSIGNED'?'Được giao việc':l.title,t.locationNote+' · '+t.title])),
  [ot.createdAt,'Đề nghị tăng ca',ot.reason],[ot.reviewedAt,'BMB duyệt tăng ca',ot.fromTime+' – '+ot.toTime],
  [session.checkOut,'Ra ca','Ghi nhận 8 giờ thường và 1,5 giờ tăng ca.'],
].sort((a,b)=>a[0]-b[0])
const screens={
  BMB:['Bảng điều phối','BMB'], 'BMB-pending':['Bộ lọc chờ giao','BMB'],'BMB-inbox':['Tin chưa đọc','BMB'],
  'BMB-homes':['Căn hộ','BMB'],'BMB-pay':['Kỳ lương','BMB'],'BMB-cost':['Vật tư','BMB'],'BMB-ot':['Duyệt OT','BMB'],'BMB-sla':['Giám sát SLA','BMB'],
  TECHNICIAN:['Ca sáng','TECHNICIAN'],'TECHNICIAN-assigned':['Chờ nhận việc','TECHNICIAN'],'TECHNICIAN-detail':['Chi tiết công việc','TECHNICIAN'],
  RESIDENT:['Căn E402','RESIDENT'],'RESIDENT-done':['Chờ nghiệm thu','RESIDENT'],'RESIDENT-detail':['Lịch sử sửa chữa','RESIDENT'],'RESIDENT-cost':['Chi phí công khai','RESIDENT']
}
function story(t,i) {
  const c=cost(t),s=d.SlaTracking.find(x=>x.ticketId===t.id),index=stages.indexOf(t.status)
  const line=log(t).map(l=>`<li><time>${dd(l.createdAt)} · ${hh(l.createdAt)}</time><div><strong>${esc(l.title)}</strong><em>${esc(person(l.changedById))}</em><p>${esc(l.note)}</p></div></li>`).join('')
  const material=c?'<h4>'+(c.status==='PENDING'?'Chờ duyệt':'Chi phí đã duyệt')+' · '+money(c.totalCost)+'</h4>'+
    table(['Vật tư','Đơn vị','SL','Đơn giá','Thành tiền'],d.MaterialItem.filter(x=>x.costId===c.id).map(x=>[x.materialName,x.unit,x.quantity,money(x.unitPrice),money(x.totalPrice)])):'<p class="sub">Chưa ghi nhận chi phí vật tư.</p>'
  return `<details class="story" data-status="${index}" data-pick="${i<12?1:0}" ${i===0?'open':''}><summary><span class="serial">${String(i+1).padStart(2,'0')}</span><div><small>${dd(t.createdAt)} · ${hh(t.createdAt)} &nbsp; / &nbsp; ${esc(t.locationNote)} &nbsp; / &nbsp; ${t.ticketCode}</small><h3>${esc(t.title)}</h3></div><span class="pill s${index}">${labels[index]}</span></summary>
    <div class="detail"><div class="meta"><b>${person(t.residentId)}</b> báo &nbsp;·&nbsp; ${person(t.assignedTechId)||'Chưa chỉ định kỹ thuật viên'} &nbsp;·&nbsp; ${s.slaStatus==='BREACHED'?'<b class="late">Quá hạn</b>':'Trong hạn'} &nbsp;·&nbsp; Hạn xử lý ${dd(s.resolutionDeadline)} lúc ${hh(s.resolutionDeadline)}</div>
    <ol>${line}</ol>${material}</div></details>`
}
const counts=stages.map((s,i)=>'<div><b>'+stats[s]+'</b>'+labels[i]+'</div>').join('')
const bars=Array.from({length:90},(_,i)=>{
  const k=day(89-i),value=daily[k]||0
  return '<span title="'+k+' · '+value+' phiếu" style="height:'+Math.max(3,value*19)+'%" class="'+(value>3?'rain':value?'':'quiet')+'"></span>'
}).join('')
const screenshots=Object.entries(screens).map(([key,[title,role]],i)=>{
  assert(web[role].login===200)
  const content=fs.readFileSync(file('screens/'+key+'.png')).toString('base64')
  return `<figure data-role="${role}" id="shot-${i}" ${i?'hidden':''}><img alt="${title}" loading="lazy" src="data:image/png;base64,${content}"><figcaption>${title} · Web cục bộ · 17/12/2026</figcaption></figure>`
}).join('')
const buttons=Object.entries(screens).map(([key,[title,role]],i)=>'<button data-role="'+role+'" data-i="'+i+'">'+title+'</button>').join('')
const sections={
  counts,bars,stories:ordered.map(story).join(''),screenshots,buttons,
  ranges:table(['Khoảng thời gian','Tiếp nhận','Đã đóng','Vật tư đã duyệt'],Object.entries(qa.ranges).map(([k,v])=>[k==='1'?'Hôm nay':k+' ngày',v.tickets,v.closed,money(v.spentVN)])),
  day:table(['Giờ','Hoạt động','Chi tiết'],timeline.map(([t,label,text])=>[hh(t),label,esc(text)])),
  salaries:table(['Kỹ thuật viên','Phiếu','Giờ thường','Giờ OT','Lương thường','Tiền OT','Tổng tạm tính'],qa.pay.map(p=>[p.fullName,stories.filter(t=>person(t.assignedTechId)===p.fullName).length,n(p.regularHours),n(p.otHours),money(p.regularPay),money(p.otPay),'<b>'+money(p.totalSalary)+'</b>'])),
  weekday:dd(asOf),quiet:90-Object.keys(daily).length,total:money(qa.total),pay:money(pay.totalSalary),reg:money(pay.regularPay),ot:money(pay.otPay),
  hours:pay.regularHours,overtime:n(pay.otHours),after:money(qa.otAfter),first:money(qa.ranges[90].spentVN),
  pending:money(d.RepairMaterialCost.find(c=>c.status==='PENDING').totalCost),
  login:table(['Vai trò','Tài khoản hư cấu','Phiếu','Thông báo','Chưa đọc'],Object.entries(qa.logins).map(([r,a])=>[{BMB:'Ban quản lý',TECHNICIAN:'Kỹ thuật viên',RESIDENT:'Cư dân'}[r],web[r].user,a.tickets,a.notifications,a.unread]))
}
const html=fs.readFileSync(path.join(__dirname,'review.html'),'utf8').replace(/\{\{(\w+)\}\}/g,(_,k)=>{
  assert(k in sections,k)
  return sections[k]
})
fs.writeFileSync(path.join(out,'ResiFix-90-ngay.html'),html)
console.log('Review',out,html.length)

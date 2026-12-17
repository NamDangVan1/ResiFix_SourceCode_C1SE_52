const {at,asOf,plus,date,day,id,random} = require('./people.cjs')
const assert = require('node:assert/strict')
const leave = [
  ['N',6,'Đưa mẹ đi tái khám buổi sáng.'],
  ['T',27,'Về quê dự lễ cưới em gái.'],
  ['D',11,'Nghỉ phép năm để chuyển nhà.'],
  ['M',22,'Đưa con đi khám định kỳ.'],
  ['A',9,'Làm thủ tục bàn giao căn hộ cho gia đình.'],
  ['K',40,'Nghỉ phép về thăm bố mẹ.'],
  ['H',20,'Dự lễ tốt nghiệp của con.'],
  ['L',62,'Đưa gia đình về quê.']
]
const extra = [
  ['N',1,60,'PENDING','Ở lại cùng đội cấp nước kiểm tra áp lực sau khi mở lại van tổng tòa E.'],
  ['N',7,90,'APPROVED','Thử kín đường nước nhánh E với nhà thầu sau giờ dùng nước buổi trưa.'],
  ['N',12,60,'REJECTED','Đề nghị ở lại kiểm kê phụ kiện nhập kho cuối ca.'],
  ['N',42,60,'APPROVED','Theo dõi mực nước máng thu sau mưa ở tòa G.'],
  ['K',8,60,'APPROVED','Chờ keo nẹp bậc khô, kiểm tra lại lối đi trước khi mở rào.'],
  ['M',2,45,'APPROVED','Theo dõi khay nước ngưng giờ cao điểm tối tại sảnh G.'],
  ['T',13,60,'APPROVED','Chạy thử thang phải cùng hãng khi cư dân đi làm về.'],
  ['D',3,30,'APPROVED','Kiểm tra lại đèn chiếu ngoài sân sau khi đồng hồ chuyển chế độ đêm.'],
  ['K',42,90,'APPROVED','Che tạm các khe cửa còn đọng nước trước đợt mưa đêm.'],
  ['M',54,60,'APPROVED','Đo lại phân phối gió tại quầy trực cuối ngày.'],
  ['T',67,30,'APPROVED','Bàn giao biên bản kiểm tra cabin cho ca chiều.'],
  ['D',74,45,'APPROVED','Đo tải chiếu sáng khu chung khi các hộ đã tắt bớt đèn.']
]
function shifts(data,{tech,managers},needs) {
  const review=(ago,note)=>({reviewedById:managers[0].id,reviewedByName:managers[0].fullName,reviewedAt:at(ago+2,'10:22'),reviewNote:note})
  for(const [key,ago,reason] of leave) {
    const t=tech[key]
    data.ShiftScheduleRequest.push({id:id('leave',key),type:'LEAVE',techId:t.id,techName:t.fullName,date:day(ago),endDate:day(ago),
      leaveType:'ANNUAL',status:'APPROVED',reason,createdAt:at(ago+5,'14:27'),...review(ago,'Đã bố trí người trực thay trong ngày nghỉ.')})
  }
  const swap=41
  data.ShiftScheduleRequest.push({id:id('swap',swap),type:'SHIFT_SWAP',techId:tech.D.id,techName:tech.D.fullName,
    targetTechId:tech.L.id,targetTechName:tech.L.fullName,date:day(swap),shiftName:tech.L.shiftName,reason:'Tôi có lịch họp phụ huynh buổi chiều, anh Lâm đã đồng ý đổi sang ca chiều.',
    createdAt:at(swap+4,'15:25'),status:'APPROVED',...review(swap,'Hai anh bàn giao chìa khóa phòng điện lúc 23 giờ.')})
  for(const [key,t] of Object.entries(tech)) {
    const required=new Set([...needs[key],...extra.filter(o=>o[0]===key).map(o=>o[1])])
    if('DL'.includes(key)) required.add(swap)
    if('NL'.includes(key)) required.add(key==='N'?0:1)
    let streak=0
    for(let ago=89;ago>=0;ago--) {
      const off=leave.some(l=>l[0]===key&&l[1]===ago)||key==='L'&&ago===swap+1
      assert(!(required.has(ago)&&off),'Leave collision '+key+' '+ago)
      if(off||(!required.has(ago)&&(streak>=5||random(key+'/off/'+ago,7)===0||streak>=4&&required.has(ago-1)))) {streak=0;continue}
      const shiftScheduled=ago===swap&&'DL'.includes(key)?tech[key==='D'?'L':'D'].shiftName:t.shiftName
      const [from,to]=shiftScheduled.split(' - ')
      const begin=at(ago,from),end=at(ago-(to<from?1:0),to)
      const checkIn=plus(begin,-random(key+'in'+ago,9))
      if(checkIn>asOf) continue
      streak++
      const overtime=extra.find(o=>o[0]===key&&o[1]===ago)
      const length=overtime&&overtime[3]!=='REJECTED'?overtime[2]:0
      const finish=plus(end,length+random(key+'out'+ago,7))
      const checkOut=finish<=asOf?finish:null
      const workMinutes=checkOut?(finish-checkIn)/60000:null
      const workHours=workMinutes?Number((workMinutes/60).toFixed(2)):null
      const minutes=(end-begin)/60000
      const meta={buildingBlock:t.buildingBlock,verificationStatus:checkOut?'APPROVED':'PENDING_REVIEW',
        regularHours:checkOut?minutes/60:null,billableHours:checkOut?minutes/60:null,
        nightHours:checkOut?Math.max(0,(Math.min(+finish,+at(ago-1,'06:00'))-Math.max(+checkIn,+at(ago,'22:00')))/3600000):0,
        ...(checkOut?{reviewedBy:managers[0].fullName,reviewedAt:plus(checkOut,12),reviewNote:'Đối chiếu sổ bàn giao ca.'}:{})}
      if(checkOut&&new Date(meta.reviewedAt)>asOf) meta.reviewedAt=checkOut
      meta.nightHours=Number(meta.nightHours.toFixed(2))
      data.AttendanceLog.push({id:id('attendance',key+ago),technicianId:t.id,technicianName:t.fullName,date:day(ago),
        sessionIndex:1,checkIn,checkOut,shiftScheduled,workMinutes,workHours,createdAt:checkIn,anomalyNotes:JSON.stringify(meta)})
      if(!checkOut) {t.isOnDuty=true;t.updatedAt=checkIn}
      if(!overtime) continue
      const [, ,durationMinutes,status,reason]=overtime
      const requestedHours=durationMinutes/60
      data.OvertimeRequest.push({id:id('ot',key+ago),technicianId:t.id,technicianName:t.fullName,
        date:date(end),fromTime:to,toTime:plus(plus(end,durationMinutes),420).toISOString().slice(11,16),durationMinutes,requestedHours,
        approvedHours:status==='APPROVED'?requestedHours:null,reason,status,createdAt:plus(end,-35),
        ...(status==='PENDING'?{}:{reviewedById:managers[0].id,reviewedByName:managers[0].fullName,
          reviewedAt:plus(end,-12),reviewNote:status==='REJECTED'?'Kho đã bố trí người kiểm kê, bàn giao lúc hết ca.':'Đã đối chiếu lịch phối hợp và khung giờ đề nghị.'})})
    }
  }
  assert.equal(extra.length,data.OvertimeRequest.length)
}
module.exports=shifts

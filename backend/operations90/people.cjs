const assert = require('node:assert/strict')
const { hash } = require('./local.cjs')
const catalog = require('./catalog.json')
const asOf = new Date('2026-12-17T07:10:00+07:00')
const seed = 521217
const plus = (t,m)=>new Date(+t+m*60000)
const date = t=>plus(t,420).toISOString().slice(0,10)
const day = ago=>date(plus(asOf,-1440*ago))
const at = (ago,hm)=>new Date(day(ago)+'T'+hm+':00+07:00')
const random = (key,max)=>parseInt(hash(seed+'/'+key).slice(0,8),16)%max
const id = (type,key)=>{
  const h=hash('resifix/90/'+seed+'/'+type+'/'+key)
  return [h.slice(0,8),h.slice(8,12),'5'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-')
}
const mainId=n=>'1e9c0769-4e70-4db5-8102-'+String(n).padStart(12,'0')
const roster={
  N:['Trần Quốc Huy','PLUMBING','Cấp thoát nước','06:00 - 14:00','E'],
  H:['Võ Hoàng Nam','PLUMBING','Nước sinh hoạt ca đêm','22:00 - 06:00','F'],
  D:['Phan Minh Đức','ELECTRICAL','Điện dân dụng','15:00 - 23:00','G'],
  L:['Nguyễn Bảo Lâm','ELECTRICAL','Điện chiếu sáng','23:00 - 07:30','G'],
  M:['Lưu Nhật Minh','HVAC','Điều hòa và thông gió','12:00 - 20:00','G'],
  T:['Đặng Anh Tuấn','ELEVATOR','Điều phối bảo trì thang máy','08:00 - 16:00','F'],
  A:['Đỗ Thảo Vy','ACCESS_SECURITY','Kiểm soát ra vào','17:00 - 01:00','F'],
  K:['Bùi Gia Khang','OTHER','Cửa, hoàn thiện và chống thấm','09:00 - 17:00','E'],
}
const people = ('Phạm Thu Hà|Đỗ Hồng Nhung|Nguyễn Đức Duy|Tạ Khánh Linh|Võ Bích Trâm|Vũ Thanh Phong|Ngô Bảo Anh|Diệp Thu Hương|Hồ Trọng Nhân|Đinh Phương Nhi|Đặng Thị Liên|Phan Hải Đăng|Nguyễn Diệu Hằng|Trịnh Hữu Hiếu|Lê Quỳnh Mai|Đào Minh Châu|Trần Thanh Bình|Hà Thảo Nguyên|Huỳnh Thị Ngọc|Lâm Hồng Phúc|Lê Thành Long|Phạm Tuấn Kiệt|Hồ Thị Yến|Trần Xuân Quang|Trương Ngọc Ánh|Đặng Quốc Việt|Nguyễn Lan Chi|Dương Anh Thư|Lê Khắc Sơn|Trần Mộng Hường|Lê Quang Vinh|Văn Minh Tâm|Bùi Thị Như Ý|Trần Việt Anh|Nguyễn Thùy Dung|Nguyễn Thị Lệ|Tô Hải Yến|Phạm Hữu Phước|Hoàng Ngân Hà|Trần Hoàng Giang|Lý Ngọc Trí|Đào Bảo Trân|Lê Xuân Lộc|Trần Công Vũ|Đỗ Thị Hạnh|Tôn Nữ Thanh Thủy|Võ Tấn Đạt|Bùi Ngọc Thanh|Đặng Hồng Vân|Thái Bảo Toàn|Nguyễn Gia Hân|Huỳnh Đức Thịnh|Hồ Ái My|Lê Anh Khoa|Phan Thùy Trang|Chu Quang Khải|Tạ Thanh Hà|Nguyễn Trúc Lam|Cao Mỹ Duyên|Vũ Nhật Trường|Hoàng Thị Thư|Nguyễn Quang Dũng|Trần Mai Phương|Phùng Thế Hùng|Dương Thị Thắm|Mai Đức Vinh|Tăng Kim Ngân|Nguyễn Thế Hào|Lê Thị Thanh Thúy|Lâm Thiện Nhân|Ngô Kim Chi|Hoàng Thu Uyên').split('|')
function makePeople(data) {
  const start=at(206,'09:00')
  const tech={}, owners={}, areas={}
  function user(fullName,role,main,extra={}) {
    const n=data.User.length
    const obj={id:main?mainId(main):id('user',fullName),fullName,role,
      phone:main?'000000010'+main:'00008'+String(30001+n),
      email:(main?['','hoaian','quochuy','thuha'][main]:'canho.'+(201+n))+'@resifix.invalid',
      createdAt:start,updatedAt:start,isOnDuty:false,...extra}
    assert(fullName)
    data.User.push(obj)
    return obj
  }
  const managers=[user('Lê Hoài An','BMB',1),user('Ngô Thanh Tùng','BMB')]
  for(const [key,[name,specialty,specialtyLabel,shiftName,building]] of Object.entries(roster))
    tech[key]=user(name,'TECHNICIAN',key==='N'?2:null,{specialty,specialtyLabel,shiftName,buildingBlock:'Tòa '+building})
  for(const [n,a] of catalog.areas.entries()) {
    const block=a.buildingBlock.at(-1)
    const stair=a.areaName.match(/thang số (\d)/)?.[1]
    const lobby=a.floor==='Tầng 1'
    // Same public labels as register_18_areas.sql. The eight unused S1 rows have private local IDs.
    const qrCode=!'EFG'.includes(block)?'S1-'+id('areaCode',n).slice(0,8).toUpperCase():
      stair?'CT-'+block+'-0'+stair:lobby?'SANH-'+block+'-T1':'THUONG-'+block
    const area={...a,id:id('area',n),qrCode,assetName:a.areaName,createdAt:start}
    data.BuildingArea.push(area)
    if('EFG'.includes(block)) areas[stair?'c'+block+stair:lobby?'s'+block:'r'+block]=area
  }
  data.SystemSetting.push({id:id('setting','payroll'),key:'payroll_config',value:catalog.payroll,updatedAt:start})
  data.SystemSetting.push({id:id('setting','contact'),key:'emergency_contact',
    value:{managerName:'Trực ban quản lý',managerPhone:managers[0].phone},updatedAt:start})
  const codes=[]
  for(const block of 'EFG') for(let floor=1;floor<=5;floor++) for(let r=1;r<=5;r++){
    const code=block+floor+'0'+r
    if(!catalog.excluded.includes(code)) codes.push(code)
  }
  const vacant=['E105','E204','G304','F104','G403','F501']
  const moves={G101:2,F305:6,E502:14,F404:21,G401:30}
  function stay(apt,role,ago,out) {
    const {apartmentCode,buildingBlock,floorNumber}=apt
    const moveInDate=at(ago,'10:00'), moveOutDate=out?at(out,'16:00'):null
    const name=people[data.ResidencyRecord.length]
    const person=user(name,'RESIDENT',name==='Phạm Thu Hà'?3:null,{
      ...(!out?{apartmentCode,buildingBlock,floorNumber}:{}),createdAt:moveInDate,updatedAt:moveOutDate||moveInDate,isActive:!out})
    data.ResidencyRecord.push({id:id('stay',name),residentId:person.id,residentName:name,residentPhone:person.phone,
      apartmentId:apt.id,apartmentCode,buildingBlock,floorNumber,moveInDate,moveOutDate,createdAt:moveInDate,
      isRepresentative:role==='OWNER',residencyRole:role})
    if(!out&&role==='OWNER') owners[apartmentCode]={person,apt}
  }
  for(const code of ['E402',...codes.filter(c=>c!=='E402')]){
    const status=vacant.includes(code)?'VACANT':'OCCUPIED'
    const apt={id:id('apt',code),apartmentCode:code,buildingBlock:'Tòa '+code[0],floorNumber:Number(code[1]),roomQrCode:'ROOM:'+code,
      status,createdAt:start,updatedAt:at(moves[code]||({G304:8,F501:18}[code])||91,'16:00')}
    data.Apartment.push(apt)
    if(status==='OCCUPIED') stay(apt,'OWNER',moves[code]||100+random(code,100))
  }
  for(const [code,out] of [['G304',8],['F501',18],['F305',12],['G101',5]]) stay(data.Apartment.find(x=>x.apartmentCode===code),'TENANT',165,out)
  for(const code of ['G201','E403','F204']) stay(owners[code].apt,'MEMBER',99)
  assert.equal(Object.keys(owners).length,65)
  return {managers,tech,owners,areas}
}
module.exports={asOf,seed,at,plus,date,day,id,random,makePeople}

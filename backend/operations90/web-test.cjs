// Headless application test. Only the isolated loopback API and exported web build are reachable.
const {read,file,save}=require('./local.cjs')
const {chromium}=require(file('qa/node_modules/playwright-core'))
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function main() {
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  const result={}
  fs.mkdirSync(file('screens'),{recursive:true})
  try {
    for (const {role,identifier,password,fullName} of read('access.local.json')){
      const ctx=await browser.newContext({viewport:role==='BMB'?{width:1536,height:1000}:{width:490,height:990},deviceScaleFactor:1.5,locale:'vi-VN',timezoneId:'Asia/Ho_Chi_Minh'})
      const page=await ctx.newPage()
      page.setDefaultTimeout(7500)
      const errors=[]
      await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:5190'?r.continue():r.abort())
      page.on('pageerror',e=>errors.push(e.name))
      page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])})
      const shot=async label=>{
        await page.waitForTimeout(950)
        const body=await page.locator('body').innerText()
        console.log(role,label,body.slice(0,role==='BMB'?690:380))
        await page.screenshot({path:file('screens/'+role+label+'.png')})
        return body
      }
      try{
        await page.goto('http://127.0.0.1:5190/')
        await page.locator('input').first().waitFor()
        const button=page.getByText(/^(Đăng nhập Hệ thống BMB|Đăng nhập)$/i).last()
        await page.locator('input').first().fill(identifier)
        await page.locator('input[type="password"]').first().fill(password)
        const login=page.waitForResponse(r=>r.url().endsWith('/auth/login'))
        const list=page.waitForResponse(r=>r.url().endsWith('/tickets')).catch(()=>null)
        await button.click()
        const res=await login
        assert.equal(res.status(),200)
        const user=(await res.json()).user
        assert.equal(user.role,role)
        assert.equal(user.fullName,fullName)
        assert.equal((await list)?.status(),200)
        const body=await shot('')
        const evidence=result[role]={login:res.status(),user:fullName,errors}
        const click=async re=>page.getByText(re).first().click()
        if(role==='BMB'){
          assert(body.includes('Tất cả (123)')&&body.includes('406571'))
          await click(/^Chờ duyệt AI \(2\)$/)
          evidence.filter=(await shot('-pending')).includes('634189')
          await click(/^Thông báo hệ thống$/)
          await click(/^Chưa đọc \(/)
          evidence.inbox=(await shot('-inbox')).includes('406571')
          await click(/^Căn hộ & Cư dân$/)
          evidence.apartments=(await shot('-homes')).includes('65')
          await click(/^Tính lương & Vận hành$/)
          evidence.pay=(await shot('-pay')).includes('23.253.472')
          await click(/^Chi phí vật tư/)
          const costs=await shot('-cost')
          evidence.cost=costs.includes('4.301.000')&&costs.includes('319.000')&&costs.includes('Duyệt chi phí')
          await click(/^Duyệt tăng ca/)
          evidence.ot=(await shot('-ot')).includes('Trần Quốc Huy')
          await click(/^Thời hạn & Giám sát/)
          evidence.sla=(await shot('-sla')).includes('973628')
        } else if(role==='TECHNICIAN'){
          assert(body.includes('Nhận việc ngay')&&body.includes('Đang trực'))
          await click(/^Chờ nhận việc \(1\)$/)
          evidence.filter=(await shot('-assigned')).includes('635355')
          await click(/Vòi rửa tay cạnh phòng trực/)
          const detail=await shot('-detail')
          evidence.detail=detail.includes('635355')&&detail.includes('Vị trí / Thiết bị: Sảnh tầng 1 – Tòa E')
        } else {
          assert(body.includes('E402')&&body.includes('761961'))
          await click(/^Đã sửa xong \(1\)$/)
          evidence.filter=(await shot('-done')).includes('761961')
          await click(/^Tất cả \(4\)$/)
          await click(/Nước đọng góc trái/)
          const detail=await shot('-detail')
          evidence.detail=detail.includes('768256')
          evidence.cost=detail.includes('26.000')
          if(evidence.cost){
            await page.getByText(/^Chi phí sửa chữa$/).first().scrollIntoViewIfNeeded()
            await shot('-cost')
          }
        }
      } catch(e){console.log(role,e.name,e.message.slice(0,165));result[role]={fail:e.name,errors}}
      await ctx.close()
    }
    save('web-test.json',result)
    console.log(result)
    assert(Object.values(result).every(r=>r.login===200&&!r.errors.length&&!Object.values(r).includes(false)))
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e.name,e.message.slice(0,250));process.exitCode=1})

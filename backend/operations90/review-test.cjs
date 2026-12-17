const {file}=require('./local.cjs')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {chromium}=require(file('qa/node_modules/playwright-core'))
async function run(){
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  for(const [width,height] of [[1360,950],[390,840]]){
   const page=await browser.newPage({viewport:{width,height}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.name))
   await page.goto(pathToFileURL(file('delivery/ResiFix-90-ngay.html')).href)
   await page.screenshot({path:file('review-'+width+'.png')})
   assert.equal(await page.locator('details:visible').count(),12)
   await page.locator('#all').click()
   assert.equal(await page.locator('details:visible').count(),123)
   await page.locator('#q').fill('E402')
   assert.equal(await page.locator('details:visible').count(),4)
   await page.locator('#state').selectOption('0')
   assert.equal(await page.locator('details:visible').count(),1)
   for(const r of ['TECHNICIAN','RESIDENT','BMB']){
     await page.locator('[data-r="'+r+'"]').click()
     await page.locator('figure:visible img').scrollIntoViewIfNeeded()
     assert(await page.locator('figure:visible img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}))
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(errors,[])
   console.log('PASS',width)
   await page.close()
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})

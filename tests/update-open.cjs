const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(3000)
  await page.addInitScript(()=>{
    window.checks=0
    window.Yiye={schedule:()=>true,checkOnOpen:()=>window.checks++}
    window.visibility=hidden=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden})
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  await page.goto('file://'+process.cwd()+'/www/index.html')
  const count=async n=>assert.equal(await page.evaluate(()=>checks),n)
  await count(0)
  await page.check('#hideWelcome')
  await page.click('#enterApp')
  await page.waitForFunction(()=>checks===1)
  await page.click('header [data-act=preferences]')
  await page.click('#sheet .primary')
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await count(1)
  await page.evaluate(()=>{visibility(true);visibility(false);visibility(false)})
  await count(2)
  await page.context().setOffline(true)
  await page.waitForFunction(()=>!navigator.onLine)
  await page.evaluate(()=>{visibility(true);visibility(false)})
  await count(2)
  await page.context().setOffline(false)
  await page.waitForFunction(()=>checks===3)
  await page.reload()
  await count(1)
  console.log('PASS cold start, foreground, offline recovery, sheet deduplication')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

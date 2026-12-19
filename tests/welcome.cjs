const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(3500)
  await page.addInitScript(()=>{
    window.Yiye={schedule:()=>true,feedback:()=>window.mail=true,openLink:url=>window.link=url}
  })
  await page.goto('file://'+process.cwd()+'/www/index.html')
  await page.waitForSelector('#enterApp')
  await page.screenshot({path:'previews/welcome.png'})
  await page.click('a[href^=mailto]')
  assert.equal(await page.evaluate(()=>window.mail),true)
  for(const url of ['https://github.com/ShibainuQAQ/CircuitFlow','https://gitee.com/shibainu1145/circuit-flow']){
    await page.click('a[href="'+url+'"]')
    assert.equal(await page.evaluate(()=>window.link),url)
  }
  await page.click('#enterApp')
  await page.reload()
  await page.check('#hideWelcome')
  await page.uncheck('#hideWelcome')
  await page.evaluate(()=>window.handleBack())
  await page.reload()
  await page.check('#hideWelcome')
  await page.click('#enterApp')
  await page.reload()
  await page.evaluate(()=>window.showWelcome())
  assert.equal(await page.locator('#sheet').isVisible(),false)
  await page.click('.add')
  await page.waitForSelector('#title')
  console.log('PASS 启动提示、反馈、两个仓库链接、取消勾选、持久隐藏')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

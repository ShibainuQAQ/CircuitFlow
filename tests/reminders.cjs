const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(3500)
 await page.addInitScript(()=>{
   window.plan={pending:[],sent:[],done:[],exact:false,allowed:true,battery:false}
   window.Yiye={schedule:s=>{plan.pending=JSON.parse(s);return true},status:()=>plan.exact?'ok':'inexact',
    reminderReport:()=>JSON.stringify(plan),testReminder:later=>{window.tested=later;return true},
    reminderSettings:k=>{window.setting=k},watchTeam:()=>true}
 })
 await page.clock.setFixedTime(new Date('2026-07-21T08:00:00'))
 await page.goto('file://'+process.cwd()+'/www/index.html')
 const click=s=>page.click(s)
 await click('#enterApp')
 await click('[data-act=reminders]')
 await click('[data-permission=inexact]')
 assert.equal(await page.evaluate(()=>window.setting),'inexact')
 await click('#testLater')
 assert.equal(await page.evaluate(()=>window.tested),true)
 await click('#testNow')
 assert.equal(await page.evaluate(()=>window.tested),false)
 await page.selectOption('#alarmDefault','previous')
 await click('.primary')
 await click('.add')
 await page.fill('#title','提交调研报告')
 await page.fill('#date','2026-07-24')
 assert.equal(await page.inputValue('#time'),'20:00')
 await page.locator('#date').blur()
 if(process.env.PREVIEWS)await page.screenshot({path:'previews/add.png'})
 await click('.primary')
 assert.equal(await page.evaluate(()=>plan.pending[0].at),new Date('2026-07-23T20:00').getTime())
 await click('[data-act=reminders]')
 if(process.env.PREVIEWS)await page.screenshot({path:'previews/reminders.png'})
 for(const width of [320,360,393,430,820]){
   await page.setViewportSize({width,height:740})
   assert.ok(await page.evaluate(()=>sheet.scrollWidth<=sheet.clientWidth&&document.documentElement.scrollWidth<=innerWidth))
 }
 await click('.primary')
 await page.evaluate(()=>{plan.done=[{...plan.pending[0],original:plan.pending[0].at}];window.statusChanged()})
 assert.ok(await page.evaluate(()=>db.tasks[0].done))
 await page.evaluate(()=>{
   plan.sent=[{id:'lost1',title:'迟到的提醒',at:Date.now()-120000,sent:Date.now()}]
   renderReminderNotice()
 })
 await click('[data-act=missed]')
 assert.match(await page.innerText('#sheet'),/已补发/)
 await click('.primary')
 assert.equal(await page.locator('[data-act=missed]').count(),0)
 await click('[data-id=projects]')
 for(const width of [320,360,393,430,820]){
   await page.setViewportSize({width,height:740})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.joinCta').offsetHeight>=44))
 }
 await click('.joinCta');await page.waitForSelector('#joinNick');await click('[data-act=cancel]')
 await click('.homeItem[data-act=contest]');await click('#sheet [data-act=projectModes]');await page.waitForSelector('[data-id=quick]')
 assert.deepEqual(errors,[])
 console.log('PASS reminder preferences, Android bridge UI, completion, project and invitation entry points')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

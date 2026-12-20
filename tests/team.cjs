const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')

const ledger=require('../www/ledger')
const exchange=require('../www/exchange')
const code='192.168.0.2:45300/1234567890123456789012'
;(async()=>{
 assert.equal(ledger.amount({qty:100,units:ledger.price('0.0135')}),135)
 assert.equal(ledger.price('0.01234'),null)
 assert.equal(ledger.price('-1'),null)
 assert.ok(ledger.csv({title:'A',items:[{title:'=1+1',qty:1,units:1,state:0}]}).includes("'=1+1"))
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const errors=[]
 async function phone(){
   const pg=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true})
   pg.setDefaultTimeout(3500)
   pg.on('pageerror',e=>errors.push(String(e)))
   await pg.addInitScript(code=>{window.Yiye={
     schedule:(data)=>{window.scheduled=JSON.parse(data);return true},
     status:()=>'ok',exportCsv:(file,data)=>window.testCsv=data,
     startRoom:()=>code,stopRoom:()=>{},openLink:u=>window.visited=u,
     exchange:(code,data,ticket)=>window.sendTest(data).then(reply=>window.roomReply(ticket,JSON.stringify(reply)))
   }},code)
   await pg.goto('file://'+process.cwd()+'/www/index.html')
   await pg.check('#hideWelcome')
   await pg.click('#enterApp')
   return pg
 }
 const a=await phone(),b=await phone()
 await b.exposeFunction('sendTest',data=>a.evaluate(raw=>window.receiveRoom(raw),data))
 let p=a
 const act=(name,id='')=>p.locator('[data-act="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
 const section=id=>act('section',id)
 const set=(id,s)=>p.fill('#'+id,s)
 const select=(id,v)=>p.selectOption('#'+id,v)
 const save=()=>p.click('.primary')
 const shot=async name=>{await p.evaluate(()=>clearToast());if(process.env.PREVIEWS)await p.screenshot({path:'previews/'+name+'.png'})}
 await act('tab','projects');await act('contest')
 await set('title','电赛 · 智能小车')
 await set('deadline',await p.evaluate(()=>shift(today,12)))
 await save()
 assert.equal(await p.evaluate(()=>current().tracks.length+db.tasks.length),0)
 await p.evaluate(require('./sample.cjs'))
 await section('people')
 for(const [name,role] of [['小林','硬件设计'],['陈晨','嵌入式开发'],['阿杰','整机调试']]){
   await act('member');await set('title',name);await set('role',role);await save()
 }
 const members=await p.evaluate(()=>current().members.map(m=>m.id))
 await select('myself',members[0])
 for(const [title,url] of [['固件仓库','https://github.com/ShibainuQAQ/CircuitFlow'],['Gitee 镜像','https://gitee.com/shibainu1145/circuit-flow']]){
   await act('link');await set('title',title);await set('url','javascript:alert(0)');await save()
   assert.match(await p.textContent('#error'),/HTTPS/)
   await set('url',url);await save()
 }
 await act('visit')
 assert.match(await p.evaluate(()=>window.visited),/github.com/)
 await section('plan')
 for(let n=0;n<3;n++){
   await p.locator('.track').nth(n).click()
   await act('task');await select('owner',members[n]);await select('phase','进行中')
   if(n===0)await set('blocker','等板厂发货')
   if(n===1){await set('next','复测编码器读数');await set('date',await p.evaluate(()=>shift(today,1)));await set('time','10:30')}
   await save()
   await p.locator('.tick').nth(1).click()
 }
 assert.equal(await p.evaluate(()=>window.scheduled.length),0)
 await p.locator('.track').nth(1).click()
 await shot('competition')
 await section('people');await shot('team')
 await act('assignment');assert.match(await p.textContent('.task'),/引脚/)
 await act('clearMember')
 await section('bills')
 for(const [title,spec,qty,price,state,m] of [
  ['主控芯片','STM32F407VET6','2','23.80','2',1],
  ['贴片电阻','0603 · 10 kΩ','100','0.0135','0',0],
  ['四层板打样','控制板 V2','5','12.60','1',0],
  ['霍尔编码器','双路输出','2','18.00','0',2]]){
    await act('bill');await set('title',title);await set('spec',spec);await set('qty',qty);await set('price',price)
    await select('payer',members[m]);await select('state',state);await save()
 }
 assert.equal(await p.textContent('.ledger strong'),'¥147.95')
 assert.match(await p.textContent('.ledger'),/100.35/)
 await shot('materials')
 await act('csv')
 const csv=await p.evaluate(()=>window.testCsv)
 assert.ok(csv.includes('147.95')&&csv.includes('0.0135')&&csv.includes('陈晨'))
 await select('billFilter','1')
 assert.equal(await p.locator('.entry').count(),1)
 await p.locator('.entry').click();await select('state','2');await save()
 assert.match(await p.textContent('.ledger'),/37.35/)
 await section('journal');await act('note');await set('note','完成第一轮直线测试，明天复测弯道。');await save()
 assert.match(await p.textContent('#content'),/直线测试/)
 await shot('journal')
 await act('manual');assert.equal(await p.locator('.history').count(),1);await act('manual')
 for(const width of [320,390,768]){
   await p.setViewportSize({width,height:750})
   for(const id of ['plan','bills','people','journal']){
     await section(id)
     assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),id+width)
   }
 }
 await section('people');await act('share');await act('mode','local');await act('lan');await save();await save()
 p=b;await act('tab','projects');await act('join');await set('title',code);await save()
 await p.locator('#myself').waitFor()
 await select('myself',members[1])
 assert.equal(await p.evaluate(()=>window.scheduled.length),1)
 assert.equal(await p.evaluate(()=>current().items.length),4)
 const edit=async(pg,n,title)=>pg.evaluate(([n,title])=>{
   commit(()=>db.tasks[n].title=title);clearToast()
 },[n,title])
 await edit(a,0,'更新接口');await edit(b,1,'封装复查')
 await b.evaluate(()=>pollRoom(room))
 assert.equal(await a.evaluate(()=>db.tasks[1].title),'封装复查')
 assert.equal(await b.evaluate(()=>db.tasks[0].title),'更新接口')
 await edit(a,0,'队长修改');await edit(b,0,'队员修改')
 await b.evaluate(()=>pollRoom(room))
 await b.check('fieldset input[value=mine]')
 await b.click('.primary')
 await a.waitForFunction(()=>db.tasks[0].title==='队员修改')
 const data=await a.evaluate(()=>snapshot(project))
 data.tasks[0].id='bad" data-act'
 assert.throws(()=>exchange.clean(data))
 assert.deepEqual(errors,[])
 console.log('PASS 成员、分工、提醒、链接、费用、导出、日志、同步、冲突选择、响应式界面')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

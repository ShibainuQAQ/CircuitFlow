// Exercise either a local Wrangler D1 instance or an explicitly selected public Worker.
// No real team data, credentials or invitation values are logged.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const path=require('node:path')
const base=process.env.CF_TEST_ORIGIN||'http://127.0.0.1:8893'
const live=base.startsWith('https://')
const proxy=process.env.CF_TEST_PROXY
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',...(proxy?{proxy:{server:proxy}}:{})})
 const errors=[]
 let a,other
 async function open(){
   const p=await browser.newPage({viewport:{width:375,height:810},isMobile:true})
   p.on('pageerror',e=>errors.push(e.message))
   if(!live)await p.route('https://local-worker.invalid/**',async route=>{
     const req=route.request()
     const res=await route.fetch({url:base+new URL(req.url()).pathname,headers:{...req.headers(),origin:'https://yiye.invalid'}})
     await route.fulfill({response:res})
   })
   p.setDefaultTimeout(16500)
   await p.route('https://yiye.invalid/**',r=>r.fulfill({path:path.join(process.cwd(),'www',path.basename(r.request().url()))}))
   await p.goto('https://yiye.invalid/index.html')
   await p.check('#hideWelcome');await p.click('#enterApp');await p.click('[data-id=projects]')
   return p
 }
 const act=(p,x)=>p.click('[data-act='+x+']')
 const save=p=>p.click('.primary')
 const sync=async p=>{
   await p.waitForFunction(()=>!room?.working)
   await p.evaluate(()=>pollRoom(room))
 }
 const call=(p,action='',method='GET',body,id)=>p.evaluate(async({action,method,body,id})=>{
   const r={...room,remoteId:id||room.remoteId}
   try{return await api(r,action,method,body,method==='PUT'?{'If-Match':'"'+r.rev+'"'}:{})}
   catch(e){return e.status||0}
 },{action,method,body,id})
 async function create(p){
   await act(p,'modes')
   if(process.env.PREVIEWS)await p.screenshot({path:'previews/modes.png'})
   await p.click('[data-id=quick]')
   assert.equal(await p.inputValue('#endpoint'),'https://187.53.91.246')
   if(process.env.PREVIEWS)await p.screenshot({path:'previews/create.png'})
   if(base!==await p.inputValue('#endpoint')){await p.click('summary');await p.fill('#endpoint',live?base:'https://local-worker.invalid')}
   await p.fill('#newName','电赛 · 控制组');await p.fill('#nick','队长');await save(p)
   await p.waitForSelector('[data-act=inviteUser],#error:not(:empty)');if(await p.isVisible('#error:not(:empty)'))throw Error(await p.innerText('#error'))
 }
 try{
   a=await open()
   const b=await open(),c=await open()
   await create(a)
   await a.evaluate(require('./sample.cjs'))
   await sync(a)
   await act(a,'inviteUser')
   const qr=await a.locator('.inviteQr').screenshot(),code=await a.inputValue('#invite')
   await save(a)
   await act(b,'join')
   await b.setInputFiles('#photo',{name:'invite.png',mimeType:'image/png',buffer:qr})
   await b.waitForFunction(()=>document.querySelector('#title').value.startsWith('CF2|'))
   assert.ok(await b.inputValue('#title')===code)
   await b.fill('#joinNick','硬件');await save(b)
   await b.waitForSelector('[data-act=syncNow]');await save(b)
   assert.equal(await b.evaluate(async code=>{try{await api({...room,access:code.split('|')[3]},'join','POST',{name:'重复'});return 200}catch(e){return e.status}},code),403)
   assert.equal(await call(b,'invite','POST',{}),403)
   await sync(a)
   const bid=await b.evaluate(()=>room.self)
   await call(a,'role','POST',{id:bid,role:'admin'})
   const inv=await call(b,'invite','POST',{})
   assert.ok(inv.invite)
   await act(c,'join')
   const parts=code.split('|');parts[3]=inv.invite
   await c.fill('#title',parts.join('|'));await c.fill('#joinNick','软件');await save(c)
   await c.waitForSelector('[data-act=syncNow]');await save(c)
   const edit=(p,i,title)=>p.evaluate(([i,title])=>commit(()=>db.tasks[i].title=title),[i,title])
   await sync(a);await sync(b)
   await a.evaluate(()=>commit(()=>{
     const p=current()
     p.links.push({id:uid(),title:'固件',url:'https://github.com/ShibainuQAQ/CircuitFlow'})
     p.items.push({id:uid(),title:'排针',qty:5,units:2500,payer:me(p),memo:'',spec:'2.54',date:day(),state:0})
     db.tasks[4].owner=p.members.find(m=>m.title==='硬件').id
     db.tasks[4].done=true
   }))
   await sync(a);await sync(b)
   assert.ok(await b.evaluate(()=>current().links[0].title==='固件'&&current().items[0].qty===5&&db.tasks[4].done&&db.tasks[4].owner===me(current())&&current().history.length>0))
   const pending=await call(b,'invite','POST',{})
   await call(a,'cancel','POST',{})
   assert.equal(await b.evaluate(async invite=>{try{await api({...room,access:invite},'join','POST',{name:'撤销'});return 200}catch(e){return e.status}},pending.invite),403)
   await b.context().setOffline(true);await edit(b,1,'离线改动');await sync(b)
   assert.ok(await b.evaluate(()=>room.message.includes('待同步')))
   await edit(a,0,'焊接检查');await sync(a)
   await b.context().setOffline(false);await sync(b);await sync(c)
   assert.ok(await c.evaluate(()=>db.tasks[0].title==='焊接检查'&&db.tasks[1].title==='离线改动'))
   await sync(a);await edit(a,2,'版本甲');await edit(c,2,'版本乙')
   await Promise.all([sync(a),sync(c)])
   await sync(a);await sync(c)
   const conflict=await a.isVisible('input[value=mine]')?a:c
   await conflict.check('input[value=mine]');await save(conflict)
   await conflict.waitForFunction(()=>!room.paused&&!room.working);await sync(a);await sync(c)
   assert.equal(await a.evaluate(()=>db.tasks[2].title),await c.evaluate(()=>db.tasks[2].title))
   other=await open();await create(other)
   const id=await other.evaluate(()=>room.remoteId)
   assert.equal(await call(c,'','GET',undefined,id),403)
   assert.equal(await call(c,'','PUT',{box:'a'.repeat(48)},id),403)
   const cid=await c.evaluate(()=>room.self)
   await call(b,'remove','POST',{id:cid})
   assert.equal(await call(c),403)
   assert.equal(await call(c,'','PUT',{box:'a'.repeat(48)}),403)
   await call(a,'cancel','POST',{})
   assert.deepEqual(errors,[])
   console.log('PASS',live?'remote service':'local Wrangler + D1','三客户端，二维码图片解码、单次邀请、权限、离线恢复、并发冲突、跨队隔离、撤权后拒绝读写')
 }finally{
   for(const p of [a,other])if(p&&await p.evaluate(()=>!!room?.access).catch(()=>false)){
     if(typeof await call(p,'','DELETE')!=='object')console.warn('测试团队清理未确认')
   }
   await browser.close()
 }
})().catch(e=>{console.error(e.message.slice(0,220),e.stack.split('\n').filter(s=>s.includes('cloud.cjs')).slice(-2));process.exitCode=1})

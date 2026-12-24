const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const http=require('node:http')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const root='r'.repeat(32),box='A'.repeat(50),project={name:'老师',box}

async function start(t,env={},seed=()=>{}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cf-test-'))
  seed(dir)
  const child=spawn(process.execPath,[path.resolve(__dirname,'../server/server.mjs')],{
    env:{...process.env,DATA_DIR:dir,PORT:'0',HOST:'127.0.0.1',CREATE_TOKEN:root,TRUST_PROXY:'1',...env},
    stdio:['ignore','pipe','inherit']
  })
  t.after(async()=>{
    if(child.exitCode===null&&child.signalCode===null){
      const exited=once(child,'exit')
      child.kill()
      await exited
    }
    fs.rmSync(dir,{recursive:true,force:true})
  })
  const base='http://127.0.0.1:'+String((await once(child.stdout,'data'))[0]).trim().split(' ').pop()
  async function call(status,url,auth=root,data,method=data?'POST':'GET',ip='10.0.0.1'){
    const res=await fetch(base+url,{method,headers:{origin:'https://yiye.invalid',authorization:'Bearer '+auth,
      'x-forwarded-for':'spoof, '+ip+', ','if-match':'"1"'},body:JSON.stringify(data)})
    assert.equal(res.status,status,method+' '+url)
    if(status===429)assert.ok(Number(res.headers.get('retry-after'))>=1)
    return res.json()
  }
  const create=async(status=201)=>call(status,'/v2/teams',root,project)
  return {dir,base,call,create}
}
test('headers, private status, disabled v1 and create rate',async t=>{
  const {base,call,create}=await start(t,{DISABLE_V1:1,RATE_CREATE_PER_MIN:1})
  const res=await fetch(base+'/v2/status',{headers:{origin:'https://yiye.invalid',authorization:'Bearer wrong'}})
  for(const [k,v] of Object.entries({'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cache-control':'no-store','access-control-expose-headers':'Retry-After'}))assert.equal(res.headers.get(k),v)
  const data=await res.json()
  assert.equal(data.maxBox,2950000)
  assert.equal(data.teams,undefined)
  assert.equal(data.limit,undefined)
  await call(404,'/v1/rooms',root,{box})
  await create()
  await create(429)
})
test('classroom NAT joins share a separate bucket',async t=>{
  const {call,create}=await start(t,{RATE_JOIN_PER_MIN:4})
  const {id,access}=await create(),url='/v2/teams/'+id
  const invites=await Promise.all(Array.from({length:5},()=>call(201,url+'/invite',access,{})))
  await Promise.all(invites.slice(0,4).map(({invite},i)=>call(200,url+'/join',invite,{name:'学生'+i})))
  await call(429,url+'/join',invites[4].invite,{name:'学生5'})
})
test('authentication failures block further attempts across versions',async t=>{
  const {call,create}=await start(t,{RATE_AUTH_FAIL_PER_MIN:2})
  const {id}=await create()
  await call(401,'/v1/rooms','bad',{box})
  await call(403,'/v2/teams/'+id,'bad')
  await call(429,'/v2/teams/'+id,'bad')
})
test('team and IP writes, reads and forwarded addresses',async t=>{
  const {call,create}=await start(t,{RATE_WRITE_PER_MIN:3,RATE_TEAM_WRITE_PER_MIN:1,RATE_READ_PER_MIN:1})
  const a=await create(),b=await create(),c=await create()
  const write=(status,r,ip)=>call(status,'/v2/teams/'+r.id,r.access,{box},'PUT',ip)
  await write(200,a)
  await write(429,a,'10.0.0.2')
  await write(200,b)
  await write(429,b)
  await write(429,c)
  await write(200,c,'10.0.0.2')
  await call(200,'/v2/teams/'+a.id,a.access)
  await call(429,'/v2/teams/'+b.id,b.access)
  await call(429,'/v2/status',root)
})
test('box and disk limits include backups and release deleted space',async t=>{
  const {create,call}=await start(t,{MAX_BOX_BYTES:1000,MAX_TOTAL_BYTES:1200})
  const post=(n,status)=>call(status,'/v2/teams',root,{...project,box:'A'.repeat(n)})
  await post(6000,413)
  await post(1001,413)
  const a=await post(800,201),url='/v2/teams/'+a.id
  await call(507,url+'/backup',a.access,{})
  await create(507)
  await call(200,url,a.access,undefined,'DELETE')
  await create()
})
test('startup removes temp and expired teams, respects legacy mtime',async t=>{
  const file=i=>'team-'+String(i).repeat(32)+'.json'
  const {dir,call}=await start(t,{TEAM_TTL_DAYS:1},dir=>{
    fs.writeFileSync(path.join(dir,'old.tmp'),'')
    for(const [i,row] of [{updatedAt:1},{},{updatedAt:Date.now()},{}].entries()){
      const p=path.join(dir,file(i))
      fs.writeFileSync(p,JSON.stringify(row))
      if(i===1||i===2)fs.utimesSync(p,1,1)
    }
  })
  assert.deepEqual(fs.readdirSync(dir).sort(),[file(2),file(3)])
  assert.equal((await call(200,'/v2/status')).teams,2)
})
test('busy response while body pending and recovery after close',async t=>{
  const {base}=await start(t,{MAX_CONCURRENT:1})
  const req=http.request(base+'/v2/teams',{method:'POST',headers:{Expect:'100-continue',Authorization:'Bearer '+root}})
  req.on('error',()=>{})
  req.flushHeaders()
  await once(req,'continue')
  const res=await fetch(base+'/health')
  assert.equal(res.status,503)
  assert.equal(res.headers.get('retry-after'),'5')
  assert.deepEqual(await res.json(),{error:'busy'})
  const response=once(req,'response')
  req.end(JSON.stringify(project))
  const [done]=await response
  done.resume()
  assert.equal(done.statusCode,201)
  assert.equal((await fetch(base+'/health')).status,200)
})

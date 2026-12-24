import {teams,guard,setting,maxBox,maxBody} from "./teams.mjs"
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'

const {CREATE_TOKEN,DATA_DIR='./data',PORT='8787',HOST='127.0.0.1'}=process.env
if(!CREATE_TOKEN||CREATE_TOKEN.length<32)throw Error('Set CREATE_TOKEN (at least 32 characters)')
fs.mkdirSync(DATA_DIR,{recursive:true,mode:0o700})
for(const entry of fs.readdirSync(DATA_DIR,{withFileTypes:true})){
  if(entry.isFile()&&entry.name.endsWith('.tmp'))fs.unlinkSync(path.join(DATA_DIR,entry.name))
}
const maxConcurrent=setting('MAX_CONCURRENT',100,1)
let active=0
const hash=text=>createHash('sha256').update(text).digest()
const token=()=>randomBytes(24).toString('base64url')
const same=(a,b)=>timingSafeEqual(hash(a),hash(b))
function write(file,obj){
  const tmp=file+'.tmp'
  try{
    fs.writeFileSync(tmp,typeof obj==='string'?obj:JSON.stringify(obj),{mode:0o600})
    fs.renameSync(tmp,file)
  }finally{fs.rmSync(tmp,{force:true})}
}
const handleTeams=teams(DATA_DIR,CREATE_TOKEN,write)
const server=http.createServer({connectionsCheckingInterval:1000},async(req,res)=>{
  const rate=guard(req)
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  const reply=(status,obj={})=>{
    if(status===401||status===403)rate.failed()
    if(status===429)res.setHeader('Retry-After',Math.ceil((60000-Date.now()%60000)/1000))
    if(status===413||status===503)res.setHeader('Connection','close')
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'})
    res.end(JSON.stringify(obj))
  }
  let held=false
  function release(){if(held){active--;held=false}}
  try{
    const origin=req.headers.origin
    if(origin){
      if(origin!=='https://yiye.invalid'&&!(process.env.TEST_BROWSER==='1'&&origin==='null'))return reply(403)
      res.setHeader('Access-Control-Allow-Origin',origin)
      res.setHeader('Access-Control-Expose-Headers','Retry-After')
      res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, If-Match, If-None-Match, X-Owner')
      res.setHeader('Access-Control-Allow-Methods','POST, GET, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Max-Age','600')
    }
    if(active>=maxConcurrent){
      res.setHeader('Retry-After','5')
      return reply(503,{error:'busy'})
    }
    active++;held=true
    res.once('close',release)
    if(process.env.DISABLE_V1==='1'&&req.url.startsWith('/v1/rooms'))return reply(404)
    if(Number(req.headers['content-length'])>maxBody)return reply(413)
    if(req.method==='OPTIONS')return reply(204)
    if(req.url==='/health'&&req.method==='GET')return reply(200,{ok:true})
    if(req.url.startsWith("/v2/"))return await handleTeams(req,reply,rate)
    const match=/^\/v1\/rooms(?:\/([\w-]{32}))?$/.exec(req.url)
    if(!match)return reply(404)
    const auth=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1]
    const create=!match[1]&&req.method==='POST'
    if(!rate.allow(create?'CREATE':req.method==='GET'?'READ':'WRITE'))return reply(429)
    if(!auth||(!match[1]&&!create)||(create&&!same(auth,CREATE_TOKEN)))return reply(401)
    const id=match[1]||token()
    const file=path.join(DATA_DIR,id+'.json')
    const read=()=>{
      if(!fs.existsSync(file))return
      const row=JSON.parse(fs.readFileSync(file,'utf8'))
      if(timingSafeEqual(hash(auth),Buffer.from(row.access,'hex')))return row
    }
    const current=create?null:read()
    if(!create&&!current)return reply(403)
    if(!create&&req.method!=='GET'&&!rate.write(id))return reply(429)
    if(req.method==='DELETE'){
      if(!timingSafeEqual(hash(req.headers['x-owner']||''),Buffer.from(current.owner,'hex')))return reply(403)
      fs.unlinkSync(file);return reply(200,{deleted:true})
    }
    if(req.method==='GET'){
      if(req.headers['if-none-match']==='"'+current.rev+'"')return reply(304)
      return reply(200,{rev:current.rev,box:current.box})
    }
    if(!create&&req.method!=='PUT')return reply(405)
    let size=0
    const chunks=[]
    for await(const chunk of req){
      size+=chunk.length
      if(size>maxBody)return reply(413)
      chunks.push(chunk)
    }
    const {box}=JSON.parse(Buffer.concat(chunks).toString())
    if(typeof box==='string'&&box.length>maxBox)return reply(413)
    if(typeof box!=='string'||box.length<40||!/^[a-zA-Z0-9+/]+=*$/.test(box))return reply(400)
    if(create){
      const access=token(),owner=token()
      write(file,{access:hash(access).toString('hex'),owner:hash(owner).toString('hex'),box,rev:1})
      return reply(201,{id,access,owner,rev:1})
    }
    // Re-read after the asynchronous body read. No awaits between check and rename.
    const row=read()
    if(!row||req.headers['if-match']!=='"'+row.rev+'"')return reply(409)
    row.rev++;row.box=box
    write(file,row)
    reply(200,{rev:row.rev})
   }catch(err){
    if(!res.destroyed&&!res.headersSent)reply(err instanceof SyntaxError?400:['EDQUOT','ENOSPC'].includes(err.code)?507:500)
  }finally{if(res.writableFinished||res.destroyed)release()}
})
server.requestTimeout=20000
server.headersTimeout=10000
server.keepAliveTimeout=5000
server.maxHeadersCount=64
server.maxRequestsPerSocket=100
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close())
server.listen(Number(PORT),HOST,()=>console.log('CircuitFlow ready on '+server.address().port))

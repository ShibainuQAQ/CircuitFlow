import {teams} from "./teams.mjs"
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'

const {CREATE_TOKEN,DATA_DIR='./data',PORT='8787',HOST='127.0.0.1'}=process.env
if(!CREATE_TOKEN||CREATE_TOKEN.length<32)throw Error('Set CREATE_TOKEN (at least 32 characters)')
fs.mkdirSync(DATA_DIR,{recursive:true,mode:0o700})
const hash=text=>createHash('sha256').update(text).digest()
const token=()=>randomBytes(24).toString('base64url')
const same=(a,b)=>timingSafeEqual(hash(a),hash(b))
function write(file,obj){
  const tmp=file+'.tmp'
  fs.writeFileSync(tmp,JSON.stringify(obj),{mode:0o600})
  fs.renameSync(tmp,file)
}
const handleTeams=teams(DATA_DIR,CREATE_TOKEN,write)
const server=http.createServer(async(req,res)=>{
  const reply=(status,obj={})=>{
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'})
    res.end(JSON.stringify(obj))
  }
  try{
    const origin=req.headers.origin
    if(origin){
      if(origin!=='https://yiye.invalid'&&!(process.env.TEST_BROWSER==='1'&&origin==='null'))return reply(403)
      res.setHeader('Access-Control-Allow-Origin',origin)
      res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, If-Match, If-None-Match, X-Owner')
      res.setHeader('Access-Control-Allow-Methods','POST, GET, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Max-Age','600')
    }
    if(req.method==='OPTIONS')return reply(204)
    if(req.url==='/health'&&req.method==='GET')return reply(200,{ok:true})
    if(req.url.startsWith("/v2/"))return await handleTeams(req,reply)
    const match=/^\/v1\/rooms(?:\/([\w-]{32}))?$/.exec(req.url)
    if(!match)return reply(404)
    const auth=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1]
    const create=!match[1]&&req.method==='POST'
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
      if(size>3000000)return reply(413)
      chunks.push(chunk)
    }
    const {box}=JSON.parse(Buffer.concat(chunks).toString())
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
  }catch(err){reply(err instanceof SyntaxError?400:500)}
})
server.requestTimeout=20000
server.listen(Number(PORT),HOST,()=>console.log('CircuitFlow ready on '+server.address().port))

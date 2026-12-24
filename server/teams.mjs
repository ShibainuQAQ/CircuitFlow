// v2 keeps per-device authorization outside the encrypted project snapshot.
// One process per data directory. All read/check/rename operations are synchronous.
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'

const token=()=>randomBytes(24).toString('base64url')
const digest=value=>createHash('sha256').update(value).digest()
const key=value=>digest(value).toString('hex')
const isBox=s=>typeof s==='string'&&s.length>=40&&s.length<=maxBox&&/^[a-zA-Z0-9+/]+=*$/.test(s)
const roleName=['owner','admin','member']
const display=s=>typeof s==='string'&&s.trim().length>0&&s.length<=24&&!/[\u0000-\u001f]/.test(s)
export function setting(name,fallback,min=0){
  const raw=process.env[name]
  const n=Number(raw===undefined||raw===''?fallback:raw)
  if(!Number.isSafeInteger(n)||n<min)throw Error('Invalid '+name)
  return n
}
export const maxBox=setting('MAX_BOX_BYTES',2950000,1)
export const maxBody=Math.min(3000000,maxBox+4096)
const rates={CREATE:10,JOIN:60,WRITE:120,TEAM_WRITE:60,READ:300,AUTH_FAIL:30}
for(const k in rates)rates[k]=setting('RATE_'+k+'_PER_MIN',rates[k],1)
const buckets=new Map()
let minute
function charge(kind,id,add=1){
  const now=Math.floor(Date.now()/60000)
  if(now!==minute){buckets.clear();minute=now}
  const key=kind+':'+id,n=buckets.get(key)||0
  if(n>=rates[kind]||(!n&&buckets.size>=10000))return false
  if(add)buckets.set(key,n+1)
  return true
}
export function guard(req){
  const forwarded=process.env.TRUST_PROXY==='1'&&req.headers['x-forwarded-for']?.split(',').map(s=>s.trim()).filter(Boolean).pop()
  const ip=(forwarded||req.socket.remoteAddress||'local').slice(0,64)
  return {
    allow:kind=>charge('AUTH_FAIL',ip,0)&&charge(kind,ip),
    failed:()=>charge('AUTH_FAIL',ip),
    write:id=>charge('TEAM_WRITE',id)
  }
}
export function teams(dir,adminToken,write){
  const quick=process.env.QUICK_CREATE==='1'
  const limit=Number(process.env.MAX_TEAMS||50)
  if(!Number.isInteger(limit)||limit<1)throw Error('Invalid MAX_TEAMS')
  const quota=process.env.MAX_TOTAL_BYTES?setting('MAX_TOTAL_BYTES'):setting('MAX_TOTAL_MB',256)*1048576
  const ttl=setting('TEAM_TTL_DAYS',90)*86400000
  const files=new Map()
  let total=0,nextSweep=0
  for(const name of fs.readdirSync(dir)){
    if(!/^team-[\w-]{32}\.json$/.test(name))continue
    const file=path.join(dir,name),{size,mtimeMs}=fs.statSync(file)
    let updatedAt=mtimeMs
    if(ttl){
      try{
        const row=JSON.parse(fs.readFileSync(file,'utf8'))
        if(Number.isFinite(row.updatedAt))updatedAt=row.updatedAt
      }catch{console.warn('Cannot inspect',name);updatedAt=Infinity}
    }
    files.set(file,{size,updatedAt})
    total+=size
  }
  function remove(file){
    fs.unlinkSync(file)
    total-=files.get(file).size
    files.delete(file)
  }
  function sweep(){
    const now=Date.now()
    if(!ttl||now<nextSweep)return
    nextSweep=now+3600000
    for(const [file,row] of files)if(now-row.updatedAt>ttl)remove(file)
  }
  function save(file,team){
    team.updatedAt=Date.now()
    const json=JSON.stringify(team),size=Buffer.byteLength(json)
    const after=total+size-(files.get(file)?.size||0)
    if(quota&&after>quota)throw Object.assign(Error('quota'),{code:'EDQUOT'})
    write(file,json)
    files.set(file,{size,updatedAt:team.updatedAt})
    total=after
  }
  sweep()
  return async(req,reply,rate)=>{
    sweep()
    const method=req.method
    const auth=/^Bearer ([^\s]{1,512})$/.exec(req.headers.authorization||'')?.[1]||''
    const isRoot=auth&&timingSafeEqual(digest(auth),digest(adminToken))
    if(req.url==='/v2/status'&&method==='GET'){
      if(!rate.allow('READ'))return reply(429)
      return reply(200,{service:'CircuitFlow',version:'1.2.0',quick,api:2,maxBox,...(isRoot?{teams:files.size,limit}:{})})
    }
    const m=/^\/v2\/teams(?:\/([\w-]{32})(?:\/(join|invite|role|remove|backup|restore|cancel|leave))?)?$/.exec(req.url)
    if(!m)return reply(404)
    const [,id,action]=m
    const kind=!id?'CREATE':action==='join'?'JOIN':method==='GET'?'READ':'WRITE'
    if(!rate.allow(kind))return reply(429)
    let body={}
    if(['POST','PUT'].includes(method)){
      const cap=action?4096:maxBody
      if(Number(req.headers['content-length'])>cap)return reply(413)
      let size=0
      const chunks=[]
      for await(const chunk of req){
        size+=chunk.length
        if(size>cap)return reply(413)
        chunks.push(chunk)
      }
      body=JSON.parse(Buffer.concat(chunks).toString())
      if(typeof body?.box==='string'&&body.box.length>maxBox)return reply(413)
      if(!body||typeof body!=='object')return reply(400)
    }
    const file=path.join(dir,'team-'+(id||token())+'.json')
    function member(name,role,secret){
      return {id:token(),name:name.trim(),role,hash:key(secret)}
    }
    function info(team,who){
      return {rev:team.rev,role:who.role,self:who.id,backupAt:team.backup?.at||0,
        users:team.users.map(({id,name,role})=>({id,name,role}))}
    }
    if(!id){
      if(method!=='POST')return reply(405)
      if(!quick&&!isRoot)return reply(401)
      if(!isBox(body.box)||!display(body.name))return reply(400)
      if(files.size>=limit)return reply(507)
      const access=token(),owner=member(body.name,'owner',access)
      const team={rev:1,box:body.box,users:[owner],invites:[]}
      save(file,team)
      return reply(201,{...info(team,owner),access,id:path.basename(file,'.json').slice(5)})
    }
    if(!auth||!files.has(file))return reply(403)
    const team=JSON.parse(fs.readFileSync(file,'utf8'))
    const valid=x=>timingSafeEqual(digest(auth),Buffer.from(x.hash,'hex'))
    team.invites=team.invites.filter(x=>x.expires>Date.now())
    if(action==='join'&&method==='POST'){
      const invite=team.invites.find(valid)
      if(!invite)return reply(403)
      if(!display(body.name))return reply(400)
      if(team.users.length>=40)return reply(507)
      const access=token(),user=member(body.name,'member',access)
      team.users.push(user)
      team.invites=team.invites.filter(x=>x!==invite)
      save(file,team)
      return reply(200,{...info(team,user),access,box:team.box})
    }
    const who=team.users.find(valid)
    if(!who)return reply(403)
    const owner=who.role==='owner',admin=owner||who.role==='admin'
    const fresh=req.headers['if-match']==='"'+team.rev+'"'
    if(!action&&method==='GET'){
      return reply(200,{...info(team,who),...(req.headers['if-none-match']==='"'+team.rev+'"'?{}:{box:team.box})})
    }
    if(kind==='WRITE'&&!rate.write(id))return reply(429)
    if(!action&&method==='DELETE'&&owner){
      remove(file)
      return reply(200,{deleted:true})
    }
    if(action==='leave'&&method==='POST'&&!owner){
      team.users=team.users.filter(u=>u!==who)
      team.invites=team.invites.filter(x=>x.by!==who.id)
      save(file,team)
      return reply(200,{left:true})
    }
    if(!action&&method==='PUT'){
      if(!fresh)return reply(409)
      if(!isBox(body.box))return reply(400)
      team.box=body.box
      team.rev++
    }else if(method!=='POST'||!admin)return reply(403)
    else if(action==='invite'){
      if(team.invites.length>=30)return reply(429)
      const invite=token(),expires=Date.now()+24*3600000
      team.invites.push({hash:key(invite),by:who.id,expires})
      save(file,team)
      return reply(201,{invite,expires})
    }else if(action==='cancel'){
      team.invites=owner?[]:team.invites.filter(x=>x.by!==who.id)
    }else if(action==='backup'){
      team.backup={at:Date.now(),box:team.box}
    }else if(action==='restore'&&owner){
      if(!fresh||!team.backup||body.at!==team.backup.at)return reply(409)
      const previous=team.box
      team.box=team.backup.box
      team.backup={at:Date.now(),box:previous}
      team.rev++
    }else if(action==='role'||action==='remove'){
      const target=team.users.find(u=>u.id===body.id)
      if(!target||target.role==='owner'||(!owner&&target.role!=='member'))return reply(403)
      if(action==='role'){
        if(!owner||!roleName.slice(1).includes(body.role))return reply(403)
        target.role=body.role
      }else team.users=team.users.filter(u=>u!==target)
      team.invites=team.invites.filter(x=>x.by!==target.id)
    }else return reply(403)
    save(file,team)
    return reply(200,{...info(team,who),...(action==='restore'?{box:team.box}:{})})
  }
}

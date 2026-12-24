import init from './migrations/0001_teams.sql'
// Only hashes of bearer tokens reach D1. All mutations compare the full row serial,
// including membership changes. Snapshot revisions remain compatible with v2.
const token=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll('+','-').replaceAll('/','_')
const hash=async s=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))))
const member=async(name,role,key)=>({id:token(),name:name.trim(),role,hash:await hash(key)})
const info=(t,u)=>({role:u.role,self:u.id,users:t.users.map(({id,name,role})=>({id,name,role})),rev:t.rev,backupAt:t.backupAt})
const schema='SELECT serial,rev,users,invites,backupAt'
const maximum=384000
async function serve(req,db,reply){
  const path=new URL(req.url).pathname,method=req.method
  if(method==='OPTIONS')return reply(204)
  if(method==='GET'&&['/','/health','/v2/status'].includes(path)){
    await db.prepare('SELECT serial FROM teams LIMIT 1').first()
    return reply(200,{service:'CircuitFlow',api:2,version:'1.3.0',quick:true,ok:true,maxBox:maximum})
  }
  const m=/^\/v2\/teams(?:\/([\w-]{32})(?:\/(invite|join|role|remove|backup|restore|cancel|leave))?)?$/.exec(path)
  if(!m)return reply(404)
  const [,id,op]=m
  const auth=/^Bearer ([\w-]{32})$/.exec(req.headers.get('Authorization')||'')?.[1]
  const bucket=(await hash(req.headers.get('CF-Connecting-IP')||'local')).slice(0,2)
  const minute=Math.floor(Date.now()/60000)
  async function hit(kind){
    const row=await db.prepare('INSERT INTO quota(slot,minute,hits) VALUES(?,?,1) ON CONFLICT(slot) DO UPDATE SET hits=CASE WHEN minute=excluded.minute THEN hits+1 ELSE 1 END, minute=excluded.minute RETURNING hits').bind(kind+bucket,minute).first()
    return row.hits
  }
  const failures=await db.prepare('SELECT hits FROM quota WHERE slot=? AND minute=?').bind('fail'+bucket,minute).first()
  if(failures?.hits>=30)return reply(429)
  const denied=async()=>reply(await hit('fail')>30?429:403)
  if(id&&!auth)return denied()
  if(!id&&method!=='POST'||op&&method!=='POST')return reply(405)
  if(!id||op==='join'||op==='invite'){
    if(await hit(op||'create')>(id?30:6))return reply(429)
  }
  let b={}
  if(method==='POST'||method==='PUT'){
    const size=Number(req.headers.get('Content-Length')||0)
    if(size>(op?4096:maximum+1024))return reply(413)
    const text=await req.text()
    if(!text)return reply(400)
    if(new TextEncoder().encode(text).length>(op?4096:maximum+1024))return reply(413)
    try{b=JSON.parse(text)}catch{return reply(400)}
    if(!b||typeof b!=='object')return reply(400)
  }
  if((!id||op==='join')&&(typeof b.name!=='string'||!b.name.trim()||b.name.length>24||/[\x00-\x1f]/.test(b.name)))return reply(400)
  if(!id||method==='PUT'){
    if(typeof b.box!=='string'||b.box.length<40||b.box.length>maximum||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.box))return reply(413)
  }
  if(!id){
    const key=token(),access=token(),owner=await member(b.name,'owner',access)
    const result=await db.prepare('INSERT INTO teams(id,users,box) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM teams)<400').bind(key,JSON.stringify([owner]),b.box).run()
    if(!result.meta.changes)return reply(507)
    return reply(201,{id:key,access,...info({users:[owner],rev:1,backupAt:0},owner)})
  }
  const digest=await hash(auth)
  const match=req.headers.get('If-Match'),cached=req.headers.get('If-None-Match')
  for(let attempt=0;attempt<3;attempt++){
    const read=method==='GET'||op==='join'
    const sql=schema+(read?',CASE WHEN rev=? THEN NULL ELSE box END AS box':'')+' FROM teams WHERE id=?'
    const ver=method==='GET'&&/^"\d+"$/.test(cached)?Number(cached.slice(1,-1)):-1
    const t=await db.prepare(sql).bind(...(read?[ver,id]:[id])).first()
    if(!t)return denied()
    t.users=JSON.parse(t.users)
    t.invites=JSON.parse(t.invites).filter(i=>i.until>Date.now())
    let u=t.users.find(x=>x.hash===digest),extra={},set='',args=[]
    if(op==='join'){
      if(!t.invites.some(i=>i.hash===digest))return denied()
      if(t.users.length>=40)return reply(507)
      const access=token()
      u=await member(b.name,'member',access)
      t.users.push(u)
      t.invites=t.invites.filter(i=>i.hash!==digest)
      extra={access,box:t.box}
    }else{
      if(!u)return denied()
      const owner=u.role==='owner',admin=owner||u.role==='admin'
      if(method==='GET')return reply(200,{...info(t,u),...(t.box?{box:t.box}:{})})
      if(method==='DELETE'&&owner){
        const deleted=await db.prepare('DELETE FROM teams WHERE id=? AND serial=?').bind(id,t.serial).run()
        return reply(deleted.meta.changes?200:409)
      }
      if(method==='PUT'){
        if(match!=='"'+t.rev+'"')return reply(409)
        set=',box=?,rev=rev+1';args=[b.box];t.rev++
      }else if(op==='leave'&&!owner){
        t.users=t.users.filter(x=>x!==u)
        t.invites=t.invites.filter(i=>i.by!==u.id)
      }else if(!admin)return denied()
      else if(op==='invite'){
        if(t.invites.length>=30)return reply(429)
        extra={invite:token(),expires:Date.now()+86400000}
        t.invites.push({by:u.id,until:extra.expires,hash:await hash(extra.invite)})
      }else if(op==='cancel')t.invites=t.invites.filter(i=>!owner&&i.by!==u.id)
      else if(op==='backup'){
        t.backupAt=Date.now()
        set=',backup=box,backupAt=?';args=[t.backupAt]
      }else if(op==='restore'&&owner){
        if(!t.backupAt||b.at!==t.backupAt||match!=='"'+t.rev+'"')return reply(409)
        t.rev++;t.backupAt=Date.now()
        set=',box=backup,backup=box,backupAt=?,rev=rev+1';args=[t.backupAt]
      }else if(op==='role'||op==='remove'){
        const v=t.users.find(x=>x.id===b.id)
        if(!v||v.role==='owner'||(!owner&&v.role!=='member'))return denied()
        if(op==='role'){
          if(!owner||!['admin','member'].includes(b.role))return denied()
          v.role=b.role
        }else t.users=t.users.filter(x=>x!==v)
        t.invites=t.invites.filter(i=>i.by!==v.id)
      }else return denied()
    }
    const result=await db.prepare('UPDATE teams SET serial=serial+1,users=?,invites=?'+set+' WHERE id=? AND serial=?')
      .bind(JSON.stringify(t.users),JSON.stringify(t.invites),...args,id,t.serial).run()
    if(result.meta.changes)return reply(200,{...info(t,u),...extra})
  }
  return reply(409)
}
export default {
  async fetch(req,env){
    const origin=req.headers.get('Origin')
    const headers={'X-Content-Type-Options':'nosniff','Access-Control-Expose-Headers':'Retry-After','Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'https://yiye.invalid',
      'Access-Control-Allow-Headers':'Authorization, Content-Type, If-Match, If-None-Match','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Max-Age':'86400'}
    const reply=(status,body={})=>new Response(status===204?null:JSON.stringify(body),{status,headers:status===429?{...headers,'Retry-After':'60'}:headers})
    if(origin&&origin!==headers['Access-Control-Allow-Origin'])return reply(403)
    try{
      try{return await serve(req.clone(),env.DB,reply)}
      catch(err){
        // Deploy-button users start with a fresh, automatically provisioned D1.
        if(!/no such table: (teams|quota)\b/i.test(err.message))throw err
        await env.DB.batch(init.split(';').map(s=>s.trim()).filter(Boolean).map(s=>env.DB.prepare(s)))
        return await serve(req,env.DB,reply)
      }
    }catch{return reply(503)}
  }
}

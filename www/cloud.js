'use strict'
const sessionKey='circuitflow-online-v1'
const ownerKey=r=>'cf-owner-'+r.origin+'-'+r.remoteId
function serverOrigin(value){
  let u;try{u=new URL(value)}catch{throw Error('请填写完整的 HTTPS 服务地址')}
  if((u.protocol!=='https:'&&(window.Yiye||u.protocol!=='http:'||u.hostname!=='127.0.0.1'))||
    u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('请填写 HTTPS 服务根地址')
  return u.origin
}
function encodeBytes(bytes){
  let binary=''
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(binary)
}
const decodeBytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
function aes(secret){
  return crypto.subtle.importKey('raw',decodeBytes(secret),'AES-GCM',false,['encrypt','decrypt'])
}
async function seal(data,secret){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const contents=new TextEncoder().encode(JSON.stringify(data))
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(secret),contents)
  const bytes=new Uint8Array(12+encrypted.byteLength)
  bytes.set(iv);bytes.set(new Uint8Array(encrypted),12)
  return encodeBytes(bytes)
}
async function unseal(box,secret,raw=false){
  const bytes=decodeBytes(box)
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},await aes(secret),bytes.slice(12))
  const decoded=JSON.parse(new TextDecoder().decode(plain))
  return raw?decoded:Exchange.clean(decoded)
}
async function requestServer(origin,id,token,method,box,headers={}){
  if(box?.length>2950000)throw Error('项目数据过大，请先备份或精简记录')
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000)
  try{
    const response=await fetch(origin+'/v1/rooms'+(id?'/'+id:''),{
      method,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ac.signal,
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},
      body:box?JSON.stringify({box}):undefined
    })
    if(response.status===429||response.status===503){
      const seconds=response.headers.get('Retry-After')
      const error=Object.assign(Error(response.status===429?'操作过于频繁，请稍后再试':'服务暂不可用'),{status:response.status})
      if(/^\d+$/.test(seconds))error.retryAfterMs=Math.min(300000,Math.max(5000,Number(seconds)*1000))
      throw error
    }
    if(response.status===409)return {wait:true}
    if(response.status===304)return {unchanged:true}
    if(response.status===413)throw Error('项目数据过大，暂时无法同步')
    if([401,403,404].includes(response.status))throw Error('口令无效或共享已结束')
    if(!response.ok)throw Error('服务暂时不可用')
    return await response.json()
  }catch(e){
    if(e instanceof TypeError||e.name==='AbortError')throw Error('未连上服务，请检查网络和地址')
    throw e
  }finally{clearTimeout(timer)}
}
function cloudRoom(code){
  const m=/^CF1\|([^|]+)\|([\w-]{32})\|([\w-]{32})\|([a-zA-Z0-9+/]{43}=)$/.exec(code)
  if(!m)throw Error('邀请码不完整')
  return {code,cloud:true,origin:serverOrigin(m[1]),remoteId:m[2],access:m[3],secret:m[4],message:'正在连接'}
}
async function rememberRoom(r){
  await vaultPut(sessionKey,JSON.stringify({code:r.code,id:r.id,owner:r.owner}))
}
async function resumeCloud(){
  try{
    for(const name of Object.keys(localStorage))if(name.startsWith('cf-owner-'))await vaultGet(name)
    const stored=JSON.parse(await vaultGet(sessionKey))
    if(localStorage.getItem('cf-active'))return await reconnect(localStorage.getItem('cf-active'))
    if(room)return
    if(!stored||!getProject(stored.id))return
    room={...cloudRoom(stored.code),id:stored.id,owner:stored.owner}
    pollRoom(room)
  }catch{toast('请重新加入在线协作')}
}
async function onlineExchange(r,request){
  const {origin,remoteId,access,secret}=r
  if(!request.next){
    const res=await requestServer(origin,remoteId,access,'GET',null,r.cache?{'If-None-Match':'"'+r.rev+'"'}:{})
    if(!res.unchanged){
      r.cache=await unseal(res.box,secret)
      r.rev=res.rev
    }
    return {data:r.cache}
  }
  const res=await requestServer(origin,remoteId,access,'PUT',await seal(request.next,secret),{'If-Match':'"'+r.rev+'"'})
  if(res.wait)return res
  r.cache=request.next;r.rev=res.rev
  return {data:r.cache}
}
function startCloud(){
  const p=current()
  openSheet('发起异地协作',
    field('服务地址',input('endpoint','','https://…','type="url" required autocomplete="off"'))+
    field('创建口令',input('createToken','','由部署者提供','type="password" required autocomplete="off"'))+
    help('队长只需创建一次。服务端保存加密数据。邀请码含读写权限，仅发给队员。个人清单不会上传。'),
    async()=>{
      const btn=$('.primary')
      if(btn.disabled)return
      btn.disabled=true;btn.textContent='连接中'
      try{
        const origin=serverOrigin(val('endpoint')),token=val('createToken')
        const secret=encodeBytes(crypto.getRandomValues(new Uint8Array(32)))
        const data=snapshot(p.id)
        const res=await requestServer(origin,'',token,'POST',await seal(data,secret))
        const r=cloudRoom(['CF1',origin,res.id,res.access,secret].join('|'))
        if(!btn.isConnected||!sheet.open)return
        r.owner=res.owner;r.id=p.id;r.message='已同步 '+clockText()
        acceptSnapshot(data,true)
        await vaultPut(ownerKey(r),r.owner);await rememberRoom(r);room=r
        sheet.close();renderContent();sharingForm(r)
      }catch(e){error(e instanceof TypeError?'请检查 HTTPS 服务地址':e.message)}
      finally{btn.disabled=false;btn.textContent='创建'}
    },null,'创建')
}
async function closeOnline(r){
  if(!confirm('将删除服务器上的这份项目，所有队员停止同步。本机和队员手机上的副本都会保留。'))return
  try{
    await requestServer(r.origin,r.remoteId,r.access,'DELETE',null,{'X-Owner':r.owner})
    localStorage.removeItem(ownerKey(r));stopSharing();sheet.close();renderContent();toast('已结束在线共享')
  }catch(e){error(e.message)}
}

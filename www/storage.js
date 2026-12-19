'use strict'
// Android uses a non-exportable Keystore key. Browser previews use a non-extractable IndexedDB key.
let browserKey
async function previewKey(){
  if(!browserKey)browserKey=(async()=>{
    const generated=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('cf-device',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('device')
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>{
        const conn=request.result,tx=conn.transaction('device','readwrite'),s=tx.objectStore('device'),read=s.get('key')
        read.onsuccess=()=>{if(!read.result)s.add(generated,'key')}
        tx.oncomplete=()=>{conn.close();resolve(read.result||generated)}
        tx.onabort=()=>reject(tx.error)
      }
    })
  })()
  return browserKey
}
const utf=s=>new TextEncoder().encode(s)
async function wrapValue(name,value,encrypt){
  if(native?.vault){
    const out=native.vault(name,value,encrypt)
    if(!out)throw Error('设备无法保护凭据，请检查系统密钥存储')
    return out
  }
  const k=await previewKey(),data=encrypt?utf(value):decodeBytes(value)
  const iv=encrypt?crypto.getRandomValues(new Uint8Array(12)):data.slice(0,12)
  const config={name:'AES-GCM',iv,additionalData:utf(name)}
  if(!encrypt)return new TextDecoder().decode(await crypto.subtle.decrypt(config,k,data.slice(12)))
  const box=new Uint8Array(12+data.length+16)
  box.set(iv);box.set(new Uint8Array(await crypto.subtle.encrypt(config,k,data)),12)
  return encodeBytes(box)
}
async function vaultPut(name,value){
  const protectedValue=await wrapValue(name,value,true)
  localStorage.setItem(name,'enc2:'+protectedValue)
}
async function vaultGet(name){
  const s=localStorage.getItem(name)
  if(!s)return null
  if(s.startsWith('enc2:'))return wrapValue(name,s.slice(5),false)
  await vaultPut(name,s)
  return s
}
async function backupKey(password,salt){
  const k=await crypto.subtle.importKey('raw',utf(password),'PBKDF2',false,['deriveBits'])
  return encodeBytes(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},k,256)))
}
function backupPayload(){
  return {projects:db.projects,tasks:db.tasks,identity:db.identity||{},bases:db.bases||{}}
}
function validateBackup(raw){
  if(!Array.isArray(raw.projects)||!Array.isArray(raw.tasks))throw Error('备份格式错误')
  const out={projects:[],tasks:[],identity:{},bases:{}},seen=new Set()
  const taskMap=new Map()
  for(const t of raw.tasks){
    if(taskMap.has(t.id))throw Error('任务重复')
    taskMap.set(t.id,t)
  }
  function append(p,normal=false){
    const list=raw.tasks.filter(t=>(t.project||'')===(p?.id||''))
    const clean=Exchange.clean({...(p||{id:'inbox0',title:'',color:'#20624f'}),tracks:p?.tracks||[{id:'blank0',title:''}],tasks:list})
    for(const t of clean.tasks){if(!p)t.project='';taskMap.set(t.id,t)}
    if(!p)return
    delete clean.tasks
    if(normal)delete clean.tracks
    out.projects.push(clean)
    const base=raw.bases?.[p.id]
    if(base&&base.id===p.id&&!normal)out.bases[p.id]=Exchange.clean(base)
    const who=raw.identity?.[p.id]
    if(who&&person(clean,who))out.identity[p.id]=who
  }
  for(const p of raw.projects){
    if(!p.id||seen.has(p.id))throw Error('项目重复')
    seen.add(p.id);append(p,!p.tracks)
  }
  for(const t of raw.tasks)if(t.project&&!seen.has(t.project))throw Error('项目缺失')
  append(null)
  out.tasks=[...taskMap.values()]
  return out
}
function saveBackupFile(content){
  const name='CircuitFlow-'+day()+'.json'
  if(native?.exportCsv)return native.exportCsv(name,content)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([content],{type:'application/json'}));a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function backupForm(restore=false){
  openSheet(restore?'导入备份':'本机备份',
    help(restore?'选择导出的 JSON 文件并输入备份密码。确认前不会覆盖数据。':
      db.projects.length+' 个项目 · '+db.tasks.length+' 项任务。包含物料、记录与链接，不含邀请码和服务凭据。请妥善保管密码。')+
    (restore?'<input type="file" id="source" required accept=".json,application/json">':'')+
    field('备份密码',input('pass','','至少 8 位','type="password" autocomplete="new-password" required minlength="8"'))+
    (restore?'':field('再次输入',input('repeat','','确认密码','type="password" autocomplete="new-password" required')))+
    actions([[restore?'exportLocal':'importLocal',restore?'改为导出备份':'从文件导入']]),()=>busy(async()=>{
      const pass=$('#pass').value
      if(!restore){
        if(pass!==$('#repeat').value)throw Error('两次密码不一致')
        const salt=crypto.getRandomValues(new Uint8Array(16))
        const payload=JSON.parse(JSON.stringify(backupPayload()))
        validateBackup(payload)
        const box=await seal(payload,await backupKey(pass,salt))
        saveBackupFile(JSON.stringify({format:'CircuitFlow1',salt:encodeBytes(salt),box}))
        sheet.close()
      }else{
        if(room)throw Error('请先暂停协作，再恢复备份')
        const file=$('#source').files[0]
        if(!file||file.size>16000000)throw Error('请选择小于 16 MB 的备份')
        let incoming
        try{
          const data=JSON.parse(await file.text())
          if(data.format!=='CircuitFlow1')throw Error()
          incoming=validateBackup(await unseal(data.box,await backupKey(pass,decodeBytes(data.salt)),true))
        }catch{throw Error('密码错误或备份文件无效，原数据未改变')}
        if(!confirm('将用备份的 '+incoming.projects.length+' 个项目和 '+incoming.tasks.length+' 项任务替换本机数据。若未备份当前数据请取消。确认恢复？'))return
        const previous=db
        db=incoming
        if(!save(previous,true))throw Error('空间不足，未恢复')
        sheet.close();go('projects');toast('已恢复本机数据')
      }
    }),null,restore?'检查':'导出')
}
Object.assign(moreActions,{importLocal:()=>backupForm(true),exportLocal:()=>backupForm()})

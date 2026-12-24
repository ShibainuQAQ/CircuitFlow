'use strict'
// A host accepts compare-and-swap updates only for the explicitly shared contest.
// Each guest retains its last shared snapshot for a three-way merge on reconnect.
let room=null, pending=null
function joinButton(){
  return `<section class="homeTop" aria-label="项目入口">
    <button class="joinCta" data-act="join">${icon('scan',23)}
      <span class="joinText"><b>受邀加入项目</b><small>扫码、选图或粘贴邀请码</small></span>${icon('right',19)}
    </button>
    <div class="homeList">
      ${[['add','plus','新建项目'],['contest','flag','新建竞赛'],['modes','users','协作与备份']].map(([act,glyph,text])=>
        `<button class="homeItem" data-act="${act}">${icon(glyph,21)}<b>${text}</b></button>`).join('')}
    </div>
  </section>`
}
function snapshot(id){
  const p=getProject(id)
  return p&&Exchange.clean({...p,tasks:db.tasks.filter(t=>t.project===id)})
}
function roomStatus(id){
  return room?.id===id?room.message:''
}
function statusRoom(r,msg){
  if(room!==r)return
  r.message=msg
  const status=$('#roomStatus')
  if(status&&project===r.id)status.textContent=msg
}
function stopSharing(){
  if(room?.host)native.stopRoom()
  if(room?.cloud)localStorage.removeItem(sessionKey)
  if(room?.team)localStorage.removeItem('cf-active')
  native?.watchTeam?.('')
  room=null
  if(pending)pending.resolve({})
  pending=null
}
function sharingForm(r){
  const p=getProject(r.id)
  const contents=r.cloud||r.host?(r.cloud?help('持码者可查看和编辑本项目。仅发给可信队员。前台每 6 秒检查更新，退出应用后下次打开继续同步。'):'<p>请用可信渠道把邀请码发给队员。持码者能查看和修改本项目，包括物料及链接。保持本机应用在前台，结束共享后此码失效。</p>')+
    '<textarea readonly id="invite" rows="2" aria-label="邀请码">'+esc(r.code)+'</textarea><button type="button" class="manage" id="copyCode">复制邀请码</button>':
    help('同一网络下，应用在前台时定期同步。离开后保留本机副本，可用新邀请码重新加入。')
  openSheet(r.host?'正在共享':'协作同步',help(esc(p.title))+contents+
    '<p>'+esc(r.message)+'</p>'+(r.owner?'<button class="danger" type="button" id="closeCloud">结束所有人的在线共享</button>':'')+'<button type="button" class="danger" id="leave">'+(r.host?'结束共享':'断开连接')+'</button>',()=>sheet.close(),null,'完成')
  if(r.owner)$('#closeCloud').onclick=()=>closeOnline(r)
  if(r.host||r.cloud)$('#copyCode').onclick=async()=>{
    try{
      if(native?.copyInvite)native.copyInvite(r.code)
      else await navigator.clipboard.writeText(r.code)
      $('#copyCode').textContent='已复制'
    }catch{$('#invite').select();error('请手动复制邀请码')}
  }
  $('#leave').onclick=()=>{if(r.owner&&!confirm('断开后其他队员仍可同步。请先保存邀请码，以便在此设备重新连接。继续断开？'))return;stopSharing();sheet.close();renderContent()}
}
function shareForm(){
  if(room&&!room.id)return toast('正在加入，请稍候')
  if(room?.id===project)return room.team?teamPanel(room):sharingForm(room)
  modesForm()
}
function lanForm(){
  openSheet('同网协作',help('连接同一 Wi-Fi 或热点。队长点「发起」，队员在项目页点「受邀加入项目」。请仅与可信队员分享。')+
    help('只共享本项目的任务、队员、物料、链接和记录。队员可查看与编辑。保持应用在前台以接收更新。')+
    '<button type="button" class="manage" id="useCode">已有邀请码，加入协作</button>',()=>{
    try{snapshot(project)}catch{return error('数据超出共享限制')}
    const code=native.startRoom()
    if(!code)return error('未找到可用的局域网，请检查 Wi-Fi 或热点')
    room={id:project,host:true,code,message:'已开启共享，等待队员加入'}
    sheet.close();renderContent();sharingForm(room)
  },null,'发起')
  $('#useCode').onclick=()=>{sheet.close();joinForm()}
}
function joinForm(){
  if(room)return toast('请先在团队页断开当前协作')
  openSheet('加入项目',input('title','','粘贴队长发来的邀请码','required maxlength="600" autocomplete="off"')+
    bar(tool('scan','扫码加入'),tool('pickPhoto','从相册选择'))+
    '<input hidden id="photo" type="file" accept="image/*"><video hidden muted playsinline id="camera"></video><p id="sourceName"></p>'+
    field('我的昵称',input('joinNick','','新版团队必填','maxlength="24" autocomplete="off"'))+help('支持异地和同网邀请码。只粘贴可信队员发来的邀请码。'),()=>{
    stopScan();$('#camera').hidden=true
    const code=val('title')
    if(code.startsWith('CF2|'))return busy(()=>joinTeam(code,val('joinNick')))
    if(code.startsWith('CF1|')){
      try{room=cloudRoom(code)}catch{return error('请检查异地邀请码与服务地址')}
      sheet.close();toast('正在加入项目');pollRoom(room);return
    }
    if(!native?.exchange)return error('同网协作请在安卓应用中使用')
    if(!/^\d{1,3}(\.\d{1,3}){3}:\d{4,5}\/[a-zA-Z0-9_-]{22}$/.test(code))return error('邀请码格式不正确')
    const r={code,message:'正在连接',host:false}
    room=r;sheet.close();toast('正在连接队长的手机');pollRoom(r)
  },null,'加入')
  $('#title').oninput=updateSource;$('#photo').onchange=e=>readPhoto(e.target)
}
function clockText(){return new Date().toTimeString().slice(0,8)}
function acceptSnapshot(data,guest){
  const p=Exchange.clean(data)
  const {tasks,...info}=p
  const other=db.tasks.filter(t=>t.project!==p.id)
  const keys=new Set(other.map(t=>t.id))
  if(tasks.some(t=>keys.has(t.id)))throw Error('发现任务编号冲突，无法同步')
  const prev=JSON.parse(JSON.stringify(db))
  const existing=getProject(p.id)
  if(existing)Object.assign(existing,info)
  else db.projects.push(info)
  db.tasks=[...other,...tasks]
  if(guest){if(!db.bases)db.bases={};db.bases[p.id]=JSON.parse(JSON.stringify(p))}
  if(!save(prev,false))throw Error('存储空间不足')
  render()
}
window.receiveRoom=raw=>{
  try{
    const r=room
    if(!r?.host||document.hidden)return {wait:true}
    const req=JSON.parse(raw),now=snapshot(r.id)
    if(req.next){
      if(sheet.open||undo||!Exchange.same(now,req.expected))return {wait:true}
      if(req.next.id!==r.id)return {}
      acceptSnapshot(req.next,false)
    }
    statusRoom(r,'最近连接 '+clockText())
    return {data:snapshot(r.id)}
  }catch{return {invalid:true}}
}
window.roomReply=(ticket,text)=>{
  if(!pending||ticket!==pending.ticket)return
  try{pending.resolve(JSON.parse(text))}catch{pending.resolve({})}
  pending=null
}
function send(r,request){
  if(r.team)return teamExchange(r,request)
  if(r.cloud)return onlineExchange(r,request)
  return new Promise(resolve=>{
    const ticket=uid()
    pending={ticket,resolve}
    native.exchange(r.code,JSON.stringify(request),ticket)
    setTimeout(()=>{if(pending?.ticket===ticket)window.roomReply(ticket,'{}')},14000)
  })
}
function conflictText(row,p){
  if(row===undefined)return '已删除'
  if(typeof row==='string')return row||'未设置'
  if(row.qty)return [row.title,row.spec,row.date,row.qty+' × ¥'+Ledger.unit(row.units),person(p,row.payer),Ledger.states[row.state],row.memo].filter(Boolean).join(' · ')
  if('done' in row)return [row.title,p.tracks.find(t=>t.id===row.track)?.title,person(p,row.owner),row.done?'完成':row.phase||'待办',row.date,row.time,row.blocker,row.next].filter(Boolean).join(' · ')
  return [row.title,row.role,row.url,row.text].filter(Boolean).join(' · ')
}
function conflictForm(r,conflicts,remote){
  r.paused=true
  const local=snapshot(r.id)
  const blocks=conflicts.map(({name,mine,theirs},i)=>
    `<fieldset><legend>${esc(name)}</legend>`+
    [['mine','本机',mine,local],['peer','对方',theirs,remote]].map(([side,title,row,p])=>
      `<label><input type="radio" name="decision${i}" value="${side}" required><span>${title} · ${esc(conflictText(row,p))}</span></label>`
    ).join('')+'</fieldset>').join('')
  openSheet('修改冲突',help('逐项选择要保留的版本。关闭将暂停协作，各自保留原有修改。')+blocks,()=>{
    const side=conflicts.map((_,i)=>sheet.querySelector('input[name=decision'+i+']:checked').value)
    r.choice={remote,local,side}
    sheet.close()
  },null,'合并')
  sheet.addEventListener('close',()=>{
    r.paused=false
    if(!r.choice){stopSharing();renderContent();toast('已断开，双方修改保留在各自手机')}
    else pollRoom(r)
  },{once:true})
}
const pollDelay=ms=>Math.round(ms*(0.8+Math.random()*0.4))
async function pollRoom(r){
  if(!r||r!==room||r.host||r.working||r.paused||sheet.open||document.hidden||undo)return
  r.working=true
  const previousRev=r.rev
  r.due=Date.now()+pollDelay(6000)
  try{
    if(r.team&&!navigator.onLine)throw Error('当前离线')
    const reply=await send(r,{})
    if(room!==r)return
    const first=!r.id
    if(!reply.data)throw Error(reply.wait?'队长暂时不在线':'连接失败，请检查邀请码和网络')
    const remote=Exchange.clean(reply.data)
    if(!first&&remote.id!==r.id)throw Error('共享的项目已改变')
    if(sheet.open||undo){if(first)throw Error('请在关闭编辑后重新加入');return}
    const local=snapshot(remote.id)
    let result=remote
    if(local&&!Exchange.same(local,remote)){
      const base=db.bases?.[remote.id]
      if(!base)throw Error('本机有同名编号的原始项目，请由本机发起共享')
      const choice=Exchange.same(remote,r.choice?.remote)&&Exchange.same(local,r.choice?.local)?r.choice?.side:''
      const merged=Exchange.merge(base,local,remote,choice)
      if(merged.conflicts.length&&!choice){
        if(first)r.joining=true
        r.id=remote.id
        r.choice=null
        conflictForm(r,merged.conflicts,remote)
        return
      }
      result=merged.result
      if(!Exchange.same(result,remote)){
        const ack=await send(r,{expected:remote,next:result})
        if(room!==r)return
        if(ack.wait){
          r.id=remote.id
          statusRoom(r,'队友刚刚修改，将自动重试')
          if(first){go('project',r.id);changeSection('people')}
          return
        }
        if(!ack.data||!Exchange.same(ack.data,result))throw Error('本机修改待同步，稍后重试')
        if(sheet.open||undo||!Exchange.same(local,snapshot(remote.id))){
          r.id=remote.id
          return
        }
      }
    }
    const mine=local&&me(local)
    const assigned=mine&&result.tasks.filter(t=>!t.done&&t.owner===mine&&!local.tasks.some(x=>x.id===t.id&&x.owner===mine))
    if(first||!Exchange.same(local,result)||!Exchange.same(db.bases?.[remote.id],result))acceptSnapshot(result,true)
    if(assigned?.length)toast(assigned.length===1?'新分配给你 · '+assigned[0].title:'有 '+assigned.length+' 项新任务分配给你')
    r.denied=false;r.backoff=false
    r.choice=null;r.id=remote.id
    if(!r.connected&&r.cloud&&!r.team){r.owner=await vaultGet(ownerKey(r));await rememberRoom(r);r.connected=true}
    if(first||r.joining){r.joining=false;go('project',r.id);changeSection('people');toast('已加入，请选择本机身份')}
    if(r.team){
      applyCompletions()
      watchAssignments(r)
      r.delay=previousRev!==r.rev?6000:Math.min(60000,(r.delay||6000)*2)
      r.due=Date.now()+pollDelay(r.delay)
    }
    statusRoom(r,'已同步 '+clockText())
  }catch(err){
    if(room!==r)return
    if(r.team&&err.status===403){native?.watchTeam?.('');r.watched=null;r.denied=true;r.role='';r.users=[]}
    if(!r.id){stopSharing();toast(err.message)}
    else{
      if(r.team||err.retryAfterMs){
        r.backoff=true
        r.delay=Math.min(300000,Math.max([429,503].includes(err.status)?60000:12000,(r.delay||6000)*2))
        r.due=Date.now()+Math.max(err.retryAfterMs||0,pollDelay(r.delay))
      }
      statusRoom(r,r.denied?'访问已撤销 · 保留本机副本':err.message+' · 本机待同步')
    }
  }finally{r.working=false}
}
setInterval(()=>{if(room&&!room.denied&&Date.now()>=(room.due||0))pollRoom(room)},1000)
window.addEventListener('online',()=>pollRoom(room))
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&room?.team&&!room.denied)pollRoom(room)})

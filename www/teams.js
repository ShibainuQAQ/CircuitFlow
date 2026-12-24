'use strict'
const names={owner:'队长',admin:'管理员',member:'成员'}
const teamKey=id=>'cf-team-'+id
function actions(list){
  return '<div class="actionList">'+list.filter(Boolean).map(([name,title,id=''])=>tool(name,title,id)).join('')+'</div>'
}
async function busy(fn){
  const form=sheet.querySelector('form')
  if(!form||form.dataset.busy)return
  form.dataset.busy='1'
  error('')
  const controls=[...form.querySelectorAll('button,input,select')].filter(x=>!x.disabled)
  controls.forEach(x=>x.disabled=true)
  try{await fn()}catch(e){
    if(form.isConnected&&sheet.open){
      if(e.status===401&&form.querySelector('details'))form.querySelector('details').open=true
      error(e.message)
    }
    else toast(e.message)
  }finally{
    delete form.dataset.busy
    controls.forEach(x=>x.disabled=false)
  }
}
function infoSheet(title,body){
  openSheet(title,body,()=>sheet.close(),null,'完成')
}
const boxLimits=new Map()
async function api(r,action='',method='GET',data,headers={}){
  const limit=r.maxBox||boxLimits.get(r.origin)||2950000
  if(data?.box?.length>limit)throw Error('项目数据过大，请先备份或精简记录')
  const ctrl=new AbortController()
  const timer=setTimeout(()=>ctrl.abort(),12000)
  try{
    const path=action==='status'?'/v2/status':'/v2/teams'+(r.remoteId?'/'+r.remoteId:'')+(action?'/'+action:'')
    const h={...headers}
    if(r.access)h.Authorization='Bearer '+r.access
    if(data)h['Content-Type']='application/json'
    const res=await fetch(serverOrigin(r.origin)+path,{method,headers:h,body:data?JSON.stringify(data):undefined,
      credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal})
    if(res.status===409&&method==='PUT')return {wait:true}
    const msg={400:'请检查昵称和项目内容',401:'该服务需要有效的创建口令',403:'邀请已失效或当前设备无权限',404:'未找到新版服务，请检查地址或更新',409:'远端已有更新，请同步后再试',413:'数据太大，请先备份',429:'操作次数或待用邀请过多，请稍后再试',503:'服务暂不可用或额度已用完',507:'团队容量已满，请联系队长或换用自建服务'}
    if(!res.ok){
      const error=Object.assign(Error(msg[res.status]||'服务暂时不可用'),{status:res.status})
      const seconds=res.headers.get('Retry-After')
      if(/^\d+$/.test(seconds))error.retryAfterMs=Math.min(300000,Math.max(5000,Number(seconds)*1000))
      throw error
    }
    const result=await res.json()
    if(action==='status'&&Number.isSafeInteger(result.maxBox)&&result.maxBox>0)boxLimits.set(r.origin,result.maxBox)
    return result
  }catch(e){
    if(e instanceof TypeError||e.name==='AbortError'||e instanceof SyntaxError)throw Error(navigator.onLine?'连接失败，请检查网络或换用自建服务':'当前离线')
    throw e
  }finally{clearTimeout(timer)}
}
function setRoster(r,res){
  if(!Object.hasOwnProperty.call(names,res.role)||!Array.isArray(res.users)||!res.users.every(u=>/^[\w-]{32}$/.test(u.id)&&Object.hasOwnProperty.call(names,u.role)))throw Error('服务响应不正确')
  r.role=res.role;r.self=res.self;r.users=res.users;r.backupAt=res.backupAt
}
async function teamExchange(r,req){
  const res=req.next?
    await api(r,'','PUT',{box:await seal(req.next,r.secret)},{'If-Match':'"'+r.rev+'"'}):
    await api(r,'','GET',undefined,r.cache?{'If-None-Match':'"'+r.rev+'"'}:{})
  if(res.wait)return res
  setRoster(r,res)
  if(req.next)r.cache=req.next
  else if(res.box)r.cache=await unseal(res.box,r.secret)
  else if(!r.cache||r.rev!==res.rev)throw Error('缺少远端版本')
  r.rev=res.rev
  return {data:r.cache}
}
async function rememberTeam(r){
  const {id,origin,remoteId,secret,access,mode}=r
  await vaultPut(teamKey(id),JSON.stringify({id,origin,remoteId,secret,access,mode}))
  localStorage.setItem('cf-active',id)
}
async function reconnect(id){
  if(room)return
  const saved=JSON.parse(await vaultGet(teamKey(id)))
  if(room||!saved||!getProject(id)||saved.id!==id)return
  room={...saved,team:true,cloud:true,connected:true,message:'正在连接'}
  localStorage.setItem('cf-active',id)
  renderContent();pollRoom(room)
}
async function activateTeam(r,data,res,nick,creating){
  const p=Exchange.clean(data)
  const existing=!creating&&getProject(p.id)
  if(existing&&!db.bases?.[p.id])throw Error('请先备份同编号本地项目，再处理重复项目')
  r.id=p.id;r.team=true;r.cloud=true;r.connected=true;r.access=res.access;r.rev=res.rev
  setRoster(r,res)
  if(!existing)acceptSnapshot(p,true)
  await rememberTeam(r)
  room=r
  r.message='正在同步'
  sheet.close();go('project',p.id);changeSection('people')
  const local=current()
  let m=local.members.find(x=>x.title===nick)
  commit(()=>{
    if(!local.members)local.members=[]
    if(!m){m={id:uid(),title:nick,role:''};local.members.push(m)}
    if(!db.identity)db.identity={}
    db.identity[p.id]=m.id
  },null,true)
  await pollRoom(r)
  if(room===r&&!sheet.open)teamPanel(r)
}
function createTeam(mode){
  if(room)return toast('请先暂停当前协作')
  const server=mode==='quick'?quickOrigin():selfOrigin()
  const projects=db.projects.filter(p=>p.tracks)
  const choose=choice('target',options([['','新建项目'],...projects.map(p=>[p.id,p.title])],current()?.tracks?project:''))
  openSheet(mode==='quick'?'创建团队':'自建团队',
    field('共享项目',choose)+field('项目名称',input('newName','','例如 校园活动策划','maxlength="40"'))+
    field('我的昵称',input('nick','','队员看到的名字','required maxlength="24" autocomplete="off"'))+
    (server===PUBLIC_SERVICE?help('使用公共服务，队友无需注册。项目正文在本机加密，昵称和权限对服务可见。'):server?help('自定义服务 · '+esc(server)):'')+
    '<details '+(!server||mode==='self'?'open':'')+'><summary>高级设置</summary>'+
    field('服务地址',input('endpoint',server,'https://…','type="url" autocomplete="off"'))+
    field('创建口令',input('createToken','','服务要求时填写','type="password" autocomplete="off"'))+
    (mode==='quick'?actions([['useDefault','使用默认公共服务']]):'')+help('仅自建服务需要创建口令，口令不保存。')+'</details>'+
    (!server?help('尚未配置默认服务。请向队长获取地址，或在「自主部署」里安装。'):''),
    ()=>busy(async()=>{
      const nick=val('nick'),target=val('target'),title=val('newName')
      if(!nick||(!target&&!title))throw Error('请填写名称和昵称')
      if(!target&&db.projects.some(p=>p.title===title))throw Error('已有同名项目，请直接选择')
      if(target&&localStorage.getItem(teamKey(target)))throw Error('此项目已关联团队，请从协作方式中恢复连接')
      const origin=serverOrigin(val('endpoint'))
      let data
      if(target)data=snapshot(target)
      else{
        const p={id:uid(),title,color:colors[0],deadline:''},tasks=[]
        p.kind='project';p.tracks=[]
        data=Exchange.clean({...p,tasks})
      }
      const secret=encodeBytes(crypto.getRandomValues(new Uint8Array(32)))
      if(origin===PUBLIC_SERVICE&&val('createToken'))throw Error('公共服务不需要创建口令，请清空口令')
      const res=await api({origin,access:val('createToken')},'','POST',{name:nick,box:await seal(data,secret)})
      localStorage.setItem('cf-'+mode,origin)
      await activateTeam({origin,mode,secret,remoteId:res.id},data,res,nick,true)
    }),null,'创建')
  const show=()=>{$('#newName').parentElement.hidden=!!val('target')}
  $('#target').onchange=show;show()
}
async function fetchExisting(saved){
  try{return await api(saved)}catch(e){if(e.status!==403)throw e}
}
async function joinTeam(code,nick){
  const m=/^CF2\|([^|]+)\|([\w-]{32})\|([\w-]{32})\|([a-zA-Z0-9+/]{43}=)$/.exec(code)
  if(!m||!nick)throw Error('请填写完整邀请码和昵称')
  const r={origin:serverOrigin(m[1]),remoteId:m[2],access:m[3],secret:m[4],mode:'quick'}
  for(const p of db.projects){
    const saved=JSON.parse(await vaultGet(teamKey(p.id)))
    if(saved?.remoteId===r.remoteId&&saved.origin===r.origin){
      const previous=await fetchExisting(saved)
      if(previous)throw Error('已加入此团队，请在协作与备份中点「继续同步」')
    }
  }
  const res=await api(r,'join','POST',{name:nick})
  const data=await unseal(res.box,r.secret)
  await activateTeam(r,data,res,nick,false)
}
function teamPanel(r){
  const leader=r.role==='owner',admin=leader||r.role==='admin'
  const list=(r.users||[]).map(u=>{
    const self=u.id===r.self
    return `<div class="teamUser"><div><b>${esc(u.name)}${self?'（本机）':''}</b><small>${names[u.role]} · ${esc(u.id.slice(-5))}</small></div>`+
      (leader&&!self?tool('changeRole',u.role==='admin'?'取消管理员':'设为管理员',u.id):'')+
      (!self&&(leader||admin&&u.role==='member')?tool('kick','移除',u.id):'')+'</div>'
  }).join('')
  infoSheet('团队与权限',help(esc(getProject(r.id).title)+' · '+esc(r.message))+
    (admin?actions([['inviteUser','生成一次性邀请码'],['revokeInvites','撤销未使用的邀请']]):'')+
    '<div class="mode-heading">设备权限</div>'+list+help('权限绑定本机，任务分工与设备权限分开管理。移除设备后它仍保留已下载的副本。')+
    '<div class="mode-heading">同步与备份</div><div id="feedback" role="status"></div>'+
    actions([r.denied&&['forgetTeam','移除本机失效连接'],['syncNow','立即同步'],admin&&['remoteBackup','备份服务端当前版本'],leader&&r.backupAt&&['remoteRestore','恢复 '+new Date(r.backupAt).toLocaleString()+' 的备份'],['pauseTeam','暂停同步，回到本地']])+actions([r.role&&!leader&&['leaveTeam','退出团队并保留本机副本'],leader&&['deleteTeam','结束团队并删除云端副本']]))
}
function manage(action,id){
  return busy(async()=>{
    const r=room
    if(!r?.team)return
    const target=r.users?.find(u=>u.id===id)
    const run=(name,data={})=>api(r,name,'POST',data)
    if(action==='leaveTeam'){
      if(!confirm('退出后此设备不再同步，重新加入需要新邀请码。未同步的修改将保留在本机。'))return
      await run('leave')
      localStorage.removeItem(teamKey(r.id));stopSharing();sheet.close();render();return
    }
    if(action==='forgetTeam'){
      if(!confirm('清除这台设备已失效的凭据？保留项目内容。继续前请向队长确认。'))return
      localStorage.removeItem(teamKey(r.id));stopSharing();sheet.close();render();return
    }
    if(action==='pauseTeam'){stopSharing();sheet.close();render();return}
    if(action==='syncNow'){
      sheet.close();await pollRoom(r)
      if(!sheet.open&&r===room)teamPanel(r)
      return
    }
    if(action==='inviteUser'){
      const res=await run('invite')
      const code=['CF2',r.origin,r.remoteId,res.invite,r.secret].join('|')
      infoSheet('邀请队员',inviteView(code))
      return
    }
    if(action==='deleteTeam'){
      if(confirm('结束所有人的协作并删除服务器上的项目和备份？各设备保留已下载的数据。')){
        await api(r,'','DELETE')
        localStorage.removeItem(teamKey(r.id));stopSharing();sheet.close();render()
      }
      return
    }
    let res
    if(action==='remoteRestore'){
      if(!confirm('将回退整个团队，当前服务器版本将成为新备份。请先让队友同步并暂停编辑。'))return
      res=await api(r,'restore','POST',{at:r.backupAt},{'If-Match':'"'+r.rev+'"'})
      r.cache=null
      sheet.close();await pollRoom(r);return
    }
    if(action==='remoteBackup'){
      if(!confirm('备份服务器已同步的数据，覆盖上一次备份？本机待同步的修改不包含在内。'))return
      res=await run('backup')
    }
    if(action==='revokeInvites'){
      if(!confirm('撤销权限范围内尚未使用的邀请码？'))return
      res=await run('cancel')
    }
    if(action==='kick'&&target&&confirm('移除 '+target.name+' 的设备？'))res=await run('remove',{id})
    if(action==='changeRole'&&target&&confirm('确认调整 '+target.name+' 的管理权限？'))res=await run('role',{id,role:target.role==='admin'?'member':'admin'})
    if(res){setRoster(r,res);teamPanel(r);$('#feedback').textContent=action==='revokeInvites'?'已撤销未使用的邀请':'已保存'}
  })
}
for(const act of ['leaveTeam','forgetTeam','pauseTeam','syncNow','inviteUser','revokeInvites','kick','changeRole','deleteTeam','remoteBackup','remoteRestore'])moreActions[act]=id=>manage(act,id)

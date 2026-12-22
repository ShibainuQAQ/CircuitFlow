
function modeChoices(active, ready = {}) {
  const r = ready && typeof ready === 'object' ? ready : {}
  const current = ['local', 'quick', 'self'].includes(active) ? active : 'local'
  const sameNetwork = r.sameNetwork === true
  const selfConfigured = r.selfConfigured === true

  const modes = [
    {
      id: 'local',
      title: '本地模式',
      description: sameNetwork
        ? '数据留在本机，可在同一 Wi-Fi 或热点协作'
        : '离线使用，安卓端可在同一网络协作',
      state: current === 'local' ? '当前' : ''
    },
    {
      id: 'quick',
      title: '快捷协作',
      description: '创建项目，邀请队友一起更新进度',
      state: current === 'quick' ? '当前' : '建队'
    },
    {
      id: 'self',
      title: '自主部署',
      description: selfConfigured
        ? '查看服务状态与管理选项'
        : '引导安装、测试连接和更新服务',
      state: current === 'self'
        ? (selfConfigured ? '当前' : '当前 · 未配置')
        : (selfConfigured ? '可管理' : '未配置')
    }
  ]

  const actions = [
    {
      id: 'join',
      title: '用邀请加入',
      description: '扫码、选取图片或粘贴邀请码',
      state: '加入'
    },
    {
      id: 'backup',
      title: '本机备份',
      description: '导出备份或从文件恢复',
      state: '管理'
    }
  ]

  const row = (item, toggle = false) => `
    <button
      type="button"
      class="mode-choice${toggle ? '' : ' mode-choice-action'}"
      data-act="mode"
      data-id="${item.id}"${toggle ? ` aria-pressed="${current === item.id}"` : ''}
    >
      <span class="mode-choice-copy">
        <span class="mode-choice-title">${item.title}</span>
        <span class="mode-choice-desc">${item.description}</span>
      </span>
      <span class="mode-choice-state">${item.state}</span>
    </button>`

  return `<div class="mode-choices">
    <div class="mode-heading">协作方式</div>
    <div class="mode-list" role="group" aria-label="协作方式">
      ${modes.map(item => row(item, true)).join('')}
    </div>

    <div class="mode-heading">邀请与数据</div>
    <div class="mode-list" role="group" aria-label="独立操作">
      ${actions.map(item => row(item)).join('')}
    </div>

    <p class="mode-note">切换模式会保留本机数据。</p>
  </div>`
}
const PUBLIC_SERVICE='https://187.53.91.246'
const quickOrigin=()=>{
  const saved=localStorage.getItem('cf-quick')
  return !saved||saved==='https://circuitflow-sync.shibainuqaq.workers.dev'?PUBLIC_SERVICE:saved
}
const selfOrigin=()=>localStorage.getItem('cf-self')||''
function modesForm(){
  const saved=db.projects.filter(p=>localStorage.getItem(teamKey(p.id)))
  const menu=room?[['activeRoom','管理当前协作']]:saved.map(p=>['resumeTeam','继续同步 · '+esc(p.title),p.id])
  if(native?.updateSettings)menu.push(['updates','软件更新与自动检查'])
  infoSheet('协作与备份',actions(menu)+modeChoices(room?.mode||(room?.cloud?'self':'local'),{
    sameNetwork:!!native?.startRoom,selfConfigured:!!selfOrigin()
  }))
}
function localForm(){
  if(room){
    if(!confirm('断开当前连接并保留本机数据？未同步修改将留在本机。旧版或同网协作需要邀请码重新加入。'))return
    stopSharing();renderContent()
  }
  const contests=db.projects.filter(p=>p.tracks)
  infoSheet('本地模式',help('无需登录。项目保存在这台设备上。')+
    actions([['exportLocal','备份与恢复'],['join','用邀请码加入项目']])+
    (native?.startRoom?help('同一 Wi-Fi 或热点下，选择要共享的项目。')+
      actions(contests.length?contests.map(p=>['lan','发起同网协作 · '+esc(p.title),p.id]):[['newProject','新建项目']]):help('请在安卓应用中发起同网协作。')))
}
function selfForm(){
  openSheet('自主部署',field('服务地址',input('endpoint',selfOrigin(),'https://…','type="url" autocomplete="off"'))+
    actions([['deployCloud','用自己的 Cloudflare 免费额度部署'],['setup','安装或更新云主机服务'],['selfCreate','在此服务创建团队']])+
    '<details><summary>高级设置</summary>'+field('检查容量',input('createToken','','可选，填写创建口令','type="password" autocomplete="off"'))+
    '<button type="button" class="manage" id="online">发起旧版共享</button></details>'+
    '<p class="formNote" id="result" role="status"></p>',()=>busy(async()=>{
      const origin=serverOrigin(val('endpoint')),access=val('createToken')
      if(origin===PUBLIC_SERVICE&&access)throw Error('公共服务无需口令，请清空高级设置中的口令')
      $('#useQuick').hidden=true;$('#result').textContent='正在检查…'
      let res
      try{res=await api({origin,access},'status')}finally{$('#createToken').value='';$('#result').textContent=''}
      if(res.service!=='CircuitFlow'||res.api!==2)throw Error('不是兼容的 CircuitFlow 服务')
      localStorage.setItem('cf-self',origin)
      $('#result').textContent='已连接 · '+res.version+' · '+(res.quick?'开放创建':'创建需口令')+
        (res.limit?' · 团队 '+res.teams+' / '+res.limit:access?' · 口令无效':'')+(res.quick?'\n可将此地址用于快捷协作。':'')
      if(res.quick)$('#useQuick').hidden=false
    }),null,'测试连接')
  $('#result').insertAdjacentHTML('afterend','<button type="button" class="manage" hidden id="useQuick">设为快捷协作服务</button>')
  $('#endpoint').oninput=()=>{$('#result').textContent='';$('#useQuick').hidden=true}
  $('#useQuick').onclick=()=>{localStorage.setItem('cf-quick',selfOrigin());modesForm()}
  $('#online').onclick=()=>{
    if(room||!current()?.tracks)return error('请先断开协作，在项目的团队页进入此处')
    startCloud()
  }
}
function setup(){
  openSheet('安装或更新',help('准备一台专用 Ubuntu 24.04 云主机，将域名指向主机，并允许网页访问（80 和 443）。主机和域名可能收费。')+
    field('服务域名',input('domain',selfOrigin().replace('https://',''),'sync.example.org','required maxlength="253"'))+
    field('首次安装',choice('policy',options([['0','仅持有口令的队长可创建'],['1','开放创建，最多 50 个团队']],'0')))+
    help('开放后，知道地址的人都能占用容量。更新仅适用于向导安装的服务，保留原配置并先备份。'),()=>{
      const d=val('domain').toLowerCase()
      if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d))return error('请填写域名，不含协议、端口或路径')
      const cmd=installCommand(d,val('policy')==='1'?'1':'0')
      infoSheet('在主机上执行',help('在云厂商的服务器终端用管理员权限粘贴整段命令并执行。安装包随本应用提供，将检查环境、安装依赖并启动 1.2.0 服务。请勿转发控制台里的创建口令。')+
        '<textarea class="cmd" readonly id="invite">'+esc(cmd)+'</textarea>'+actions([['copyText','复制安装命令'],['checkHost','执行后，返回测试连接',d]]))
    },null,'生成命令')
}
Object.assign(moreActions,{
  modes:modesForm,
  updates:()=>{sheet.close();native.updateSettings()},
  deployCloud:()=>{
    const url='https://deploy.workers.cloudflare.com/?url=https://github.com/ShibainuQAQ/CircuitFlow/tree/main/cloudflare'
    if(native?.openLink)native.openLink(url)
    else window.open(url,'_blank','noopener,noreferrer')
  },
  useDefault:()=>{$('#endpoint').value=PUBLIC_SERVICE;$('#createToken').value=''},
  activeRoom:()=>room.team?teamPanel(room):sharingForm(room),
  resumeTeam:id=>busy(async()=>{sheet.close();await reconnect(id);go('project',id);changeSection('people')}),
  newProject:()=>{sheet.close();projectForm('',false)},
  lan:id=>{sheet.close();go('project',id);changeSection('people');lanForm()},
  mode:id=>{
    if(id==='local')return localForm()
    if(id==='self')return selfForm()
    if(id==='backup')return backupForm()
    if(room)return error('请先在「管理当前协作」中暂停或断开连接')
    if(id==='quick')createTeam('quick')
    if(id==='join')joinForm()
  },
  selfCreate:()=>{
    if(room)return error('请先暂停当前协作')
    const origin=val('endpoint')
    createTeam('self')
    $('#endpoint').value=origin
  },
  setup,checkHost:d=>{selfForm();$('#endpoint').value='https://'+d;sheet.querySelector('.primary').click()},
  copyText:async()=>{
    const t=$('#invite')
    try{
      if(native?.copyInvite)native.copyInvite(t.value)
      else await navigator.clipboard.writeText(t.value)
      sheet.querySelector('[data-act=copyText]').textContent='已复制'
    }catch{t.select();error('请手动复制')}
  }
})

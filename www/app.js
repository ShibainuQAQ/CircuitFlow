'use strict'
const {day,shift,week,weekday,label,timeOf,alarms,lines,matches,compare}=Core
const $=s=>document.querySelector(s)
const sheet=$('#sheet'), native=window.Yiye
const colors=['#377a62','#b77042','#5277a1','#9671a0','#bd5559','#85823a']
const paths={
  gear:'M10 2h4l.6 2.7 2 .9 2.5-1.3 2 3.5-2.1 1.8.2 2.4 2.5 1.5-1.4 3.8-2.8-.4-1.6 1.6-.1 2.9-4 .7-1-2.7-2.2-.6-2.3 1.6-2.7-3 1.8-2.3-.6-2.2-2.6-1 .7-4 2.9-.1 1.5-1.7-.5-2.8L10 2z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  scan:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M3 12h18M8 8h2m4 8h2',
  flag:'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  users:'M15 20v-2a5 5 0 00-5-5H7a5 5 0 00-5 5v2M12 7a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0M16 4a3.5 3.5 0 010 7m1 3a5 5 0 015 5v1',
  plus:'M12 5v14M5 12h14',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  calendar:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M7.5 3v4m9-4v4M3 10h18M8 15h2',
  list:'M3 6l1.7 1.7L8 4M11 6h10M3 13l1.7 1.7L8 11m3 2h10M3 20l1.7 1.7L8 18m3 2h10',
  folder:'M2.5 7q0-3 3-3H10l2.5 3h6q3 0 3 3v7q0 3-3 3h-13q-3 0-3-3ZM3 10h18',
  check:'M5 12l4.5 4.5L19 7',
  down:'M6.5 9l5.5 5.5L17.5 9',right:'M9 6l6 6-6 6',back:'M20 12H4m7-7-7 7 7 7',
  bell:'M5.5 10a6.5 6.5 0 0 1 13 0c0 3 1 4.5 2 6q.5 1-1 1h-15q-1.5 0-1-1c1-1.5 2-3 2-6M10 20q2 2 4 0M12 2v1',
  edit:'M4 15L16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5',
  close:'M6 6l12 12M6 18L18 6',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
}
function icon(name,size=22){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
}
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2)
const key='yiye-v1'
let db=JSON.parse(localStorage.getItem(key)||'null')||{projects:[],tasks:[]}
// Older versions only stored tracks on competitions.
for(const p of db.projects){
  p.kind??=p.tracks?'contest':'project'
  p.tracks??=[]
}
let today=day(),date=today,view='day',project='',query='',showDone=true
let toastTimer,undo
const getProject=id=>db.projects.find(p=>p.id===id)
const getTask=id=>db.tasks.find(t=>t.id===id)
const action=(name,text,glyph,id='')=>`<button class="icon" data-act="${name}" data-id="${id}" aria-label="${text}">${icon(glyph)}</button>`
const dot=p=>`<i style="background:${p?.color||'#979f99'}"></i>`
function toast(msg,fn){
  clearTimeout(toastTimer)
  undo=fn
  $('#toast').innerHTML=esc(msg)+(fn?'<button data-act="undo">撤销</button>':'')
  $('#toast').classList.add('visible')
  toastTimer=setTimeout(clearToast,4500)
}
function clearToast(){
  $('#toast').classList.remove('visible')
  undo=null
}
function sync(request=false){
  if(!native)return
  const list=native.reminderReport?alarmInput():alarms(alertTasks())
  if(!native.schedule(JSON.stringify(list),request && list.length>0))throw new Error('schedule')
}
function save(previous,request=false){
  try{localStorage.setItem(key,JSON.stringify(db))}
  catch{db=previous;toast('存储空间不足，未保存');return false}
  clearToast()
  if(room?.team&&previous&&previous.identity?.[room.id]!==db.identity?.[room.id]){native?.watchTeam?.('');room.watched=null;watchAssignments(room)}
  try{sync(request)}catch{toast('提醒未能设置，请重新打开应用')}
  return true
}
function commit(change,message,request=false){
  const prev=JSON.parse(JSON.stringify(db))
  change()
  recordChanges(prev)
  if(room?.id&&!room.host&&getProject(room.id)){
    const inTeam=t=>t.project===room.id
    if(!Exchange.same(getProject(room.id),prev.projects.find(p=>p.id===room.id))||
       !Exchange.same(db.tasks.filter(inTeam),prev.tasks.filter(inTeam))){
      room.message='本机已保存，待同步'
      if(!room.backoff)room.due=Date.now()+1200
      room.delay=6000
    }
  }
  if(!save(prev,request))return false
  render()
  if(message)toast(message,()=>{
    const before=db
    db=prev
    save(before)
    render()
  })
  return true
}
function go(tab,id=''){
  section='plan';memberFilter='';billFilter='';manualOnly=false
  view=tab;project=id;selectedTrack='';query='';date=today;showDone=true
  render()
  window.scrollTo(0,0)
  if(view==='search')$('#query').focus()
}
function render(){
  const active=view==='project'?'projects':view
  $('#tabs').innerHTML=[['day','日程','calendar'],['all','清单','list'],['projects','项目','folder']].map(([id,title,glyph])=>
    `<button data-act="tab" data-id="${id}" ${active===id?'aria-current="page"':''}>${icon(glyph,23)}${title}</button>`).join('')
  const addText=view==='projects'?'新建项目':plusNames[section]
  $('.add').innerHTML=icon('plus',29)+'<span>'+addText+'</span>'
  $('.add').setAttribute('aria-label',addText)
  const isDay=view==='day'
  let title=isDay?label(date):view==='project'?getProject(project)?.title:view==='projects'?'我的项目':'全部清单'
  const month=Number(date.slice(5,7))+'月'+Number(date.slice(8))+'日'
  const sub=isDay?(title===month?'':month+' · ')+'星期'+'一二三四五六日'[weekday(date)]:''
  const head=$('header')
  if(view==='search'){
    head.innerHTML=`<div class="bar">${action('back','返回','back')}<input id="query" type="search" placeholder="搜索任务" value="${esc(query)}" aria-label="搜索任务"></div>`
    $('#query').oninput=e=>{query=e.target.value;renderContent()}
  }else{
    head.innerHTML=`<div class="bar">
    ${view==='project'?action('back','返回项目','back'):''}
    <h1>${esc(title)}</h1><span class="date">${sub}</span><div class="tools">
    ${isDay?action('reminders','提醒设置','bell'):''}
    ${view==='project'?action('editProject','编辑项目','edit',project):action('search','搜索','search')}
    ${['day','all','projects'].includes(view)?action('preferences','设置','gear'):''}
    ${isDay?`<label class="icon">${icon('calendar')}<input id="jump" type="date" aria-label="选择日期" value="${date}"></label>`:''}
    </div></div>`
    if(isDay){
      $('#jump').onchange=e=>{if(e.target.value)selectDay(e.target.value)}
      const days=week(date)
      const strip=document.createElement('div')
      strip.className='week'
      strip.innerHTML=days.map((d,i)=>`<button data-act="day" data-id="${d}" aria-label="${d}" aria-pressed="${d===date}" class="${d===today?'today':''}"><span>${'一二三四五六日'[i]}</span><b>${Number(d.slice(8))}</b>${db.tasks.some(t=>t.date===d&&!t.done)?'<i></i>':''}</button>`).join('')
      let x
      strip.ontouchstart=e=>{x=e.touches[0].clientX}
      strip.ontouchend=e=>{const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>65)selectDay(shift(date,dx>0?-7:7))}
      head.append(strip)
    }
  }
  renderContent()
}
function selectDay(d){date=d;render();window.scrollTo(0,0)}
function group(name,n,extra=''){
  return `<div class="group">${name}<span>${n}</span>${extra}</div>`
}
function row(t){
  const p=getProject(t.project)
  const showDate=t.date && (view!=='day'||t.date!==date)
  const late=!t.done && t.date && (t.date<today || (t.time && !t.previousDay && timeOf(t)<Date.now()))
  const meta=[]
  if(view!=='project' && p){
    const group=p.tracks?.find(g=>g.id===t.track)
    meta.push('<span class="taskSource">'+dot(p)+esc(p.title)+(group?' · '+esc(group.title):'')+'</span>')
  }
  if(p&&person(p,t.owner))meta.push('<span>'+esc(person(p,t.owner))+'</span>')
  if(!t.done&&!t.blocker&&t.phase)meta.push('<span class="metaActive">'+esc(t.phase)+'</span>')
  if(!t.done&&t.blocker)meta.push('<span class="reason">受阻 · '+esc(t.blocker)+'</span>')
  if(showDate)meta.push(`<span class="${late?'late':''}">${label(t.date)}</span>`)
  return `<div class="row ${t.done?'done':''}">
    <button class="tick" aria-label="${t.done?'恢复':'完成'} ${esc(t.title)}" data-act="tick" data-id="${t.id}"><span>${t.done?icon('check',16):''}</span></button>
    <button class="task" data-act="task" data-id="${t.id}"><span class="name">${esc(t.title)}</span>${meta.length?'<small>'+meta.join('')+'</small>':''}${!t.done&&t.next?'<small>下一步 · '+esc(t.next)+'</small>':''}</button>
    ${t.time?`<button class="time ${late?'late':''}" data-act="task" data-id="${t.id}">${icon('bell',15)}${t.previousDay?'前一天 ':''}${t.time}</button>`:''}
  </div>`
}
function empty(text,hint,act='add'){
  return `<div class="empty"><svg width="120" height="102" viewBox="0 0 120 102" fill="none" aria-hidden="true">
   <ellipse cx="59" cy="89" rx="43" ry="4" fill="#e6ece6"/>
   <g stroke="#416758" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
   <path d="M34 16L87 22L79 86L26 80Z" fill="#c1daca"/>
   <path d="M26 23L79 15L88 77L35 85Z" fill="#fffef5"/>
   <path d="M38 19L37 13M50 17L49 11M62 15L61 9"/>
   <path d="M39 38l3 2 4-6m-5 16 3 2 4-6m-5 16 3 2 4-6" stroke="#337d5a"/>
   <path d="M53 36l15-2M55 48l17-3M57 60l9-1" stroke="#91ac9e"/>
   <path d="M73 65L93 28q2-4 6 0l2 2-21 39-10 7z" fill="#f1c781"/><path d="M73 65l7 4m10-36 8 4M70 76l4-3"/>
   </g></svg><h2>${text}</h2>${hint?`<button data-act="${act}">${icon('plus',18)}${hint}</button>`:''}</div>`
}
function renderContent(){
  const content=$('#content')
  let html=''
  if(view==='projects'){
    html=joinButton()+group('项目',db.projects.length)
    for(const p of db.projects){
      const tasks=db.tasks.filter(t=>t.project===p.id)
      const stats=progress(tasks)
      const detail=[p.kind==='contest'?'竞赛项目':'普通项目',countdown(p)].filter(Boolean).join(' · ')
      html+=`<button class="project" data-act="project" data-id="${p.id}">
        <svg class="projectRing" aria-hidden="true" viewBox="0 0 36 36" style="color:${p.color}">
          <circle cx="18" cy="18" r="15" stroke="var(--line)"/>
          <circle cx="18" cy="18" r="15" pathLength="100" stroke="currentColor" stroke-dasharray="${stats.pct} 100" transform="rotate(-90 18 18)"/>
          ${tasks.length&&stats.done===tasks.length?'<path d="M11 18l5 5 9-10" stroke="currentColor"/>':''}
        </svg>
        <strong>${esc(p.title)}<small>${detail}</small></strong>
        <span class="projectCount">${tasks.length?stats.done+' / '+tasks.length:'暂无任务'}<small class="${stats.blocked?'reason':''}">${stats.blocked?stats.blocked+' 项受阻':tasks.length?(stats.done===tasks.length?'全部完成':'剩余 '+(tasks.length-stats.done)+' 项'):''}</small></span>
        ${icon('right',15)}</button>`
    }
    if(!db.projects.length)html+=empty('还没有项目','')
  }else if(view==='project'&&getProject(project)?.tracks){
    html=workspace(getProject(project),db.tasks.filter(t=>t.project===project).sort(compare))
  }else{
    const tasks=db.tasks.filter(t=>matches(t,view,date,project,query,today)).sort(compare)
    const done=tasks.filter(t=>t.done),pending=tasks.filter(t=>!t.done)
    let extra=''
    if(view==='day'&&date!==today)extra='<button data-act="today">回到今天</button>'
    if(view==='project')extra='<button data-act="add">'+icon('plus',16)+'添加任务</button>'
    if(view==='day'&&today===date&&pending.some(t=>t.date<today))extra='<small>含逾期 '+pending.filter(t=>t.date<today).length+' 项</small>'
    html+=group('待完成',pending.length,extra)
    html+=pending.map(row).join('')
    if(!tasks.length)html+=view==='search'?empty('没有找到任务',''):empty(view==='day'?(date===today?'今天还没有安排':'这天还没有安排'):'清单是空的','添加任务')
    if(done.length)html+=`<button data-act="done" class="completed" aria-expanded="${showDone}">${icon(showDone?'down':'right',17)}已完成<span>${done.length}</span></button>`+(showDone?done.map(row).join(''):'')
  }
  content.innerHTML='<div id="notice"></div>'+html
  renderReminderNotice()
}
function renderReminderNotice(){
  const n=$('#notice')
  if(!n)return
  n.innerHTML=''
  const report=alarmReport()
  const missed=missedReminders(report)
  if(missed.length)n.innerHTML=`<button data-act="missed">查看 ${missed.length} 项延迟提醒 ›</button>`
  if(!(report?report.pending.length:alarms(alertTasks()).length))return
  const state=native?native.status():'web'
  const msgs={web:'浏览器预览仅在页面打开时提醒',disabled:'通知未开启，无法收到任务提醒',inexact:'如需准时提醒，请允许设置闹钟'}
  if(msgs[state])n.innerHTML+=`<button data-act="settings">${msgs[state]}${native?'　去设置':''}</button>`
}
function openSheet(title,body,submit,trash,saveLabel='保存'){
  clearToast()
  sheet.innerHTML=`<form><div class="bar">${action('cancel','关闭','close')}<h2>${title}</h2>
   <button class="primary" type="submit">${saveLabel}</button></div>
   ${body}<div id="error" role="alert"></div>
   ${trash?'<button class="danger" data-act="delete">'+icon('trash',17)+'删除'+trash+'</button>':''}</form>`
  sheet.querySelectorAll('[data-act]').forEach(b=>b.type='button')
  sheet.querySelector('form').onsubmit=e=>{e.preventDefault();submit(false)}
  sheet.showModal()
  sheet.scrollTop=0
  $('#title')?.focus()
}
function error(msg){$('#error').textContent=msg}
let deleting=null
function projectForm(id,contest=false){
  const p=getProject(id)
  contest=p?.kind==='contest'||contest
  let color=p?.color||colors[db.projects.length%colors.length]
  const body=`${p?'':'<div class="types"><button type="button" id="normalType" aria-pressed="'+!contest+'">普通项目</button><button type="button" id="contestType" aria-pressed="'+contest+'">竞赛项目</button></div>'}
   <input id="title" maxlength="40" required placeholder="${contest?'竞赛名称或题目':'项目名称'}"  aria-label="项目名称" value="${esc(p?.title||'')}">
   ${contestFields(p)}
   ${p?'':'<button class="alarmStatus" data-act="projectModes">协作与备份<span>创建团队或恢复备份 ›</span></button>'}
   <div class="palette">${colors.map((c,i)=>`<button type="button" data-color="${c}" aria-label="${['绿色','橙色','蓝色','紫色','红色','橄榄色'][i]}" aria-pressed="${c===color}" style="color:${c}"><b>${icon('check',18)}</b></button>`).join('')}</div>
   ${p?'<p>删除项目后，任务仍保留在全部清单中。</p>':''}`
  openSheet(p?'编辑项目':'新建项目',body,()=>{
    const title=$('#title').value.trim()
    if(!title)return error('请输入项目名称')
    if(db.projects.some(item=>item.id!==id && item.title===title))return error('项目名已存在')
    const item={id:id||uid(),title,color}
    item.deadline=$('#deadline').value
    if(commit(()=>{
      if(p)Object.assign(p,item)
      else{
        item.kind=contest?'contest':'project'
        item.tracks=[]
        db.projects.push(item)
      }
    })){
      sheet.close()
      go('project',item.id)
    }
  },p?'项目':'')
  if(!p){
    for(const b of sheet.querySelectorAll('.types button'))b.onclick=()=>{
      contest=b.id==='contestType'
      $('#normalType').setAttribute('aria-pressed',!contest)
      $('#contestType').setAttribute('aria-pressed',contest)
      $('#title').placeholder=contest?'竞赛名称或题目':'项目名称'
    }
  }
  sheet.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{
    sheet.querySelector('.palette [aria-pressed=true]').setAttribute('aria-pressed','false')
    color=b.dataset.color;b.setAttribute('aria-pressed','true')
  })
  deleting=()=>{
    if(id&&localStorage.getItem(teamKey(id)))return error('此项目保留团队连接。请在团队与权限中退出、结束团队或清理失效连接。')
    if(p?.tracks&&!confirm('删除本机项目和物料、队员、记录、链接？任务会保留在清单中。'))return
    if(room?.id===id)stopSharing()
    sheet.close()
    go('projects')
    commit(()=>{
      if(db.bases)delete db.bases[id]
      if(db.identity)delete db.identity[id]
      db.projects=db.projects.filter(item=>item.id!==id)
      db.tasks.forEach(t=>{if(t.project===id){t.project='';t.track='';t.blocker='';t.phase='';t.owner='';t.next=''}})
    },'项目已删除，任务已保留')
  }
}
function taskForm(id){
  const t=getTask(id)
  const d=t?.date??(view==='day'?date:today)
  const preset=t?'':defaultTime(d)
  const body=`${t?`<input id="title" required aria-label="任务名称" value="${esc(t.title)}">`:
  '<textarea id="title" required rows="2" aria-label="任务名称" placeholder="要做什么？可粘贴多行清单" enterkeyhint="next"></textarea>'}
  <div class="field">${icon('calendar',19)}日期<input type="date" id="date" aria-label="日期" value="${d}"></div>
  <div class="field">${icon('bell',19)}提醒<label id="clock"><span></span><input type="time" id="time" aria-label="提醒时间" value="${t?.time||preset}"></label>${action('clearTime','取消提醒','close')}</div>
  <div class="alarmOptions">
    <button type="button" data-when="">不提醒</button><button type="button" data-when="09:00">当天 9:00</button><button type="button" data-when="20:00">前一天 20:00</button>
  </div>
  <div class="field">${icon('folder',19)}项目<select id="project" aria-label="所属项目">
    <option value="">无项目</option>${db.projects.map(p=>`<option value="${p.id}" ${p.id===(t?.project??project)?'selected':''}>${esc(p.title)}</option>`).join('')}
    <option value="new">＋ 新建项目</option></select></div>
  <div id="trackFields" hidden>
    <div class="field">${icon('list',19)}分组<select id="track" aria-label="项目分组"></select></div>
    ${field('负责人',choice('owner',''))}
    ${field('进度',choice('phase',options([['','待办'],['进行中','进行中'],['待验收','待验收']],t?.phase)))}
    ${field('下一步',input('next',t?.next,'可选，如 复测电源纹波','maxlength="160"'))}
    <label class="field">受阻原因<input type="text" id="blocker" maxlength="100" placeholder="可选，如等待打样" value="${esc(t?.blocker||'')}"></label>
  </div>
  <input id="newProject"  placeholder="项目名称" aria-label="新项目名称" maxlength="40" hidden>
  ${t?`<button type="button" id="finish">${icon('check',18)}${t.done?'恢复为待办':'标记为已完成'}</button>`:'<div class="again"><p id="hint">每行一项</p><button type="button" id="again">保存并再记一条</button></div>'}`
  function submit(again,toggle=false){
    const titles=t?[$('#title').value.trim()]:lines($('#title').value)
    if(!titles[0])return error('请输入任务名称')
    const values={date:$('#date').value,time:$('#time').value,project:$('#project').value}
    if(values.time&&$('#time').dataset.previous==='1')values.previousDay=true
    else if(t?.previousDay)values.previousDay=false
    if(!values.date&&values.time)return error('请先选择提醒日期')
    if(!values.date&&view==='day')return error('请选择日期')
    const hasTracks=!!getProject(values.project)?.tracks
    values.owner=hasTracks?val('owner'):''
    values.phase=hasTracks?val('phase'):''
    values.next=hasTracks?val('next'):''
    values.track=hasTracks?$('#track').value:''
    values.blocker=hasTracks?$('#blocker').value.trim():''
    const at=timeOf(values)
    if(values.time&&(!at||at<=Date.now())&&(!t||at!==timeOf(t)))return error('请选择未来的提醒时间')
    let newP
    if(values.project==='new'){
      const title=$('#newProject').value.trim()
      if(!title)return error('请输入项目名称')
      newP=db.projects.find(p=>p.title===title)||{id:uid(),title,kind:'project',tracks:[],color:colors[db.projects.length%colors.length]}
      values.project=newP.id
    }
    if(hasTracks&&view==='project'&&values.project===project)selectedTrack=values.track||'other'
    if(t&&t.project&&t.project!==values.project&&(db.bases?.[t.project]||room?.id===t.project))return error('协作任务不能直接移出项目，请复制标题另建任务')
    if(!commit(()=>{
      if(newP&&!getProject(newP.id))db.projects.push(newP)
      if(t)Object.assign(t,values,{title:titles[0],done:toggle?!t.done:t.done})
      else titles.forEach(title=>db.tasks.push({...values,title,id:uid(),done:false}))
    },toggle?(t.done?'已恢复任务':'已完成'):null,!!at&&(toggle?t.done:!t?.done)))return
    if(again){
      if(newP){
        const option=new Option(newP.title,newP.id)
        $('#project').add(option,1);$('#project').value=newP.id;$('#newProject').hidden=true;setTracks()
      }
      manual=false
      $('#title').value='';$('#time').value=defaultTime($('#date').value);$('#time').dataset.previous=localStorage.getItem('alarmDefault')==='previous'?'1':'0';$('#blocker').value='';$('#next').value='';updateClock()
      $('#hint').textContent='已添加 '+titles.length+' 项，可继续输入'
      error('');$('#title').focus()
    }else{
      sheet.close()
      if(view==='day'&&date!==values.date&&(!t||!matches(t,view,date,project,query,today)))selectDay(values.date)
      if(view==='project'&&project!==values.project)go(values.project?'project':'all',values.project)
      if(view==='search'&&!t)go('all')
      if(!t)toast('已添加 '+titles.length+' 项任务')
    }
  }
  openSheet(t?'编辑任务':'添加任务',body,submit,t?'任务':'',t?'保存':'添加')
  if(t){
    $('#finish').onclick=()=>submit(false,true)
    $('#title').blur()
  }
  if(!t)$('#again').onclick=()=>submit(true)
  if(!t)$('#title').onkeydown=e=>{
    if(!e.isComposing && e.key==='Enter' && !e.shiftKey){e.preventDefault();submit(true)}
  }
  setTracks(t)
  $('#project').onchange=e=>{
    setTracks(t)
    $('#newProject').hidden=e.target.value!=='new'
    if(!$('#newProject').hidden)$('#newProject').focus()
  }
  const clock=$('#time')
  clock.dataset.previous=t?.previousDay||preset&&localStorage.getItem('alarmDefault')==='previous'?'1':'0'
  let manual=!!t
  const selectTime=(v,prior)=>{clock.value=v;clock.dataset.previous=prior?'1':'0';updateClock()}
  clock.onchange=()=>{manual=true;selectTime(clock.value,false)}
  $('#date').onchange=()=>{
    if(!manual)selectTime(defaultTime($('#date').value),localStorage.getItem('alarmDefault')==='previous')
  }
  for(const button of sheet.querySelectorAll('[data-when]'))button.onclick=()=>{
    manual=true;selectTime(button.dataset.when,button.dataset.when==='20:00')
  }
  updateClock()
  deleting=()=>{
    sheet.close()
    commit(()=>{db.tasks=db.tasks.filter(item=>item!==t)},'已删除任务')
  }
}
function updateClock(){
  const value=$('#time').value
  const prior=$('#time').dataset.previous==='1'
  $('#clock span').textContent=value?(prior?'前一天 ':'')+value:'自定时间'
  for(const b of sheet.querySelectorAll('[data-when]'))b.setAttribute('aria-pressed',!value?!b.dataset.when:b.dataset.when===value&&prior===(value==='20:00'))
  $('[data-act=clearTime]').hidden=!value
}
const isBusy=()=>sheet.open&&sheet.querySelector('form')?.dataset.busy
sheet.addEventListener('cancel',e=>{if(isBusy())e.preventDefault()})
sheet.addEventListener('close',()=>{
  if(!sheet.open)sheet.querySelectorAll('input[type=password],#invite,#joinNick,#title').forEach(x=>x.value='')
})
function back(){
  if(isBusy())return true
  if(sheet.open)sheet.close()
  else if(view==='project'&&memberFilter&&section==='plan'){memberFilter='';changeSection('people')}
  else if(view==='project'&&section!=='plan')changeSection('plan')
  else if(view==='project')go('projects')
  else if(view!=='day'||date!==today)go('day')
  else return false
  return true
}
window.handleBack=back
window.statusChanged=resumeReminders
window.openReminder=id=>{
  if(sheet.open)sheet.close()
  if(id.startsWith('_due')&&getProject(id.slice(4)))go('project',id.slice(4))
  else if(id==='_team')go('projects')
  else if(getTask(id)){go('all');taskForm(id)}
  else if(id==='_test')reminderForm()
  else go('projects')
}
document.addEventListener('click',e=>{
  if(isBusy())return
  if(e.target===sheet && e.clientY<sheet.getBoundingClientRect().top){sheet.close();return}
  const el=e.target.closest('[data-act]')
  if(!el)return
  const {act,id}=el.dataset
  switch(act){
    case 'tab':go(id);break
    case 'today':selectDay(today);break
    case 'day':selectDay(id);break
    case 'search':go('search');break
    case 'back':back();break
    case 'project':go('project',id);break
    case 'projectModes':
      if(!$('#title').value.trim()&&!$('#deadline').value||confirm('离开后不会保存已填的项目，继续进入协作与备份？'))modesForm()
      break
    case 'contest':projectForm(null,true);break
    case 'track':selectedTrack=id;showDone=true;renderContent();break
    case 'newTrack':trackForm();break
    case 'renameTrack':trackForm(id);break
    case 'editProject':projectForm(id);break
    case 'add':view==='projects'?projectForm():workspaceAdd();break
    case 'task':taskForm(id);break
    case 'tick':{
      const task=getTask(id)
      commit(()=>{task.done=!task.done},task.done?'已恢复任务':'已完成',task.done&&!!task.time)
      break
    }
    case 'done':showDone=!showDone;renderContent();break
    case 'cancel':sheet.close();break
    case 'preferences':preferences();break
    case 'reminders':reminderForm();break
    case 'missed':missedForm();break
    case 'clearTime':sheet.querySelector('[data-when]').click();break
    case 'delete':deleting();break
    case 'undo':undo?.();break
    case 'settings':native?.settings();break
    default:if(Object.hasOwnProperty.call(moreActions,act))moreActions[act](id)
  }
})
let lastCheck=Date.now()
function refresh(){
  const now=Date.now()
  if(day()!==today){
    if(date===today)date=day()
    today=day();render()
  }
  if(native?.hasCompletions?.()&&!document.hidden)applyCompletions()
  if(!native){
    const due=alarms(alertTasks(),lastCheck).filter(a=>a.at<=now)
    if(due.length)toast('提醒 · '+due.map(a=>a.title).join('、'))
  }
  if(Math.floor(lastCheck/60000)!==Math.floor(now/60000))renderContent()
  lastCheck=now
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
setInterval(refresh,3000)
render()
applyCompletions()
try{sync();renderReminderNotice()}catch{toast('未能设置提醒，请重新打开应用')}

const welcomeKey='circuitflow-hide-welcome'
const appVersion='1.3.7'
function contactLinks(){
  return `    <a href="mailto:shibainuqaq@gmail.com">shibainuqaq@gmail.com</a>
    <p>本项目已在 GitHub 和 Gitee 开源。欢迎访问下面的仓库，给项目点个 Star！</p>
    <div class="repositories">
      <a href="https://github.com/ShibainuQAQ/CircuitFlow" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
      <a href="https://gitee.com/shibainu1145/circuit-flow" target="_blank" rel="noopener noreferrer">Gitee ↗</a>
    </div>
`
}
function bindContactLinks(){
  if(native)sheet.querySelectorAll('a').forEach(a=>a.onclick=e=>{
    e.preventDefault()
    if(a.protocol==='mailto:')native.feedback()
    else native.openLink(a.href)
  })
}
function preferences(){
  const entries=[['reminders','提醒设置'],['modes','协作与备份']]
  if(native?.updateSettings)entries.push(['updates','软件更新与自动检查'])
  infoSheet('设置',actions(entries)+`<section class="about">
    <label><input type="checkbox" id="showIntro" ${localStorage.getItem(welcomeKey)==='1'?'':'checked'}>启动时显示欢迎页</label>
    <p>一页清单 v${appVersion} · 联系作者</p>
    ${contactLinks()}
  </section>`)
  $('#showIntro').onchange=e=>{
    if(e.target.checked)localStorage.removeItem(welcomeKey)
    else localStorage.setItem(welcomeKey,'1')
  }
  bindContactLinks()
}
function showWelcome(){
  if(sheet.open)return
  const hidden=localStorage.getItem(welcomeKey)==='1'
  const version=appVersion
  const fresh=localStorage.getItem('cf-changes')!==version
  if(hidden&&!fresh)return
  const changes=fresh?`<div class="changes"><strong>v${version} · 本次更新</strong>
    <ul><li>新增设置，可管理提醒、协作和软件更新。</li>
    <li>设置中可重新开启欢迎页、联系作者和访问开源仓库。</li></ul></div>`:''
  if(hidden){
    sheet.innerHTML='<section class="welcome">'+changes+contactLinks()+action('preferences','设置','gear')+'<button id="enterApp">我知道了</button></section>'
    bindContactLinks()
    $('#enterApp').onclick=()=>sheet.close()
    sheet.showModal()
    localStorage.setItem('cf-changes',version)
    return
  }
  sheet.innerHTML=`<section class="welcome" aria-labelledby="welcomeHeading">
    <h2 id="welcomeHeading"><img width="32" height="32" src="mark.svg" alt="">感谢使用一页清单${action('preferences','设置','gear')}</h2>
    ${changes}
    <p>本项目为初期实验版本，感谢各位的使用！如有建议，欢迎给作者的 Gmail 邮箱留言：</p>
    ${contactLinks()}
    <label><input type="checkbox" id="hideWelcome">以后不再显示</label>
    <button id="enterApp" autofocus>我知道了</button>
  </section>`
  $('#hideWelcome').onchange=e=>{
    try{
      if(e.target.checked)localStorage.setItem(welcomeKey,'1')
      else localStorage.removeItem(welcomeKey)
    }catch{e.target.checked=false;e.target.parentElement.append('（设置未保存）')}
  }
  $('#enterApp').onclick=()=>sheet.close()
  bindContactLinks()
  sheet.showModal()
  if(fresh)localStorage.setItem('cf-changes',version)
}
window.showWelcome=showWelcome
showWelcome()

resumeCloud()

// One check per foreground session. A sheet or offline launch defers it.
let updateDue=true
function checkOnOpen(){
  if(!updateDue||sheet.open||document.hidden||!navigator.onLine)return
  updateDue=false
  native?.checkOnOpen?.()
}
sheet.addEventListener('close',checkOnOpen)
window.addEventListener('online',checkOnOpen)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)updateDue=true
  else checkOnOpen()
})
checkOnOpen()

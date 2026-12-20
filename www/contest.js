// Competition tasks use the same task IDs, dates and reminders as the daily list.
const template=[
  ['PCB 设计',['确认接口与引脚分配','检查原理图和封装','完成布局与布线','通过 DRC 并提交打样','焊接并检查板卡']],
  ['代码开发',['跑通工程与下载流程','验证外设驱动','实现核心功能','处理异常与边界条件','冻结参赛版本']],
  ['整机调试',['检查各路供电','逐个测试功能模块','完成软硬件联调','按赛题指标实测并记录','模拟现场演示']]
]
let selectedTrack=''
function prepareContest(item,tasks=db.tasks){
  item.tracks=template.map(([title,titles])=>{
    const id=uid()
    for(const text of titles)tasks.push({id:uid(),title:text,project:item.id,track:id,date:'',time:'',done:false})
    return {id,title}
  })
}
function contestFields(p,contest){
  return `<div class="competition" ${contest?'':'hidden'}>
    <label class="field">${icon('calendar',19)}比赛截止<input type="date" id="deadline" aria-label="比赛截止日期" value="${p?.deadline||''}"></label>
    ${!p?'<p>自动建立 PCB 设计、代码开发和整机调试三个分组，共 15 项。可按赛题增删，未排期的任务只放在清单中。</p>':''}
  </div>`
}
function countdown(p){
  if(!p.deadline)return ''
  const days=Math.round((Core.dateAt(p.deadline)-Core.dateAt(today))/86400000)
  return days===0?'今天截止':days<0?'已截止 '+(-days)+' 天':'距截止 '+days+' 天'
}
function progress(tasks){
  const done=tasks.filter(t=>t.done).length
  const blocked=tasks.filter(t=>!t.done&&t.blocker).length
  const pct=tasks.length?Math.round(100*done/tasks.length):0
  return {done,blocked,pct}
}
function contestPage(p,tasks){
  if(memberFilter&&person(p,memberFilter)){
    const list=tasks.filter(t=>t.owner===memberFilter)
    return bar(tool('clearMember','全部分组'),tool('member','编辑队员',memberFilter))+
      group(esc(person(p,memberFilter)),list.length)+
      (list.sort((a,b)=>Number(a.done)-Number(b.done)).map(row).join('')||help('还没有分配任务。点右下角加号直接为这位队员添加。'))
  }
  const tracks=p.tracks.slice()
  if(tasks.some(t=>!p.tracks.some(track=>t.track===track.id)))tracks.push({id:'other',title:'未分组'})
  const active=tracks.find(g=>g.id===selectedTrack)||tracks[0]
  selectedTrack=active.id
  const items=track=>tasks.filter(t=>track.id==='other'?!p.tracks.some(g=>g.id===t.track):t.track===track.id)
  const overall=progress(tasks)
  const here=items(active)
  const done=here.filter(t=>t.done),pending=here.filter(t=>!t.done)
  const deadline=p.deadline?`<span class="due ${p.deadline<today?'late':''}">${countdown(p)}<small>${p.deadline.replaceAll('-','.')}</small></span>`:''
  return `<section class="competitionView">
    <div class="summary"><div>总进度<small>${overall.done}/${tasks.length} · <b>${overall.pct}%</b></small></div>${deadline}</div>
    <div class="overall" aria-hidden="true"><b style="width:${overall.pct}%"></b></div>
    ${tracks.map(g=>{
      const list=items(g),s=progress(list)
      return `<button class="track" aria-pressed="${active.id===g.id}" data-id="${g.id}" data-act="track">
       <span>${esc(g.title)}</span>
       <span class="meter"><b style="width:${s.pct}%"></b></span>
       <span class="score">${s.done}/${list.length}</span>${icon('right',16)}</button>
       ${s.blocked?`<button class="blocked" data-act="track" data-id="${g.id}" aria-label="${esc(g.title)}，${s.blocked} 项受阻，${esc(list.find(t=>!t.done&&t.blocker).blocker)}">${s.blocked} 项受阻 · ${esc(list.find(t=>!t.done&&t.blocker).blocker)}</button>`:''}
    `}).join('')}
    <button data-act="newTrack" class="inline">${icon('plus',17)}添加分组</button>
    <div class="group trackTitle"><strong>${esc(active.title)}</strong>
      ${active.id!=='other'?action('renameTrack','编辑分组','edit',active.id):''}
      <button data-act="add">${icon('plus',17)}添加任务</button>
    </div>
    ${pending.map(row).join('')}
    ${!here.length?'<p>还没有任务，点「添加任务」列出要做的事。</p>':''}
    ${done.length?`<button data-act="done" class="completed" aria-expanded="${showDone}">${icon(showDone?'down':'right',17)}已完成<span>${done.length}</span></button>`+(showDone?done.map(row).join(''):''):''}
  </section>`
}
function trackForm(id){
  const p=getProject(project)
  const track=p.tracks.find(g=>g.id===id)
  const removable=track&&p.tracks.length>1&&!db.tasks.some(t=>t.project===project&&t.track===id)
  openSheet(track?'编辑分组':'添加分组',`<input id="title" required maxlength="20" aria-label="分组名称" placeholder="如：电源模块、报告撰写" value="${esc(track?.title||'')}">${track&&!removable?'<p>仅可删除空分组，至少保留一个分组。</p>':''}`,()=>{
    const title=$('#title').value.trim()
    if(!title)return error('请输入分组名称')
    if(p.tracks.some(g=>g.id!==id&&g.title===title))return error('已有同名分组')
    if(commit(()=>{
      if(track)track.title=title
      else {selectedTrack=uid();p.tracks.push({id:selectedTrack,title})}
    }))sheet.close()
  },removable?'分组':'')
  deleting=()=>{
    if(!removable)return
    sheet.close()
    commit(()=>{p.tracks=p.tracks.filter(g=>g!==track)},'已删除分组')
  }
}
function setTracks(t){
  const p=getProject($('#project').value)
  $('#trackFields').hidden=!p?.tracks
  if(!p?.tracks)return
  $('#owner').innerHTML=people(p,t?.project===p.id?t.owner:memberFilter,'未分配')
  const track=t?.project===p.id?t.track:project===p.id?selectedTrack:p.tracks[0].id
  $('#track').innerHTML=p.tracks.map(g=>`<option value="${g.id}" ${g.id===track?'selected':''}>${esc(g.title)}</option>`).join('')+'<option value="">未分组</option>'
  if(!track||track==='other')$('#track').value=''
}

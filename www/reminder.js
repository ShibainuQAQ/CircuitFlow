'use strict'
function defaultTime(date){
  const pref=localStorage.getItem('alarmDefault')
  if(!date||!pref)return ''
  const time=pref==='previous'?'20:00':pref
  return timeOf({date,time,previousDay:pref==='previous'})>Date.now()?time:''
}
function alarmInput(){
  const list=alarms(alertTasks(),0)
  // Keep only the local wall time. Android recalculates pending tasks on zone changes.
  const local=at=>{
    const d=new Date(at)
    return day(d)+'T'+Core.pad(d.getHours())+':'+Core.pad(d.getMinutes())
  }
  if(localStorage.getItem('deadlineAlerts')==='on'){
    for(const p of db.projects){
      if(!p.deadline)continue
      const at=timeOf({date:p.deadline,time:'20:00',previousDay:true})
      if(at)list.push({id:'_due'+p.id,title:'明天截止 · '+p.title,at})
    }
  }
  for(const item of list)item.local=local(item.at)
  return list.sort((a,b)=>a.at-b.at)
}
function alarmReport(){
  try{return JSON.parse(native?.reminderReport?.()||'null')}catch{return null}
}
function applyCompletions(){
  const done=alarmReport()?.done||[]
  const matches=done.map(row=>{
    const task=getTask(row.id)
    return task&&!task.done&&timeOf(task)===row.original?task:null
  }).filter(Boolean)
  if(!matches.length)return
  clearToast()
  commit(()=>matches.forEach(t=>t.done=true))
}
function resumeReminders(){
  applyCompletions()
  try{sync()}catch{toast('提醒排程失败，请重试')}
  renderReminderNotice()
  if(sheet.open&&$('#alarmRows'))updateReminderStatus()
}
function watchAssignments(r){
  if(!native?.watchTeam||!r?.team)return
  const project=getProject(r.id),mine=project&&me(project)
  if(!mine||!Number.isInteger(r.rev)||r.denied||localStorage.getItem('teamAlerts')!=='on')return
  const assigned=Object.fromEntries(db.tasks.filter(t=>!t.done&&t.project===r.id&&t.owner===mine).map(t=>[t.id,timeOf(t)]))
  const {origin,remoteId,id,secret,access,rev}=r
  const signature=JSON.stringify([rev,mine,assigned])
  if(r.watched===signature)return
  if(!native.watchTeam(JSON.stringify({origin,remoteId,id,secret,access,rev,mine,assigned})))toast('后台检查未启用，请检查系统设置')
  else r.watched=signature
}
function updateReminderStatus(){
  const report=alarmReport()
  const queue=report?.pending||alarms(alertTasks())
  const next=queue[0]
  const fmt=at=>new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
  const last=report?.sent.sort((a,b)=>b.sent-a.sent)[0]
  const row=(kind,name,value,warn=false)=>!warn&&kind!=='battery'?
    `<div class="alarmStatus">${name}<span>${value}</span></div>`:
    `<button type="button" class="alarmStatus" data-permission="${kind}">${name}<span class="${warn?'warn':''}">${value} ›</span></button>`
  $('#alarmRows').innerHTML=`<div class="remindHead"><small>待提醒 ${queue.length} 项</small>
    <strong>${next?(next.at<=Date.now()?'待补发':fmt(next.at))+' · '+esc(next.title):'暂无待提醒任务'}</strong>
    ${last?help('上次提交通知 · '+fmt(last.sent)+' '+esc(last.title)):''}</div>`+
    (report?row('notification','任务通知',report.allowed?'已开启':'去开启',!report.allowed)+
      row('inexact','精确闹钟',report.exact?'已允许':'可能延迟',!report.exact)+
      row('battery','电池与后台运行',report.battery?'已豁免电池优化':'查看应用设置'):
      help('请在安卓应用中检查通知和闹钟权限。'))
  for(const b of sheet.querySelectorAll('[data-permission]'))b.onclick=()=>native.reminderSettings(b.dataset.permission)
}
function reminderForm(){
  const available=!!native?.reminderReport
  const toggle=(id,key,label)=>field(label,choice(id,options([['off','关闭'],['on','开启']],localStorage.getItem(key)||'off')))
  openSheet('提醒设置',`<div id="alarmRows"></div>
    ${field('新任务默认提醒',choice('alarmDefault',options([['','不提醒'],['09:00','当天 9:00'],['previous','前一天 20:00'],['custom','自定时间']],['','09:00','previous'].includes(localStorage.getItem('alarmDefault')||'')?localStorage.getItem('alarmDefault'):'custom')))}
    <label class="field" id="defaultClock">当天时间<input type="time" id="customClock"></label>
    ${help('默认时间已过时，仅安排日程。可在任务中另选时间。')}
    ${available?toggle('deadlineAlerts','deadlineAlerts','截止前一天 20:00')+toggle('teamAlerts','teamAlerts','后台检查团队分工')+
    help('定期联网检查当前连接团队分配给你的任务。请先设置本机身份。省电模式下可能延迟。')+
    '<div class="remindTest"><button type="button" id="testNow">发送测试通知</button><button type="button" id="testLater">1 分钟后测试</button></div><div id="alarmFeedback" role="status"></div>':''}`,()=>{
      const pref=$('#alarmDefault').value
      if(pref==='custom'&&!$('#customClock').value)return error('请选择默认时间')
      localStorage.setItem('alarmDefault',pref==='custom'?$('#customClock').value:pref)
      if(available){
        for(const key of ['deadlineAlerts','teamAlerts'])localStorage.setItem(key,$('#'+key).value)
        if($('#teamAlerts').value==='off'){native.watchTeam?.('');if(room)room.watched=null}
        else watchAssignments(room)
        try{sync(true)}catch{return error('系统排程失败，请重试')}
      }
      sheet.close();renderContent()
    },null,'保存')
  $('#customClock').value=$('#alarmDefault').value==='custom'?localStorage.getItem('alarmDefault'):'09:00'
  $('#alarmDefault').onchange=()=>$('#defaultClock').hidden=$('#alarmDefault').value!=='custom'
  $('#alarmDefault').onchange()
  updateReminderStatus()
  if(available)for(const later of [false,true])$(later?'#testLater':'#testNow').onclick=()=>{
    $('#alarmFeedback').textContent=native.testReminder(later)?(later?'已安排，请锁屏等待约一分钟。':'已提交通知，请查看通知栏。'):'发送失败，请先检查任务通知权限。'
  }
}
function missedReminders(report){
  if(!report)return []
  const seen=Number(localStorage.getItem('seenMissed')||0)
  return [...report.pending.filter(t=>t.at<=Date.now()&&t.at>seen),
    ...report.sent.filter(t=>t.sent-t.at>=60000&&t.sent>seen)].sort((a,b)=>a.at-b.at)
}
function missedForm(){
  const rows=missedReminders(alarmReport())
  const opened=Date.now()
  openSheet('延迟提醒',rows.map(t=>`<button class="alarmStatus" type="button">
    <b>${esc(t.title)}</b><span>${new Date(t.at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} · ${t.sent?'已补发':'待补发'}</span></button>`).join('')+
    help('忽略只隐藏此列表，不改变任务状态或取消待发通知。'),()=>{
      localStorage.setItem('seenMissed',String(opened));sheet.close();renderReminderNotice()
    },null,'全部忽略')
  sheet.querySelectorAll('.alarmStatus').forEach((button,i)=>button.onclick=()=>window.openReminder(rows[i].id))
}

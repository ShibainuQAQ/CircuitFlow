'use strict'
let section='plan',memberFilter='',billFilter=''
const sections={plan:'进度',bills:'物料',people:'团队',journal:'记录'}
const plusNames={plan:'添加任务',bills:'记一笔',people:'添加队员',journal:'写记录'}
const current=()=>getProject(project)
const person=(p,id)=>p.members?.find(m=>m.id===id)?.title
const me=p=>db.identity?.[p.id]||''
const field=(label,body)=>`<label class="field">${label}${body}</label>`
const input=(id,value='',placeholder='',attr='')=>`<input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attr}>`
const options=(pairs,value)=>pairs.map(([id,title])=>`<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(title)}</option>`).join('')
const people=(p,value,empty)=>options([['',empty],...(p.members||[]).map(m=>[m.id,m.title])],value)
const choice=(id,content)=>`<select id="${id}">${content}</select>`
const tool=(act,text,id='')=>`<button data-act="${act}" data-id="${id}">${text}</button>`
const bar=(a,b='')=>`<div class="toolrow">${a}${b}</div>`
const help=text=>`<p class="footnote">${text}</p>`
const entry=(act,id,title,detail,right,status='',cls='',mark='')=>`<button class="entry" data-act="${act}" data-id="${id}"><div>${mark?'<span class="memberMark" aria-hidden="true">'+esc(mark)+'</span>':''}<b>${esc(title)}</b><small>${esc(detail)}</small></div><span>${esc(right)}<small class="${cls}">${esc(status)}</small></span></button>`
const val=id=>$('#'+id).value.trim()
function workspace(p,tasks){
  if(memberFilter&&!person(p,memberFilter))memberFilter=''
  const tabs=Object.entries(sections).map(([id,name])=>`<button data-act="section" data-id="${id}" ${section===id?'aria-current="page"':''}>${name}</button>`).join('')
  let html=`<div class="sections">${tabs}</div>`
  if(room?.id===p.id)html+=`<button class="room" data-act="share">${room.host?'共享中':room.team?'团队同步':room.cloud?'异地协作':'同网协作'} · <span id="roomStatus">${esc(roomStatus(p.id))}</span>${icon('right',14)}</button>`
  switch(section){
    case 'plan':return html+contestPage(p,tasks)
    case 'bills':return html+bills(p)
    case 'journal':return html+journal(p)
    case 'people':return html+team(p,tasks)
  }
}
function changeSection(id){
  section=id;render();window.scrollTo(0,0)
}
function editRow(p,list,id,item,label){
  const rows=p[list]||[]
  if(commit(()=>{
    p[list]=id?rows.map(x=>x.id===id?{...x,...item} :x):[...rows,{...item,id:uid()}]
  },id?'已更新'+label:'已添加'+label))sheet.close()
}
function removeRow(p,list,id,label){
  if(list==='members'&&(db.tasks.some(t=>t.project===p.id&&t.owner===id)||p.items?.some(x=>x.payer===id)))
    return error('请先更换此人的任务负责人和物料垫付人')
  if(commit(()=>{
    p[list]=p[list].filter(x=>x.id!==id)
    if(list==='members'){
      if(memberFilter===id)memberFilter=''
      if(me(p)===id)delete db.identity[p.id]
    }
  },'已删除'+label))sheet.close()
}
function bills(p){
  const items=p.items||[],s=Ledger.totals(items)
  const yuan=n=>'¥'+Ledger.money(n)
  const subtotals=[...new Set(items.map(x=>x.payer))].map(id=>{
    const sum=Ledger.totals(items.filter(x=>x.payer===id))
    return `<small role="row" class="payrow${sum.pending>0?' due':''}"><span role="cell" class="payee">${esc(person(p,id)||'未指定垫付人')}</span><span role="cell" class="paytotal">${yuan(sum.total)}</span><span role="cell" class="paydue">${yuan(sum.pending)}</span></small>`
  }).join('')
  const rows=items.filter(x=>billFilter===''||String(x.state)===billFilter).reverse().sort((a,b)=>b.date.localeCompare(a.date))
  return `<div class="ledger"><small>采购总额 · ${items.length} 笔 / ${items.reduce((n,x)=>n+x.qty,0)} 件</small>
   <strong>${yuan(s.total)}</strong><small>待收款 ${yuan(s.pending)}　已报销 ${yuan(s.paid)}${s.excluded?'　不报销 '+yuan(s.excluded):''}</small></div>`+
    (items.length?`<div class="payments" role="table" aria-label="垫付汇总"><div class="paymentsHead" role="row"><span role="columnheader">垫付人</span><span role="columnheader">垫付金额</span><span role="columnheader">待收款</span></div>${subtotals}</div>`:'')+
    bar(tool('bill',icon('plus',17)+'记一笔'),rows.length?tool('csv',billFilter===''?'导出全部 CSV':'导出筛选 CSV'):'')+
    (items.length?bar('采购明细',`<select aria-label="筛选报销状态" id="billFilter">${options([['','全部状态 ▾'],...Ledger.states.map((s,i)=>[i,s])],billFilter)}</select>`):'')+
    (rows.length?rows.map(x=>entry('bill',x.id,x.title+(x.spec?' · '+x.spec:''),[x.date.slice(5).replace('-','/'),person(p,x.payer),'¥'+Ledger.unit(x.units)+' × '+x.qty].filter(Boolean).join(' · '),yuan(Ledger.amount(x)),Ledger.states[x.state],['waiting','','settled',''][x.state])).join(''):help(items.length?'没有符合条件的物料。':'记录采购和其他支出。随时可导出含垫付人、票据号和报销状态的明细。'))
}
function billForm(id){
  const p=current(),x=p.items?.find(v=>v.id===id)
  const body=input('title',x?.title,'物料或费用名称','required maxlength="80" aria-label="物料名称"')+
    field('型号规格',input('spec',x?.spec,'如 0603 / 10 kΩ','maxlength="80"'))+
    field('数量',input('qty',x?.qty||1,'','inputmode="numeric" required'))+
    field('单价（元）',input('price',x?Ledger.unit(x.units):'','最多 4 位小数','inputmode="decimal" required'))+
    field('小计','<output id="sum"></output>')+
    field('采购日期',input('bought',x?.date||today,'','type="date" required'))+
    field('垫付人',choice('payer',people(p,x?.payer??me(p),'未指定')+'<option value="new">＋ 添加队员</option>'))+
    '<div class="field" id="payerField" hidden>姓名'+input('newPayer','','队员姓名','maxlength="24"')+'</div>'+
    field('报销状态',choice('state',options(Ledger.states.map((s,i)=>[i,s]),x?.state||0)))+
    field('票据 / 备注',input('memo',x?.memo,'票据号、用途等','maxlength="200"'))
  function read(){
    const qty=Number(val('qty')),units=Ledger.price(val('price'))
    if(!/^\d+$/.test(val('qty'))||qty<1||qty>100000||units===null)return null
    return {qty,units}
  }
  openSheet(x?'编辑物料':'记一笔',body,()=>{
    const cost=read(),title=val('title')
    if(!title)return error('请填写物料名称')
    if(!cost)return error('数量须为 1 至 100000 的整数，单价为非负数，最多六位整数、四位小数')
    let payer=val('payer'),member
    if(payer==='new'){
      const name=val('newPayer')
      if(!name)return error('请填写垫付人姓名')
      member=p.members?.find(m=>m.title===name)||{id:uid(),title:name,role:''}
      payer=member.id
    }
    const row={id:id||uid(),title,...cost,date:val('bought'),state:Number(val('state')),memo:val('memo'),spec:val('spec'),payer}
    if(commit(()=>{
      if(member&&!person(p,payer))p.members=[...(p.members||[]),member]
      p.items=x?p.items.map(v=>v.id===id?row:v):[...(p.items||[]),row]
      if(!x)billFilter=''
    },x?'已更新物料':'已记入物料'))sheet.close()
  },x?'物料':'')
  const update=()=>{$('#sum').textContent=read()?'¥'+Ledger.money(Ledger.amount(read())):'—'}
  $('#price').oninput=$('#qty').oninput=update;update()
  $('#payer').onchange=()=>{$('#payerField').hidden=val('payer')!=='new';if(!$('#payerField').hidden)$('#newPayer').focus()}
  deleting=()=>removeRow(p,'items',id,'物料')
}
function exportBills(){
  const p=current(),name=p.title.replace(/[^\w\u4e00-\u9fa5-]/g,'_')+'-报销明细-'+today+'.csv'
  const csv=Ledger.csv({...p,items:p.items.filter(x=>billFilter===''||String(x.state)===billFilter)})
  if(native)return native.exportCsv(name,csv)
  const a=document.createElement('a')
  a.download=name;a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function team(p,tasks){
  const members=p.members||[]
  let html=bar(tool('member',icon('plus',17)+'添加队员'),tool('share','协作同步'))
  if(members.length)html+=field('本机身份',choice('myself',people(p,me(p),'未选择 · 提醒全部')))
  if(members.length)html+=help('点队员查看分工。选定身份后，仅提醒本人负责和未分配的任务。')
  html+=members.map(m=>{
    const list=tasks.filter(t=>t.owner===m.id),stats=progress(list)
    return entry('assignment',m.id,m.title,m.role||'队员',stats.done+' / '+list.length+' 完成',stats.blocked?stats.blocked+' 项受阻':'查看分工',stats.blocked?'waiting':'',Array.from(m.title)[0]||'·')
  }).join('')||help('添加队员后，点任务标题分配负责人。选定本机身份后，只提醒自己负责和未分配的事项。')
  html+=bar('代码与资料',tool('link',icon('plus',17)+'添加链接'))
  html+=(p.links||[]).map(x=>`<div class="linkline">${entry('visit',x.id,x.title,x.url,'↗')}${action('link','编辑链接','edit',x.id)}</div>`).join('')||help('可保存 GitHub、Gitee、文档等多个 HTTPS 链接。')
  return html
}
function memberForm(id){
  const p=current(),m=p.members?.find(x=>x.id===id)
  openSheet(m?'编辑队员':'添加队员',input('title',m?.title,'姓名或昵称','required maxlength="24" aria-label="队员姓名"')+field('分工',input('role',m?.role,'如 项目策划','maxlength="40"')),()=>{
    const title=val('title')
    if(!title||p.members?.some(x=>x.id!==id&&x.title===title))return error('请填写不重复的姓名')
    editRow(p,'members',id,{title,role:val('role')},'队员')
  },m?'队员':'')
  deleting=()=>removeRow(p,'members',id,'队员')
}
function safeUrl(url){
  try{
    const u=new URL(url)
    if(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname)return u.href
  }catch{}
  return ''
}
function linkForm(id){
  const p=current(),x=p.links?.find(v=>v.id===id)
  openSheet(x?'编辑链接':'添加链接',input('title',x?.title,'名称，如 固件仓库','maxlength="60" aria-label="链接名称"')+
    field('地址',input('url',x?.url,'https://…','required inputmode="url" maxlength="1500"'))+help('队员能看到此地址。请勿在链接中包含访问令牌。'),()=>{
    const url=safeUrl(val('url'))
    if(!url)return error('请使用不含账号密码的 HTTPS 地址')
    editRow(p,'links',id,{title:val('title')||new URL(url).hostname,url},'链接')
  },x?'链接':'')
  deleting=()=>removeRow(p,'links',id,'链接')
}
function visit(id){
  const url=safeUrl(current().links.find(x=>x.id===id)?.url)
  if(url)native?native.openLink(url):window.open(url,'_blank','noopener,noreferrer')
}
let manualOnly=false
function log(p,text,manual=false){
  if(!p.history)p.history=[]
  p.history.unshift({id:uid(),manual,at:Date.now(),author:person(p,me(p))||'未署名',text})
}
function journal(p){
  let previousDate
  const entries=(p.history||[]).filter(h=>!manualOnly||h.manual)
  return bar(tool('manual',manualOnly?'查看全部记录':'只看手记'),tool('note',icon('plus',17)+'写记录'))+
    (entries.length?`<div class="timeline">${entries.map(h=>{
      const d=new Date(h.at),date=day(d)
      const heading=date===previousDate?'':'<h3>'+esc(label(date))+'</h3>'
      previousDate=date
      return `${heading}<article class="history${h.manual?' is-manual':''}"><time datetime="${d.toISOString()}">${d.toTimeString().slice(0,5)}</time><div>${esc(h.text)}<small>${h.manual?'手记 · ':''}${esc(h.author)}</small></div></article>`
    }).join('')}</div>`:help(manualOnly?'暂无手记。可以记录测试数据、遇到的问题和下一步安排。':'任务变化会自动记录，也可以写下测试数据、遇到的问题和下一步安排。'))
}
function noteForm(){
  const p=current()
  openSheet('写记录','<textarea id="note" rows="5" maxlength="1000" placeholder="测试结果、问题和下一步安排…" required></textarea>',()=>{
    if(!val('note'))return error('请输入内容')
    if(commit(()=>log(p,val('note'),true),'记录已保存'))sheet.close()
  })
  $('#note').focus()
}
const moreActions={manual:()=>{manualOnly=!manualOnly;renderContent()},bill:billForm,csv:exportBills,member:memberForm,link:linkForm,visit,note:noteForm,section:changeSection,
  assignment:id=>{memberFilter=id;changeSection('plan')},
  clearMember:()=>{memberFilter='';renderContent()},
  share:()=>shareForm(),join:()=>joinForm()
}
function workspaceAdd(){
  if(section==='bills')billForm()
  else if(section==='people')memberForm()
  else if(section==='journal')noteForm()
  else taskForm()
}
document.addEventListener('change',e=>{
  if(e.target.id==='billFilter'){billFilter=e.target.value;renderContent()}
  if(e.target.id==='myself'){
    commit(()=>{if(!db.identity)db.identity={};db.identity[project]=e.target.value},'已更新本机提醒范围',true)
  }
})

function alertTasks(){
  return db.tasks.filter(t=>{
    const p=getProject(t.project)
    return !t.owner||!p||!person(p,me(p))||!person(p,t.owner)||t.owner===me(p)
  })
}
function recordChanges(prev){
  for(const p of db.projects.filter(p=>p.tracks)){
    const old=prev.projects.find(x=>x.id===p.id)
    if(!old){log(p,'建立项目「'+p.title+'」');continue}
    const changes=[]
    if(p.title!==old.title)changes.push('更名为「'+p.title+'」')
    if(p.deadline!==old.deadline)changes.push('项目截止日期改为 '+(p.deadline||'未设置'))
    for(const [key,name] of [['tasks','任务'],['items','物料'],['tracks','分组'],['members','队员'],['links','链接']]){
      const list=(state,proj)=>key==='tasks'?state.tasks.filter(t=>t.project===p.id):proj[key]||[]
      const before=new Map(list(prev,old).map(x=>[x.id,x]))
      for(const x of list(db,p)){
        const a=before.get(x.id)
        before.delete(x.id)
        if(JSON.stringify(x)===JSON.stringify(a))continue
        const details=[]
        if(key==='tasks'){
          if((x.owner||'')!==(a?.owner||''))details.push('负责人 '+(person(p,x.owner)||'未分配'))
          if(x.done!==a?.done&&a)details.push(x.done?'已完成':'恢复待办')
          if(!x.done&&(x.phase||'')!==(a?.phase||''))details.push(x.phase||'待办')
          if((x.blocker||'')!==(a?.blocker||''))details.push(x.blocker?'受阻 · '+x.blocker:'解除受阻')
          if((x.date||'')!==(a?.date||'')||(x.time||'')!==(a?.time||'')||!!x.previousDay!==!!a?.previousDay)details.push(x.date?x.date+' '+(x.previousDay?'前一天 ':'')+(x.time||''):'取消排期')
          if(x.next&&x.next!==a?.next)details.push('下一步 · '+x.next)
        }
        if(key==='items')details.push('¥'+Ledger.money(Ledger.amount(x)),Ledger.states[x.state])
        changes.push((a?'更新':'添加')+name+'「'+x.title+'」 '+details.join('，'))
      }
      for(const a of before.values())changes.push('移除'+name+'「'+a.title+'」')
    }
    if(changes.length)log(p,changes.join('\n'))
  }
}

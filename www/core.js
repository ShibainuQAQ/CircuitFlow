(function(root) {
  const pad = x => String(x).padStart(2,'0')
  const day = (date=new Date()) => [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')
  const dateAt = d => new Date(d+'T12:00:00')
  function shift(d,n) {
    const date=dateAt(d)
    date.setDate(date.getDate()+n)
    return day(date)
  }
  const weekday = d => (dateAt(d).getDay()+6)%7
  function week(d) {
    return Array.from({length:7},(_,i)=>shift(d,i-weekday(d)))
  }
  function label(d,today=day()) {
    if(d===today) return '今天'
    if(d===shift(today,1)) return '明天'
    if(d===shift(today,-1)) return '昨天'
    return (d.slice(0,4)===today.slice(0,4)?'':d.slice(0,4)+'年')+Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日'
  }
  function timeOf(t) {
    return t.date && t.time ? new Date((t.previousDay?shift(t.date,-1):t.date)+'T'+t.time+':00').getTime() : 0
  }
  function alarms(tasks,now=Date.now()) {
    return tasks.filter(t=>!t.done && timeOf(t)>now)
      .map(t=>({id:t.id,title:t.title,at:timeOf(t)})).sort((a,b)=>a.at-b.at)
  }
  function lines(input) {
    return input.split(/\r?\n/).map(v=>v.trim().replace(/^(?:[-*•]|\d+[.、])\s+/,'').trim()).filter(Boolean)
  }
  function matches(t,view,d,project,query,today=day()) {
    if(view==='search')return t.title.toLowerCase().includes(query.trim().toLowerCase())
    if(view==='project')return t.project===project
    if(view==='day')return t.date===d || (!t.done && d===today && t.date && t.date<today)
    return true
  }
  function compare(a,b) {
    return (a.date||'9999').localeCompare(b.date||'9999') || (a.time||'99').localeCompare(b.time||'99')
  }
  const api={pad,day,dateAt,shift,weekday,week,label,timeOf,alarms,lines,matches,compare}
  if(typeof module!=='undefined')module.exports=api
  else root.Core=api
})(globalThis)

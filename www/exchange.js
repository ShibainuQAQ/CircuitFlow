// The wire format contains a single competition. Ignore unknown properties.
(function(root){
  const id=/^[a-z0-9]{5,64}$/
  function requireValue(ok){if(!ok)throw Error('项目数据格式不正确')}
  function text(v,max=300){
    requireValue(typeof v==='string'&&v.length<=max)
    return v
  }
  function ref(v){
    if(!v)return ''
    requireValue(typeof v==='string'&&id.test(v))
    return v
  }
  function date(v){
    if(!v)return ''
    requireValue(/^\d{4}-\d\d-\d\d$/.test(text(v))&&Number.isFinite(Date.parse(v)))
    return v
  }
  function array(list,read){
    requireValue(Array.isArray(list)&&list.length<=5000)
    const seen=new Set()
    return list.map(v=>{
      const key=ref(v.id)
      requireValue(key&&!seen.has(key))
      seen.add(key)
      return {id:key,...read(v)}
    })
  }
  const title=x=>({title:text(x.title,2000)})
  const collections=['tracks','tasks','members','items','links','history']
  function clean(p){
    requireValue(ref(p.id)&&/^#[\da-fA-F]{6}$/.test(text(p.color))&&Array.isArray(p.tracks))
    return {
      id:p.id,kind:p.kind==='project'?'project':'contest',...title(p),color:p.color,deadline:date(p.deadline),
      tracks:array(p.tracks,title),
      tasks:array(p.tasks,x=>{
        requireValue(!x.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(text(x.time)))
        return {...title(x),project:p.id,track:ref(x.track),owner:ref(x.owner),date:date(x.date),
          time:x.time||'',...(x.previousDay===true&&x.time?{previousDay:true}:{}),done:!!x.done,phase:text(x.phase||''),blocker:text(x.blocker||''),next:text(x.next||'')}
      }),
      members:array(p.members||[],x=>({...title(x),role:text(x.role||'')})),
      items:array(p.items||[],x=>{
        requireValue(Number.isInteger(x.units)&&x.units>=0&&x.units<1e10&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=100000&&[0,1,2,3].includes(x.state))
        return {...title(x),date:date(x.date),units:x.units,qty:x.qty,state:x.state,payer:ref(x.payer),memo:text(x.memo),spec:text(x.spec)}
      }),
      links:array(p.links||[],x=>{
        const u=new URL(text(x.url,8000))
        requireValue(u.protocol==='https:'&&!u.username&&!u.password)
        return {...title(x),url:u.href}
      }),
      history:array(p.history||[],x=>{
        requireValue(Number.isSafeInteger(x.at)&&x.at>0&&x.at<8640000000000000)
        return {manual:!!x.manual,at:x.at,author:text(x.author),text:text(x.text,100000)}
      })
    }
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  function merge(base,local,remote,prefer=''){
    requireValue(base.id===local.id&&local.id===remote.id)
    const conflicts=[]
    function pick(a,b,c,name){
      if(same(b,c)||same(b,a))return c
      if(same(c,a))return b
      conflicts.push({name,mine:b,theirs:c})
      return prefer[conflicts.length-1]==='mine'?b:c
    }
    const result={id:base.id}
    for(const key of ['title','color','deadline','kind'])result[key]=pick(base[key],local[key],remote[key],'项目信息')
    for(const key of collections){
      const [before,mine,theirs]=[base,local,remote].map(p=>new Map(p[key].map(x=>[x.id,x])))
      result[key]=[]
      for(const k of new Set([...theirs.keys(),...mine.keys()])){
        const a=before.get(k),b=mine.get(k),c=theirs.get(k)
        const row=pick(a,b,c,(b||c).title||'记录')
        if(row)result[key].push(row)
      }
    }
    result.history.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))
    return {result:clean(result),conflicts}
  }
  const api={clean,merge,same}
  if(typeof module!=='undefined')module.exports=api
  else root.Exchange=api
})(globalThis)

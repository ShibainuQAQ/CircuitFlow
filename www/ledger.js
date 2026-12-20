// Unit prices use 1/10000 yuan. Round once per line, then sum integer cents.
(function(root){
  const states=['待报销','已提交','已报销','不报销']
  function price(input){
    const match=/^(\d{1,6})(?:\.(\d{1,4}))?$/.exec(input.trim())
    return match?Number(match[1])*10000+Number((match[2]||'').padEnd(4,'0')):null
  }
  const amount=x=>Math.floor((x.units*x.qty+50)/100)
  const money=cents=>(cents/100).toFixed(2)
  const unit=units=>(units/10000).toFixed(4).replace(/(\.\d{2}\d?)0$/,'$1').replace(/(\.\d{2})0$/,'$1')
  function totals(items){
    const sums=[0,0,0,0]
    for(const x of items)sums[x.state]+=amount(x)
    return {total:sums.reduce((a,b)=>a+b,0),pending:sums[0]+sums[1],paid:sums[2],excluded:sums[3]}
  }
  function cell(value){
    let s=String(value)
    if(/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  function csv(p){
    const name=id=>p.members?.find(m=>m.id===id)?.title||'未指定'
    const rows=[['项目','采购日期','物料名称','型号规格','数量','单价（元）','金额（元）','垫付人','报销状态','票据号或备注']]
    for(const x of p.items||[])rows.push([p.title,x.date,x.title,x.spec,x.qty,unit(x.units),money(amount(x)),name(x.payer),states[x.state],x.memo])
    const s=totals(p.items||[])
    for(const [title,n] of [['采购合计',s.total],['待收款（含已提交）',s.pending],['已报销',s.paid],['不报销',s.excluded]])rows.push(['','',title,'','','',money(n),'','',''])
    return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
  }
  const api={price,unit,money,totals,amount,states,csv}
  if(typeof module!=='undefined')module.exports=api
  else root.Ledger=api
})(globalThis)

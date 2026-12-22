const test=require('node:test')
const assert=require('node:assert/strict')
const {shift,week,matches,alarms,lines,compare,timeOf}=require('../www/core')
test('周一到周日，跨月与闰年',()=>{
 assert.equal(shift('2024-03-01',-1),'2024-02-29')
 assert.equal(shift('2026-12-31',1),'2027-01-01')
 assert.deepEqual(week('2025-01-05'),['2024-12-30','2024-12-31','2025-01-01','2025-01-02','2025-01-03','2025-01-04','2025-01-05'])
})
test('多行粘贴去掉列表符号，保留正常标题',()=>{
 assert.deepEqual(lines('  买牛奶\r\n\n- 改稿\n1. 交样\n* 确认时间\n12.5 元'),['买牛奶','改稿','交样','确认时间','12.5 元'])
})
const a={date:'2026-01-02',title:'A',time:'10:30',id:'1',project:'a'}
const b={...a,time:'11:00',id:'2'}
test('完成、过期及未设时间的任务不进提醒队列，同一时间可以多项提醒',()=>{
 const items=[b,{...b,id:'3'},a,{...a,time:''},{...a,done:true}]
 assert.deepEqual(alarms(items,timeOf(a)-1).map(t=>t.id),['1','2','3'])
 assert.deepEqual(alarms(items,timeOf(a)).map(t=>t.id),['2','3'])
 assert.equal(alarms(items,timeOf(b)).length,0)
 assert.equal([b,a].sort(compare)[0],a)
})
test('逾期未完成保留在今天，未来日期不混入，勾选后从今天移除',()=>{
 const today='2026-01-03'
 const check=(t,d)=>matches(t,'day',d,'','',today)
 assert.ok(check(a,today))
 assert.ok(!check(a,'2026-01-04'))
 assert.ok(!check({...a,done:true},today))
 assert.ok(check({...a,done:true},a.date))
 assert.ok(matches(a,'project','','a',''))
 assert.ok(matches(a,'search','','','a'))
})

test('提前一天提醒不移动日程日期，支持跨年',()=>{
 const task={...a,date:'2027-01-01',time:'20:00',previousDay:true}
 assert.equal(timeOf(task),new Date('2026-12-31T20:00').getTime())
 assert.ok(matches(task,'day','2027-01-01','','','2026-12-31'))
 assert.equal(alarms([task],timeOf(task)).length,0)
})

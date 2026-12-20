module.exports=()=>{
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
  const project=current()
  commit(()=>prepareContest(project))
  clearToast()
}

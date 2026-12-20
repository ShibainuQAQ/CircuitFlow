const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,deviceScaleFactor:2})
    await p.addInitScript(()=>{window.Yiye={schedule:()=>true,status:()=>'ok'}})
    await p.clock.setFixedTime(new Date('2026-07-21T09:00:00'))
    await p.goto('file://'+process.cwd()+'/www/index.html')
    await p.click('#enterApp')
    await p.evaluate(()=>{
      const project={id:uid(),title:'电赛 · 智能小车',color:colors[0],deadline:shift(today,8)}
      project.kind='contest';project.tracks=[]
      db.projects=[project]
      db.projects=[project,...['实验室周会','课程设计'].map((title,i)=>({id:uid(),title,color:colors[i+1]}))]
    })
    await p.evaluate(()=>{project=db.projects[0].id})
    await p.evaluate(require('./sample.cjs'))
    await p.evaluate(()=>{
      const tasks=db.tasks
      for(const i of [0,1,2,5,6,10])tasks[i].done=true
      tasks[3].blocker='等待板厂确认交期'
      Object.assign(tasks[7],{title:'校准编码器转速',date:today,time:'10:30',phase:'进行中'})
      Object.assign(tasks[11],{date:today,time:'15:00'})
      Object.assign(tasks[6],{date:today})
      for(const [i,title,time,offset,done] of [[1,'整理示波器截图','',0,false],[2,'提交电源设计报告','17:30',0,false],[1,'核对本周器件清单','',0,true],[2,'确认答辩时间','',1,false],[2,'整理原理图','',3,false]])
        tasks.push({id:uid(),title,project:db.projects[i].id,date:shift(today,offset),time,done})
      render()
    })
    const shot=async name=>{if(process.env.PREVIEWS)await p.screenshot({path:'previews/'+name+'.png'})}
    await shot('day')
    await p.click('[data-id=projects]')
    await shot('projects')
    await p.locator('.project').first().click()
    await p.evaluate(()=>{current().members=[{id:'member1',title:'队员姓名'.repeat(6),role:'负责硬件'}]
      current().items=[{id:'parts1',payer:'member1',qty:99999,units:9999999999,state:0,date:today,title:'元件'.repeat(24)}]
      current().history=[0,0,-1].map((offset,i)=>({at:Core.dateAt(shift(today,offset)).getTime(),text:'实测数据'.repeat(20),author:'测试',manual:!i}))
      current().title='超长标题测试'.repeat(9);current().tracks[0].title='硬件联调与PCB设计'.repeat(4);render()})
    for(const width of [320,360,393,430,820]){
      await p.setViewportSize({width,height:780})
      for(const section of ['plan','bills','people','journal']){
        await p.evaluate(s=>changeSection(s),section)
        if(section==='journal'){
          assert.equal(await p.locator('.timeline h3').count(),2)
          assert.ok(await p.evaluate(()=>$('.history time').getBoundingClientRect().right<$('.history div').getBoundingClientRect().left))
        }
        if(section==='bills')assert.ok(await p.evaluate(()=>$('.paydue').getBoundingClientRect().left>$('.paytotal').getBoundingClientRect().right))
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+section)
      }
    }
    console.log('PASS 竞赛四页长标题与五种屏宽')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

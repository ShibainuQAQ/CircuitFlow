const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:375,height:812}})
    await page.addInitScript(()=>{
      window.Yiye={status:()=>'ok',schedule:()=>true,pickPhoto:()=>window.picked=true}
    })
    await page.goto('file://'+process.cwd()+'/www/index.html')
    await page.click('#enterApp')
    await page.click('[data-id=projects]')
    await page.click('[data-act=join]')
    await page.click('[data-act=pickPhoto]')
    assert.equal(await page.evaluate(()=>window.picked),true)
    await page.evaluate(()=>albumResult(''))
    assert.match(await page.innerText('#error'),/读取失败/)
    const code='CF2|https://example.org|'+'x'.repeat(32)+'|'+'y'.repeat(32)+'|'+'A'.repeat(43)+'='
    await page.evaluate(code=>{
      const q=qrcode(0,'M');q.addData(code);q.make()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=(q.getModuleCount()+8)*6
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.fillStyle='#000'
      for(let y=0;y<q.getModuleCount();y++)for(let x=0;x<q.getModuleCount();x++)
        if(q.isDark(y,x))ctx.fillRect((x+4)*6,(y+4)*6,6,6)
      return albumResult(canvas.toDataURL('image/jpeg',0.94).split(',')[1])
    },code)
    assert.equal(await page.inputValue('#title'),code)
    console.log('PASS 相册入口、读取错误与 JPEG 二维码回填')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

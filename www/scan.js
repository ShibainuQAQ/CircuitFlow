
function inviteView(code){
  let qr=''
  try{
    const q=qrcode(0,'M')
    q.addData(code)
    q.make()
    qr=q.createSvgTag(4,16)
  }catch(_){}

  return '<div class="inviteView">'+
    help('邀请码 24 小时内可用一次。请私发给队员，勿公开。对方可在「项目 → 用邀请码加入项目」中扫码或粘贴。')+
    (qr?
      '<div class="inviteQr" role="img" aria-label="邀请码二维码">'+qr+'</div>':
      help('二维码生成失败，可复制邀请码让队员粘贴加入。'))+
    '<label for="invite">邀请码</label>'+
    '<textarea id="invite" readonly rows="4" autocomplete="off" autocapitalize="none">'+esc(code)+'</textarea>'+
    actions([['copyText','复制邀请码']])+
  '</div>'
}


let scanning
function stopScan(){
  if(!scanning)return
  clearTimeout(scanning.timer)
  scanning.stream?.getTracks().forEach(t=>t.stop())
  scanning=null
}
function acceptCode(value){
  const match=/^CF2\|([^|]+)\|[\w-]{32}\|[\w-]{32}\|[a-zA-Z0-9+/]{43}=$/.exec(value)
  if(!match)throw Error('未识别到团队邀请，请选择清晰的二维码')
  serverOrigin(match[1])
  stopScan()
  $('#title').value=value
  $('#camera').hidden=true
  $('#joinNick').focus()
  updateSource()
}
function updateSource(){
  const text=val('title')
  let label=''
  if(text.startsWith('CF2|')){
    try{
      const origin=serverOrigin(text.split('|')[1])
      label=origin===PUBLIC_SERVICE?'快捷协作 · 公共服务':'自定义服务 · '+origin+'，请核对地址'
    }catch{label='请检查邀请码是否完整'}
  }
  $('#sourceName').textContent=label
}
function decodeQr(image,w,h){
  const ratio=Math.min(1,1200/Math.max(w,h)),canvas=document.createElement('canvas')
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  return jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data
}
async function readPhoto(input){
  const file=input.files[0]
  if(!file)return
  input.value=''
  stopScan();$('#camera').hidden=true
  await busy(async()=>{
    if(file.size>12000000)throw Error('请先裁剪二维码图片')
    const image=await createImageBitmap(file)
    try{acceptCode(decodeQr(image,image.width,image.height))}finally{image.close()}
  })
}
async function startScan(){
  const video=$('#camera')
  if(scanning){stopScan();video.hidden=true;return}
  const session=scanning={}
  error('')
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:720}},audio:false})
    if(session!==scanning||!video.isConnected||!sheet.open){stream.getTracks().forEach(t=>t.stop());return}
    session.stream=stream
    video.hidden=false;video.srcObject=stream
    await video.play()
    const tick=()=>{
      if(session!==scanning)return
      if(!sheet.open||!video.isConnected||document.hidden)return stopScan()
      if(video.videoWidth){
        const code=decodeQr(video,video.videoWidth,video.videoHeight)
        if(code){
          try{acceptCode(code);return}catch(e){error(e.message)}
        }
      }
      session.timer=setTimeout(tick,350)
    }
    tick()
  }catch{
    if(scanning!==session)return
    stopScan();video.hidden=true
    if(sheet.open)error('相机不可用，请允许相机权限、选择图片或粘贴邀请码')
  }
}
moreActions.scan=startScan
moreActions.pickPhoto=()=>{
  stopScan();$('#camera').hidden=true
  if(native?.pickPhoto)native.pickPhoto()
  else $('#photo').click()
}
window.albumResult=async data=>{
  if(!sheet.open||!$('#photo'))return
  if(!data)return error('图片读取失败，请换一张图片或粘贴邀请码')
  await busy(async()=>{
    const img=new Image()
    img.src='data:image/jpeg;base64,'+data
    await img.decode()
    acceptCode(decodeQr(img,img.naturalWidth,img.naturalHeight))
  })
}
document.addEventListener('DOMContentLoaded',()=>{
  sheet.addEventListener('close',stopScan)
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&scanning?.stream){stopScan();if($('#camera'))$('#camera').hidden=true}})
})

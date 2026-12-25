// The demo uses a private frame and a fresh recipe. A visitor's edits and
// undo stack are never assigned to the demo, even when replaying from Settings.
let welcomeVisible=false, demo10=null
const firstVisit=()=>welcomeVisible
function finishWelcome(){
  welcomeVisible=false
  settings.guided10=true
  prefs()
}
function welcomeHero(){
  return `<section class="hero welcome10">
    <img src="${p.src}" alt="">
    <div class="row">${logo} 无限相册 <small>1.0</small></div>
    <h2>从一张照片开始</h2>
    <p>看懂画质，试试调色，保存一份喜欢的版本。</p>
    <div class="row welcomeActions">
      <button data-act="guide:start">用样片体验 ${ic('ArrowRight',16)}</button>
      <button data-act="guide:skip">跳过介绍</button>
    </div>
  </section>`
}
const guideSteps=['看画质','试风格','存副本']
const guideButton=(key,title,kind='second')=>`<button class="${kind}" data-act="guide:${key}">${title}</button>`
async function startGuide(){
  if(pending||batch08||organizing09)return
  const q=pics.find(q=>q.id===sampleInfo[0].sha256)
  if(!q)return
  const session=demo10={q,index:0,power:72,style:0,original:false}
  modal('使用指南',`<div class="tour10 loading10" role="status">正在本机分析「${esc(q.name)}」…</div>`)
  const alive=()=>demo10===session&&$('#dialog').open&&$('.tour10')
  try{
    const [url,raw]=await Promise.all([rpc('original',{id:q.id}),rpc('measure',{id:q.id,box:null})])
    if(!alive())return
    const image=new Image()
    image.src=url
    await image.decode()
    if(!alive())return
    const c=document.createElement('canvas')
    ;[c.width,c.height]=outputSize(image.naturalWidth,image.naturalHeight,1120)
    const ctx=c.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0,c.width,c.height)
    const src=ctx.getImageData(0,0,c.width,c.height)
    c.width=c.height=0
    const sample={id:q.id,scene:'',box:null,opts:defaults(),report:JSON.parse(raw)}
    session.src=src
    session.rating=evaluateQuality(sample)
    const first=rankedLooks(sample,src)[0]?.opts
    session.styles=[...new Set([first?.style||1,3,5,1])].slice(0,3)
    session.style=session.styles[0]
    session.power=first?.power||72
    drawGuide()
  }catch{
    if(alive())$('.tour10').innerHTML='<p>样片暂时无法载入。你可以重新尝试，或直接导入自己的照片。</p>'+guideButton('start','重新尝试')+guideButton('import','导入照片','main')
  }
}
function drawGuide(){
  const s=demo10
  if(!s?.src||!$('#dialog').open||!$('.tour10'))return
  const {rating:a,index:i}=s
  const contents=[
    `<h2>先看原片的技术画质</h2>
      <div class="tourScore"><strong>${a.total??'—'}</strong><span> / 100　${a.grade}</span></div>
      <p>${a.summary}</p>
      <div class="tourAxes">${a.scores.map((v,j)=>`<div><span>${dims[j]}</span><b>${v??'—'}</b><i style="--score:${v||0}%"></i></div>`).join('')}</div>
      <p class="tourNote">缺少依据的维度不扣分。分数只反映画质，你可以按自己的审美选片。</p>`,
    `<h2>试试不同的色调</h2><p>选一种风格，再拖动滑杆改变强度。点照片可对照原图。</p>
      <div class="tourLooks">${s.styles.map(style=>guideButton('style'+style,esc(styles[style][0]),style===s.style?'picked10':'second')).join('')}</div>
      <label class="split" for="tourPower">风格强度<output>${s.power}%</output></label>
      <input id="tourPower" type="range" min="0" max="100" value="${s.power}">
      <p class="tourNote">这里只做预览，样片的现有调整会保留。</p>`,
    `<h2>保留原片，另存成片</h2>
      <p>进入工作台后，点「导出」选择尺寸和格式。JPEG 适合分享，PNG 适合无损保存。</p>
      <div class="tourFacts">${ic('ShieldCheck')}<span>编辑记录保存在本机，导出副本不含原始定位信息。</span>
      ${ic('Trash2')}<span>在首页点「整理照片」可筛选废片，误删后可从「最近删除」恢复。</span>
      ${ic('HardDrive')}<span>在设置里备份编辑记录。请另行保存原片。</span></div>`
  ]
  const panel10=`<div class="tour10"><div class="tourSteps">${guideSteps.map((v,n)=>guideButton('step'+n,'0'+(n+1)+'　'+v,i===n?'picked10':'')).join('')}</div>
    <div class="tourBody"><div class="tourPicture"><button class="tourPhoto" data-act="guide:compare" aria-label="切换原图与风格预览" ${i===0?'disabled':''}><canvas></canvas><span></span></button>
      <div class="split"><span>${esc(s.q.name)}</span><small>内置样片</small></div></div>
      <div class="tourCopy">${contents[i]}</div></div>
    <div class="tourFoot row">${guideButton(i?'prev':'skip',i?'上一步':'跳过介绍','txt')}<span class="fill"></span>
      ${i===2?guideButton('sample','打开样片')+guideButton('import','导入照片','main'):guideButton('next','下一步 '+ic('ArrowRight',15),'main')}</div></div>`
  $('#dialog section').innerHTML=panel10
  $('#dialog').scrollTop=0
  const c=$('.tourPhoto canvas')
  c.width=s.src.width;c.height=s.src.height
  const slider=$('#tourPower')
  if(slider)slider.oninput=()=>{
    s.original=false
    s.power=+slider.value
    $('.tourCopy output').value=s.power+'%'
    if(s.raf)cancelAnimationFrame(s.raf)
    s.raf=requestAnimationFrame(()=>{if(demo10===s)paintGuide()})
  }
  paintGuide()
}
function paintGuide(){
  const s=demo10,c=$('.tourPhoto canvas')
  if(!s||!c)return
  const before=s.original||s.index===0
  const frame=before?s.src:colorPixels(s.src,{...styleDefaults(),style:s.style,power:s.power})
  c.getContext('2d').putImageData(frame,0,0)
  $('.tourPhoto span').textContent=before?'原图':styles[s.style][0]+' · '+s.power+'%'
}
function guideAction(key){
  if(key==='start')return startGuide()
  const s=demo10
  if(['skip','import','sample'].includes(key)){
    if($('#dialog').open)$('#dialog').close()
    if(firstVisit()){
      finishWelcome()
      if(page===0)home()
    }
    if(key==='import')action('import')
    else if(key==='sample'&&s)choose(s.q.id,1)
    return
  }
  if(!s?.src)return
  if(key==='compare'){s.original=!s.original;return paintGuide()}
  s.original=false
  if(key.startsWith('style'))s.style=+key.slice(5)
  else s.index=bound(key.startsWith('step')?+key.slice(4):s.index+(key==='next'?1:-1),0,2)
  drawGuide()
}
$('#dialog').addEventListener('close',()=>{
  if(!demo10||$('#dialog').open)return
  if(demo10.raf)cancelAnimationFrame(demo10.raf)
  demo10=null
  if($('.tour10'))$('#dialog').innerHTML=''
})

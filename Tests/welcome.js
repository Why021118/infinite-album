// Only use a clean temporary catalog.
await ready
const check=(pass,why)=>{if(!pass)throw Error(why)}
const wait=async fn=>{for(let i=0;i<500&&!fn();i++)await new Promise(r=>setTimeout(r,15));check(fn(),'timeout')}
check(firstVisit()&&$('.welcome10'),'first launch')
check(document.title.startsWith('无限相册')&&$('.welcome10').innerText.includes('无限相册'),'app name')
check([1,2,3,5].map(i=>styles[i][1]).join(',')==='hs,lk,cs,lk','classic labels')
const sample=pics[0]
const saved=()=>JSON.stringify([sample.opts,sample.history,sample.future,sample.fav])
const original=saved()
await startGuide()
check($$('.tourAxes b').length===6&&demo10.rating.total>0,'measured axes')
const before=$('.tourPhoto canvas').toDataURL()
action('guide:next')
action('guide:style5')
const slider=$('#tourPower')
slider.value=81
slider.dispatchEvent(new Event('input',{bubbles:true}))
// A hidden WKWebView suspends requestAnimationFrame. Flush that frame in the headless host.
if(document.hidden)paintGuide()
await wait(()=>$('.tourPhoto span').textContent.includes('81%'))
check(before!==$('.tourPhoto canvas').toDataURL(),'adjusted pixels')
action('guide:compare')
check(before===$('.tourPhoto canvas').toDataURL(),'original pixels')
action('guide:next')
check($('.tourFacts')&&original===saved(),'non-destructive')
action('guide:sample')
await wait(()=>page===1&&base&&p.report&&!demo10)
check(!firstVisit()&&saved()===original,'demo exit')
go(0)
action('settings')
check($('.guideSettings'),'replay available')
await startGuide()
action('guide:skip')
await wait(()=>!$('#dialog').open&&!demo10)
check(!$('.welcome10')&&!!$('#heroMeta'),'standard gallery')
await Promise.all([...pendingWrites])
check(!dirty,'preferences saved')
return 'Guide passed: six dimensions, live style, original comparison, non-destructive, sample, replay and skip.'

// Run only with a disposable library. Same suite on the Apple and Chromium hosts.
await ready
const assert = (pass, why) => {
  if (!pass) throw Error(why)
}
const wait = async (fn) => {
  for (let i = 0; i < 500 && !fn(); i++) await new Promise((ok) => setTimeout(ok, 20))
  assert(fn(), 'timeout')
}
const width = 400,
  height = 300
const canvas = document.createElement('canvas')
canvas.width = width
canvas.height = height
const ctx = canvas.getContext('2d')
const raw = ctx.createImageData(width, height)
let seed = 2026
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    const offset = 4 * (y * width + x)
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const l = (x < 200 ? 60 : 145) + (x % 32 < 16 && y > 40 ? 28 : 0) + (seed % 6)
    raw.data.set([l + 35, l, l - 19, 255], offset)
  }
ctx.putImageData(raw, 0, 0)
const value = canvas.toDataURL('image/png').split(',')[1]
const drop = await rpc('drop', { file: 'Test.png', value })
const row = JSON.parse(drop.asset)
assert(!(await rpc('drop', { file: 'Again.png', value })).fresh, 'duplicate')
acceptBatch([row], 0, 0)
await wait(() => base && p.report)
assert(base.width === width && base.height === height, 'dimensions')
p.scene = '街景'
p.box = [0.2, 0.18, 0.56, 0.6]
await measurePhoto(p, true)
const rating = evaluateQuality(p)
assert(rating.count === 6 && Number.isFinite(rating.total), 'score')
const hash = (arr) => arr.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261)
const hashes = styles
  .slice(1)
  .map((_, i) => hash(colorPixels(raw, { ...styleDefaults(), style: i + 1, power: 100 }).data))
assert(new Set(hashes).size === 25, 'distinct looks')
go(2)
await wait(() => base)
action('auto')
change({ ev: 1, denoise: 20, sharp: 25 })
go(3)
await wait(() => base)
assert($$('.folderCard').length === 6, 'folders')
action('lookFolder:3')
action('style:16')
startLooks(-1, 5)
assert(lookRound.options.length === 6, 'shortlist')
voteLook('equal')
action('close')
go(4)
await wait(() => base)
fmt = 'png'
size = 0
await reviewOutput()
assert(review?.file?.w === width && review.after.width === width, 'review')
const file = review.file,
  reviewTone = review.after.p50
await Promise.all([...pendingWrites])
assert(!dirty, 'persistence')
if (innerWidth < 900) {
  canvas.width = 1600
  canvas.height = 1200
  ctx.drawImage(im, 0, 0, 1600, 1200)
  const mid = await rpc('drop', { file: '1600.png', value: canvas.toDataURL().split(',')[1] })
  acceptBatch([JSON.parse(mid.asset)], 0, 0)
  await wait(() => base && p.report && p.w === 1600)
  assert(base.width === 1440, 'compact preview')
  action('inspect')
  assert(!!$('.detailOriginal'), 'original on assessment')
  go(2)
  await wait(() => base)
  action('pixelView')
  renderDetail()
  assert($('#detailTile').style.display === 'block', 'full resolution on mobile')
}
// Fix scene and subject to isolate codec and measurement differences on real JPEGs.
const samples = []
for (const { sha256: id } of sampleInfo) {
  const report = JSON.parse(await rpc('measure', { id, box: [0.2, 0.18, 0.56, 0.6], refresh: true }))
  const { total } = evaluateQuality({ report, scene: '街景' })
  assert(Number.isFinite(total), 'sample score')
  samples.push(total)
}
assert(samples.length === 13, 'samples')
const zq = {
  scene: '人像',
  report: {
    width,
    height,
    spread: 55,
    noise: 1,
    box: [0.2, 0.18, 0.56, 0.6],
    subject: '手选主体',
    p50: 112,
    p95: 206,
    mean: 142,
    regionMean: 95,
    vivid: 41,
  },
}
const portraitPlan = lightProfile(zq, raw).plan
assert(portraitPlan.regions.face && portraitPlan.faceLight > 0, 'portrait detection')
const correction = { ...defaults(), ...portraitPlan, faceTemp: 14, faceSoft: 40, backLight: -18, clarity: 25 }
const regionHash = hash(adjust(raw, correction).data)
assert(regionHash !== hash(raw.data), 'localized processing')
const strengths = rankedLooks(zq, raw).map((r) => r.opts.power)
assert(strengths.length === 5 && strengths.every((n) => n >= 22 && n <= 100), 'adaptive power')
const grade08=neutralPro()
grade08.wb=[.91,1.04,1.18]
grade08.curves[0]=[0,46,125,213,255]
grade08.curves[2]=[0,69,128,181,253]
grade08.hsl[1]=[-9,23,-12]
const professionalHash=hash(adjust(raw,{...correction,pro:grade08}).data)
assert(professionalHash!==regionHash,'professional colour')
assert(fastDetail?.tone,'tone kernel')
const pixels09=new ImageData(321,185)
for(let i=0;i<pixels09.data.length;i++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  pixels09.data[i]=seed>>>24
}
for(const off of [[],['local'],['ev','high','shadow','contrast'],['sat']]){
  const opts={...defaults(),smart:{version:1,off,box:[.1,.2,.31,.43],noise:4,
    tune:{ev:4,shadow:22,high:-12,contrast:6,sat:-16,local:7,sharp:0,denoise:0}}}
  const geo={x:17,y:250,w:480,h:510}
  const expected=smartPixels(pixels09,opts,geo,true)
  const actual=smartPixels(pixels09,opts,geo)
  assert(actual.data.every((v,i)=>v===expected.data[i]),'tone reference')
}
const result = {
  platform,
  professionalHash,
  regionHash,
  strengths,
  samples,
  score: rating.total,
  axes: rating.scores,
  hashes,
  original: row.id,
  exported: file.data.length,
  review: reviewTone,
}
return JSON.stringify(result)

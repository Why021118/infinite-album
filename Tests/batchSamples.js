// Run on a clean TEST library containing the 13 built-in samples.
await ready
if (pics.length !== 13 || !pics.every(q => q.sample)) throw Error('requires sample gallery')
const before = JSON.stringify(pics.map(q => q.opts))
openBatch()
batchAction('all')
const state = batch08
Object.assign(state, {mode:'look', fmt:'jpeg', quality:95, size:0, prefix:'旅行'})
const start = performance.now()
await batchSetup()
await batchRun()
if (records.length !== 13 || !state.jobs.every(row => row.saved)) throw Error('incomplete batch')
if (before !== JSON.stringify(pics.map(q => q.opts))) throw Error('overwrote edits')
return JSON.stringify({
  elapsedMs: Math.round(performance.now()-start),
  results: state.jobs.map(({q,opts})=>[q.name,lookSummary(opts),q.meta.width,q.meta.height])
})

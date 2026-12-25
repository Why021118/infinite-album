// Exercise the shipping decision rule, including unknowns.
const fs = require('node:fs'),
  vm = require('node:vm')
const api = vm.runInNewContext(fs.readFileSync('Sources/UI/report.js', 'utf8') + '\n;({sharpness,facts})', {
  document: { addEventListener() {} },
})
const rows = JSON.parse(fs.readFileSync(0, 'utf8'))
function ranks(a) {
  const sorted = a.map((x, i) => i).sort((i, j) => a[i] - a[j])
  const result = []
  for (let i = 0; i < a.length; ) {
    let j = i + 1
    while (j < a.length && a[sorted[j]] === a[sorted[i]]) j++
    for (let k = i; k < j; k++) result[sorted[k]] = (i + j - 1) / 2 - (a.length - 1) / 2
    i = j
  }
  return result
}
function spearman(x, y) {
  const a = ranks(x),
    b = ranks(y),
    dot = (r, s) => r.reduce((t, v, i) => t + v * s[i], 0)
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b))
}
let summary = { calibration: {}, validation: {} },
  pairs = []
for (const r of rows) {
  const s = r.report,
    score = api.sharpness(s)
  if (r.group === 'external') {
    if (score !== null && s.edge >= 0) pairs.push([s.edge, score, r.grade])
    continue
  }
  if (r.group === 'unrated') continue
  const kind = r.file.split('.').shift().split('_').pop()
  const entry = (summary[r.group][kind] ??= {
    count: 0,
    oldSoft: 0,
    newSoft: 0,
    oldUnknown: 0,
    newUnknown: 0,
  })
  entry.count++
  if (s.edge >= 0 && s.edge < 0.34) entry.oldSoft++
  if (s.edge < 0) entry.oldUnknown++
  let decision = api.facts({ report: s }).vals[0][0]
  if (decision === '偏柔') entry.newSoft++
  if (decision === '待确认') entry.newUnknown++
}
const rank = (p, i) =>
  spearman(
    p.map((v) => v[i]),
    p.map((v) => v[2]),
  )
let seed = 31,
  deltas = []
for (let j = 0; j < 2000; j++) {
  const sub = pairs.map(
    () =>
      pairs[
        Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * pairs.length)
      ],
  )
  deltas.push(rank(sub, 1) - rank(sub, 0))
}
deltas.sort((a, b) => a - b)
summary.BID = {
  count: pairs.length,
  old: rank(pairs, 0),
  current: rank(pairs, 1),
  delta95: [deltas[50], deltas[1949]],
}

// Check boundedness and compare total scores for paired captures.
// These groups label blur only and cannot validate overall aesthetics.
const rubric = { reports: 0, scored: 0, partial: 0, unscored: 0, validation: {} }
const scenes = new Map()
for (const row of rows) {
  const r = api.facts({ report: row.report }).rating
  if (
    r.scores.length !== 6 ||
    [...r.scores, r.total].some((v) => v !== null && (!Number.isInteger(v) || v < 0 || v > 100))
  )
    throw Error(row.file)
  rubric.reports++
  if (r.total === null) rubric.unscored++
  else {
    rubric.scored++
    if (r.count < 6) rubric.partial++
  }
  if (row.group === 'validation') {
    const id = row.file.split('_')[0]
    if (!scenes.has(id)) scenes.set(id, {})
    scenes.get(id)[row.file.split('.')[0].split('_').pop()] = r.total
  }
}
for (const kind of ['F', 'M']) {
  const counts = { sharpHigher: 0, tied: 0, sharpLower: 0, unknown: 0 }
  for (const scene of scenes.values()) {
    const a = scene.S,
      b = scene[kind]
    if (a == null || b == null) counts.unknown++
    else if (a > b) counts.sharpHigher++
    else if (a === b) counts.tied++
    else counts.sharpLower++
  }
  rubric.validation[kind] = counts
}
summary.rubric = rubric

console.log(JSON.stringify(summary, null, 2))

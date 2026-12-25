function sceneRow() {
  const scene = p.scene || lightProfile(p,base)?.scene || p.report?.scene
  return `<div class="editScene split"><select id="editScene" aria-label="修图场景与拍摄意图">
 <option value="">自动 · ${esc(scene && !p.scene ? scene : p.report?.scene || '分析中')}</option>
 ${scenes.map((s) => `<option ${s === p.scene ? 'selected' : ''}>${s}</option>`).join('')}</select>
 <small>${esc(profileFor(scene).guide)}</small></div>`
}
// Anonymous left/right assignment. Neither side includes the user's manual edits.
// One recorded choice per source, kept in local preferences separately from edits.
let study = null
const responses = () => settings.choices043 || {}
function studyStats(votes) {
  const counts = { original: 0, optimized: 0, equal: 0 }
  for (const item of votes) counts[item.vote]++
  return {
    ...counts,
    total: votes.length,
    rate: votes.length ? Math.round((counts.optimized * 100) / votes.length) + '%' : '—',
  }
}
function studyIntro(note = '') {
  study = null
  const votes = Object.values(responses()),
    stats = studyStats(votes)
  const left = (sample) => pics.filter((q) => !!q.sample === sample && !responses()[q.id]).length
  const start = (key, title, n) =>
    `<button class="second" data-act="study:${key}" ${n ? '' : 'disabled'}>${title} · ${n} 张未投票</button>`
  const lines = [...new Set(votes.map((v) => v.scene))]
    .map((scene) => {
      const sub = studyStats(votes.filter((v) => v.scene === scene))
      return `<div class="split"><span>${esc(scene)} · ${sub.total} 张</span><b>${sub.optimized} / ${sub.original} / ${sub.equal}</b></div>`
    })
    .join('')
  modal(
    '偏好盲选',
    `<div class="studyIntro">
 ${note ? `<p class="tip">${esc(note)}</p>` : ''}
 <p class="copy">每组随机展示原图和默认优化版。两边都不加手调与风格。只比较有优化建议的照片，结果保存在本机，不改变编辑。</p>
 <div class="studySummary"><strong>${stats.rate}</strong><div>更喜欢优化版<small>共 ${stats.total} 票 · 无差别也计入总数</small></div></div>
 <div class="summary"><div class="split"><span>优化 / 原图 / 无差别</span><b>${stats.optimized} / ${stats.original} / ${stats.equal}</b></div>${lines}</div>
 <div class="studyStart">${start('samples', '内置样片', left(true))}${start('library', '我的照片', left(false))}</div>
 <p class="copy">每轮最多抽取 20 张。每张仅记录一次。统计反映你的偏好，不参与画质评分。</p>
 ${votes.length ? '<button class="txt" data-act="study:confirm">清除盲选记录…</button>' : ''}
 </div>`,
  )
}
function studyActive(run) {
  return study === run && $('#dialog').open && !!$('.pairStage')
}
async function nextPair(run) {
  run.item = null
  modal('偏好盲选', `<div class="pairStage"><p class="copy">正在本机准备照片…</p></div>`)
  while (run.queue.length) {
    const q = run.queue.shift()
    try {
      const report = JSON.parse(await rpc('measure', { id: q.id, box: q.box, refresh: false }))
      if (!studyActive(run)) return
      const smart = smartPlan({ ...q, report })
      if (!smart) {
        run.unchanged++
        continue
      }
      const image = new Image()
      image.src = await rpc('original', { id: q.id })
      await image.decode()
      if (!studyActive(run)) return
      const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight))
      const w = Math.max(1, Math.round(image.naturalWidth * scale)),
        h = Math.max(1, Math.round(image.naturalHeight * scale))
      const left = crypto.getRandomValues(new Uint8Array(1))[0] % 2 === 0
      const pair = [document.createElement('canvas'), document.createElement('canvas')]
      for (const canvas of pair) {
        canvas.width = w
        canvas.height = h
      }
      const ctx = pair[+left].getContext('2d', { willReadFrequently: true })
      ctx.drawImage(image, 0, 0, w, h)
      const src = ctx.getImageData(0, 0, w, h)
      const after = adjust(src, { ...defaults(), smart })
      if (after.data.every((v, i) => v === src.data[i])) {
        run.unchanged++
        continue
      }
      pair[+!left].getContext('2d', { willReadFrequently: true }).putImageData(after, 0, 0)
      run.item = { id: q.id, left, scene: smart.scene }
      $('.pairStage').innerHTML =
        `<div class="split"><p>哪张更值得留下？</p><small>本轮已选 ${run.count} 张</small></div>
 <div class="pairImages"><div><b>A</b></div><div><b>B</b></div></div>
 <div class="pairFoot"><select id="reason" aria-label="选择原因"><option>原因（可选）</option><option>明暗层次</option><option>色彩自然</option><option>细节质感</option><option>画面氛围</option></select>
 <button class="second" data-act="study:a">更喜欢 A</button><button class="second" data-act="study:equal">无差别</button><button class="second" data-act="study:b">更喜欢 B</button>
 <button class="txt" data-act="study:skip">跳过</button><button class="txt" data-act="study:end">结束并查看</button></div>`
      $$('.pairImages div').forEach((host, i) => host.append(pair[i]))
      return
    } catch {
      if (!studyActive(run)) return
      run.failed++
    }
  }
  if (studyActive(run)) studyAction('end')
}
function studyAction(key) {
  if (key === 'start') return studyIntro()
  if (key === 'confirm')
    return modal(
      '清除本机盲选记录？',
      '<p class="copy">照片及所有编辑会保留。此操作无法撤销。</p><div class="studyStart"><button class="second" data-act="study:start">取消</button><button class="main" data-act="study:clear">确认清除</button></div>',
    )
  if (key === 'clear') {
    delete settings.choices043
    prefs()
    return studyIntro()
  }
  if (key === 'samples' || key === 'library') {
    const queue = pics.filter((q) => !!q.sample === (key === 'samples') && !responses()[q.id])
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[queue[i], queue[j]] = [queue[j], queue[i]]
    }
    study = { queue: queue.slice(0, 20), count: 0, failed: 0, unchanged: 0, skipped: 0 }
    return nextPair(study)
  }
  if (!study) return
  if (key === 'end')
    return studyIntro(
      `本轮记录 ${study.count} 张，未调整 ${study.unchanged} 张，跳过 ${study.skipped} 张，读取失败 ${study.failed} 张。`,
    )
  if (!study.item || !studyActive(study)) return
  if (['a', 'b', 'equal'].includes(key)) {
    const { id, scene, left } = study.item
    const vote = key === 'equal' ? 'equal' : (key === 'a') === left ? 'optimized' : 'original'
    const select = $('#reason')
    settings.choices043 = {
      ...responses(),
      [id]: { scene, vote, reason: select.selectedIndex ? select.value : '', time: Date.now() },
    }
    prefs()
    study.count++
  } else if (key === 'skip') study.skipped++
  else return
  return nextPair(study)
}
$('#dialog').addEventListener('close', () => {
  study = null
  $('.pairStage')?.remove()
})

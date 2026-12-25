await ready
const q = pics.find((q) => q.name.includes('八坂通'))
if (
  !isLook(q.opts) ||
  q.opts.style !== 25 ||
  q.opts.power !== 100 ||
  q.opts.micro !== 100 ||
  !q.opts.skinGuard
)
  throw Error('lost recipe')
if (lookVotes().length !== 2 || !lookVotes().some((r) => r.mode === 2 && r.label === '无差别'))
  throw Error('lost votes')
const unrelated = JSON.stringify(settings.choices043)
choose(q.id, 3)
for (let j = 0; j < 400 && !base; j++) await new Promise((ok) => setTimeout(ok, 20))
action('lookStart:0')
action('lookStats')
action('lookConfirm')
if (lookVotes().length !== 2) throw Error('premature clear')
action('lookClear')
if (lookVotes().length || JSON.stringify(settings.choices043) !== unrelated) throw Error('wrong clear scope')
await Promise.all([...pendingWrites])
return 'Recipe and local preferences restored. Clearing is scoped to style votes.'

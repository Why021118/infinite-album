await ready
if (
  !p.opts.regions?.face ||
  p.opts.faceSoft !== 24 ||
  p.opts.backLight !== -10 ||
  p.scene !== '人像' ||
  settings.taste07 !== false ||
  tasteProfile('人像', p.id).count !== 3
)
  throw Error('0.7 restore')
return '0.7 region snapshot, face and preference settings survived restart.'

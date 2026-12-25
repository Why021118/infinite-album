await ready
if (
  settings.recipes08.length !== 1 ||
  settings.recipes08[0].value.pro.hsl[0][1] !== 28 ||
  !pics.some((q) => q.opts.pro?.curves[0][1] === 52) ||
  records.length !== 4
)
  throw Error('restore advanced')
return 'Reopened professional edits, saved recipe and export log.'

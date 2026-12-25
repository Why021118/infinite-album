await ready
go(1)
for (let i = 0; i < 250 && !(p.report && base); i++) await new Promise((ok) => setTimeout(ok, 30))
if (!p.report || !base) throw Error('Preview failed')
await new Promise((ok) => setTimeout(ok, 200))
return document.querySelector('.scroll').innerText

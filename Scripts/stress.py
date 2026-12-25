"""30 consecutive full-size JPEG saves in a single WKWebView with a disposable catalog."""
import base64
import hashlib
import json
from pathlib import Path
import sqlite3
from statistics import median
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True

root = Path(__file__).resolve().parents[1]
bench = root / 'Tests/Benchmarks'
with_styles = '--styles' in sys.argv[2:]
data = Path(sys.argv[1])
manifest = json.loads((bench/'sources.json').read_text())['aadb']['files']
groups = json.loads((bench/'scenes-120.json').read_text())
fixtures = []
for group in groups.values():
    for name in group[:5]:
        raw = (data/name).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == manifest[name]
        fixtures.append(base64.b64encode(raw).decode('ascii'))
exe = root/'.build/Testing.app/Contents/MacOS/PhotoLocal'
with tempfile.TemporaryDirectory(dir=root/'.build') as folder:
    tmp = Path(folder)
    js = tmp/'stress.js'
    js.write_text('const styleStress='+json.dumps(with_styles)+';\nconst fixtures='+json.dumps(fixtures)+'\n'+(bench/'stress.js').read_text())
    result = subprocess.run([exe, tmp/'Library', js], stdout=subprocess.PIPE, text=True, timeout=620)
    if result.returncode:
        raise RuntimeError(result.stdout[:600]+str(result.returncode))
    if not result.stdout.strip().startswith('['):
        raise RuntimeError(repr((result.stdout[:800],result.returncode)))
    rows = json.loads(result.stdout)
    if with_styles:
        from recipes import LOOKS
        assert set(row["style"] for row in rows) == set(LOOKS)
    originals = list((tmp/'Library/Originals').glob('*/*'))
    assert len(rows) == len(originals) == len(list(tmp.glob('stress-*.jpg'))) == 30
    assert all(hashlib.sha256(p.read_bytes()).hexdigest()==p.stem for p in originals)
    with sqlite3.connect(tmp/'Library/Catalog.sqlite') as db:
        assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
        assert db.execute('select count(*) from exports').fetchone()[0]==30
    for i in range(30):
        dimensions = subprocess.check_output(['sips','-g','pixelWidth','-g','pixelHeight',tmp/f'stress-{i}.jpg'],text=True)
        assert 'pixelWidth: 4000' in dimensions and 'pixelHeight: 3000' in dimensions

def timing(values):
    return dict(median=median(values), max=max(values), p95=sorted(values)[(95*len(values)-1)//100])

summary = {k: timing([row[k] for row in rows]) for k in ['assess','settleMs','warmMs','output']}
summary['preview'] = timing([v for row in rows for v in row['preview']])
print(json.dumps(dict(styles=with_styles, count=len(rows), dimensions=[4000,3000], summary=summary, runs=rows), indent=2))

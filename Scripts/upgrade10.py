"""Exercise a legacy catalog upgrade to 1.0.1 without opening either user's catalog."""
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

old = Path(sys.argv[1]).resolve()
new = Path('.build/Testing.app/Contents/MacOS/PhotoLocal').resolve()
for host in (old,new):
    if host.parents[2].name != 'Testing.app' or b'Missing test script' not in host.read_bytes():
        raise ValueError('Pass the isolated Mac TEST host only')

def snapshot(root):
    with sqlite3.connect((root/'Catalog.sqlite').as_uri()+'?mode=ro',uri=True) as db:
        assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
        rows = {k:db.execute(f'SELECT * FROM {k} ORDER BY rowid').fetchall() for k in
                ['photos','reports','preferences','exports','subjectMaps','trash','checkpoint','discarded']}
    rows['originals'] = sorted((p.name,hashlib.sha256(p.read_bytes()).hexdigest())
                                for p in (root/'Originals').glob('*/*'))
    return rows

def check(host, root, test):
    subprocess.run([host,root,test.resolve()],check=True,timeout=90,stdout=subprocess.DEVNULL)

results = {}
for case in ('large','organizer'):
    with tempfile.TemporaryDirectory(dir='.build') as folder:
        base = Path(folder).resolve()
        source, copy = base/'Old', base/'Migrated'
        check(old,source,Path('Tests',case+'.js'))
        expected = snapshot(source)
        shutil.copytree(source,copy)
        smoke = base/'smoke.js'
        smoke.write_text("""await ready
if(firstVisit() || $('.welcome10') || !pics.some(q=>!q.sample))throw Error('upgrade')
return 'ok'
""")
        check(new,copy,smoke)
        assert snapshot(copy)==expected
        results[case] = dict(unchanged=True,counts={k:len(v) for k,v in expected.items()})
        if case=='organizer':
            check(new,copy,Path('Tests/reopenOrganizer.js'))
            restored = snapshot(copy)
            assert not restored['trash'] and restored['originals']==expected['originals']
            results[case]['restore']=True
print(json.dumps(results,indent=2))

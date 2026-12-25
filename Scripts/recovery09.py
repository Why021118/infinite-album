"""End-to-end failure recovery with isolated user copies and simulated interruption."""
from pathlib import Path
import base64, hashlib, json, sqlite3, subprocess, tempfile, time

host = Path('.build/Testing.app/Contents/MacOS/PhotoLocal')
def run(root, script):
    path = root.parent / 'test.js'
    path.write_text(script)
    start = time.monotonic()
    r = subprocess.run([host, root, path], text=True, capture_output=True, timeout=90)
    assert r.returncode == 0 and r.stdout.strip()=='ok', r.stdout[:400]+r.stderr[:400]
    return round(1000*(time.monotonic()-start))

with tempfile.TemporaryDirectory(dir='.build') as tmp:
    folder = Path(tmp)
    library = folder/'Library'
    ready = "await ready; if (!document.querySelector('.tile')) throw Error('gallery'); return 'ok'"
    startup = run(library, ready)
    src = folder/'external.jpg'
    data = Path('Assets/Samples/PL-001-landscape.jpg').read_bytes()+b'PL-test'
    src.write_bytes(data)
    key = hashlib.sha256(data).hexdigest()
    test = 'const bytes09='+json.dumps(base64.b64encode(data).decode())+';\n'
    run(library, test+Path('Tests/purge09.js').read_text())
    assert src.read_bytes()==(folder/'export.jpg').read_bytes()==data
    original = library/'Originals'/key[:2]/(key+'.jpg')
    assert not original.exists()
    with sqlite3.connect(library/'Catalog.sqlite') as db:
        for table in ('photos','reports','checkpoint','subjectMaps','trash','discarded'):
            assert db.execute('select count(*) from '+table+' where id=?',(key,)).fetchone()[0]==0
        assert db.execute('select count(*) from exports').fetchone()[0]==0
        db.execute("INSERT INTO discarded VALUES(?,'jpg')",(key,))
    # A symlink or different payload must not be deleted, even after a restart.
    original.symlink_to(src.resolve())
    run(library, ready)
    assert original.is_symlink() and src.read_bytes()==data
    original.unlink()
    original.write_bytes(b'other')
    run(library, ready)
    assert original.read_bytes()==b'other'
    original.write_bytes(data)
    warm = run(library, ready)
    assert not original.exists() and src.read_bytes()==(folder/'export.jpg').read_bytes()==data
    print(json.dumps(dict(emptyLibraryLaunchMs=startup, reopenMs=warm, sourceAndExportIntact=True,
                          interruptedPurgeRecovered=True, unexpectedDataProtected=True),indent=2))

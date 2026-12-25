"""Mac TEST target only. Never opens a personal library."""
import hashlib,json,sqlite3,subprocess,tempfile
from pathlib import Path
host=Path('.build/Testing.app/Contents/MacOS/PhotoLocal')
result=[]
for n in (2,100):
    with tempfile.TemporaryDirectory(dir='.build') as tmp:
        path=Path(tmp)
        test=path/'stress.js'
        test.write_text('const count='+str(n)+';\n'+Path('Tests/load09.js').read_text())
        run=subprocess.run([host,path/'Library',test],capture_output=True,text=True,timeout=610)
        if run.returncode:
            raise RuntimeError(run.stdout[:450]+run.stderr[:450])
        data=json.loads(run.stdout)
        originals=list(path.glob('Library/Originals/*/*'))
        copies=sorted(path.glob('无限相册 */*.jpg'))
        assert len(originals)==len(copies)==n
        assert all(hashlib.sha256(p.read_bytes()).hexdigest()==p.stem for p in originals)
        with sqlite3.connect(path/'Library/Catalog.sqlite') as db:
            assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
            assert db.execute('SELECT count(*) from exports').fetchone()[0]==n
        dims=subprocess.check_output(['sips','-g','pixelWidth','-g','pixelHeight',*copies],text=True)
        if n==100:
            assert dims.count('pixelWidth: 960')==dims.count('pixelHeight: 640')==100
        else:
            assert all(k in dims for k in ['pixelWidth: 6000','pixelHeight: 4000','pixelWidth: 8000','pixelHeight: 6000'])
        result.append(data)
print(json.dumps(result,indent=2))

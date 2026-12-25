"""Build the offline x64 Windows zip on any build host with clang wasm support."""
import hashlib
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

runtime = Path(sys.argv[1])
expected = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'
if hashlib.sha256(runtime.read_bytes()).hexdigest()!=expected:
    raise ValueError('Expected electron-v45.8.2-win32-x64.zip from the Electron release')
host = Path('.build/windows')
host.mkdir(parents=True,exist_ok=True)
for name in ['main.cjs','preload.cjs','package.json']:
    shutil.copy2(Path('Sources/Windows')/name,host/name)
shutil.copy2('Assets/Interface/Local.ico',host/'Local.ico')
subprocess.run([sys.executable,'Scripts/package.py',host,'Windows'],check=True)
out = Path('Release/无限相册 1.0.1 Windows x64.zip')
out.parent.mkdir(exist_ok=True)
prefix='无限相册/'
with zipfile.ZipFile(runtime) as src,zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as dst:
    for entry in src.namelist():
        if entry.endswith('/') or entry=='resources/default_app.asar':continue
        name='无限相册.exe' if entry=='electron.exe' else entry
        if entry=='electron.exe':
            branded=Path('.build/无限相册.exe')
            subprocess.run(['node','Scripts/windows-brand.cjs',str(branded)],input=src.read(entry),check=True)
            dst.write(branded,prefix+name)
        else:
            dst.writestr(prefix+name,src.read(entry))
    for name in ['main.cjs','preload.cjs','package.json','index.html','Local.ico']:
        dst.write(host/name,prefix+'resources/app/'+name)
with zipfile.ZipFile(out) as pkg:
    assert not pkg.testzip()
    assert pkg.read(prefix+'无限相册.exe')[:2]==b'MZ'
    assert pkg.read(prefix+'resources/app/index.html')==(host/'index.html').read_bytes()
print(out)

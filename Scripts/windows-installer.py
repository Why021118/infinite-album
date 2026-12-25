"""Build a per-user installer from the verified Windows zip. Use NSIS 3."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

version = json.loads(Path('Sources/Windows/package.json').read_text())['version']
base = Path('Release') / f'无限相册 {version} Windows x64'
compiler = Path(sys.argv[1] if len(sys.argv)>1 else shutil.which('makensis')).resolve()
share = compiler.parent.parent / 'share/nsis'
if share.is_dir():
    os.environ['NSISDIR'] = str(share)
with tempfile.TemporaryDirectory(dir='.build') as folder:
    temp = Path(folder)
    with zipfile.ZipFile(str(base)+'.zip') as z:
        assert z.testzip() is None
        z.extractall(temp)
    root = temp/'无限相册'
    shutil.copy2(root/'resources/app/Local.ico', temp/'Local.ico')
    shutil.copy2('Sources/Windows/setup.nsi', temp)
    # Delete only files we ship. Leave the Electron profile and any user files alone.
    with (temp/'cleanup.nsh').open('w', encoding='utf8') as out:
        for item in sorted(root.rglob('*'),reverse=True):
            name = str(item.relative_to(root)).replace('/', '\\')
            assert not any(c in name for c in '$"*?')
            op = 'RMDir' if item.is_dir() else 'Delete'
            print(f'{op} "$INSTDIR\\{name}"',file=out)
    subprocess.run([compiler, '-V2', '-DVERSION='+version, 'setup.nsi'],cwd=temp,check=True)
    (temp/'PhotoLocal.exe').replace(str(base)+'.exe')

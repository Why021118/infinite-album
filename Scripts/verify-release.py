"""Inspect the assembled Apple, Android and Windows artifacts on the build Mac."""
import hashlib
import os
import tempfile
from pathlib import Path
import plistlib
import subprocess
import zipfile

version = '1.0.1'
release = Path('Release')
base = '无限相册 ' + version
mac = release / (base + '.app')
subprocess.run(['codesign', '--verify', '--deep', '--strict', mac], check=True)
mac_info = plistlib.loads((mac/'Contents/Info.plist').read_bytes())
assert (mac_info['CFBundleShortVersionString'],mac_info['CFBundleVersion'])==(version,'101')
assert (mac/'Contents/Resources/Local.icns').read_bytes()==Path('Assets/Interface/Local.icns').read_bytes()
dmg = release/(base+'.dmg')
subprocess.run(['hdiutil','verify',dmg],check=True,stdout=subprocess.DEVNULL)
with zipfile.ZipFile(release/(base+' macOS arm64.zip')) as z:
    assert z.testzip() is None
    for path in mac.rglob('*'):
        if path.is_file():
            assert z.read(str(path.relative_to(release)))==path.read_bytes()
with zipfile.ZipFile(release/(base+' Xcode.zip')) as z:
    assert z.testzip() is None
    assert f'iPhone {version}/PhotoLocal.xcodeproj/project.pbxproj' in z.namelist()
    for name in z.namelist():
        assert 'xcuserdata' not in name and z.read(name)==(release/name).read_bytes()
shared = (mac / 'Contents/Resources/index.html').read_bytes()
assert shared == (release / ('iPhone ' + version) / 'index.html').read_bytes()
assert shared == Path('.build/Testing.app/Contents/Resources/index.html').read_bytes()
for variant, platform in [('iPhone unsigned', 'iphoneos'), ('iOS Simulator', 'iphonesimulator')]:
    with zipfile.ZipFile(release / f'{base} {variant}.zip') as archive:
        assert archive.testzip() is None
        assert archive.read('PhotoLocal.app/index.html') == shared
        info = plistlib.loads(archive.read('PhotoLocal.app/Info.plist'))
        assert info['DTPlatformName'] == platform
        assert info['CFBundleShortVersionString'] == version
        assert info['CFBundleVersion']=='101' and 'PhotoLocal.app/Assets.car' in archive.namelist()
        assert 'PhotoLocal.app/PhotoLocal' in archive.namelist()
with zipfile.ZipFile(release / (base + '.apk')) as archive:
    assert archive.testzip() is None
    assert b'PLQA' not in archive.read('classes.dex')
    assert 'res/drawable-anydpi-v26/local.xml' in archive.namelist()
    assert 'res/drawable-nodpi-v4/local_mark.png' in archive.namelist()
    page = archive.read('assets/index.html')
    assert page == Path('.build/android/assets/index.html').read_bytes()
setup = release / (base + ' Windows x64.exe')
assert setup.read_bytes()[:2] == b'MZ'
with zipfile.ZipFile(release / (base + ' Windows x64.zip')) as archive:
    assert archive.testzip() is None
    assert archive.read('无限相册/无限相册.exe').startswith(b'MZ')
    for name in ('main.cjs', 'preload.cjs', 'package.json', 'index.html', 'Local.ico'):
        assert archive.read('无限相册/resources/app/' + name) == (Path('.build/windows') / name).read_bytes()
    win = archive.read('无限相册/resources/app/index.html')
    assert b'window.photoPlatform="Android"' in page
    assert page.replace(b'window.photoPlatform="Android"', b'window.photoPlatform="Windows"') == win
    with tempfile.TemporaryDirectory(dir='.build') as temp:
        subprocess.run([os.environ.get('SEVENZIP','7zz'),'x','-o'+temp,setup],
                       check=True, stdout=subprocess.DEVNULL)
        root = Path(temp)
        assert (root/'Uninstall.exe').is_file()
        for item in archive.namelist():
            relative = Path(item).relative_to('无限相册')
            with archive.open(item) as src, (root/relative).open('rb') as dst:
                assert hashlib.file_digest(src,'sha256').digest()==hashlib.file_digest(dst,'sha256').digest(),item
for suffix in ('.dmg',' macOS arm64.zip',' Xcode.zip',' iPhone unsigned.zip',' iOS Simulator.zip',
               '.apk',' Windows x64.exe',' Windows x64.zip'):
    file = release/(base+suffix)
    with file.open('rb') as fp:
        print(hashlib.file_digest(fp,'sha256').hexdigest(), ' ' + file.name)

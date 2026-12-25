"""Build and check a Finder drag-install image. Requires ds-store 1.3.4."""
from pathlib import Path
import plistlib
import subprocess
import tempfile
import zipfile
from ds_store import DSStore

def run(*args):
    subprocess.run(args, check=True)

version = plistlib.loads(Path('Sources/Mac/Info.plist').read_bytes())['CFBundleShortVersionString']
name = '无限相册 ' + version
app = Path('Release', name+'.app')
dmg = Path('Release', name+'.dmg')
archive = Path('Release', name+' macOS arm64.zip')
run('codesign','--verify','--deep','--strict',app)
with tempfile.TemporaryDirectory(dir='.build') as temp:
    root = Path(temp).resolve()
    stage = root/'image'
    stage.mkdir()
    run('ditto',app,stage/'无限相册.app')
    (stage/'Applications').symlink_to('/Applications')
    (stage/'安装说明.txt').write_text(f"""无限相册 {version} · Apple 芯片 · macOS 14 及以上

退出旧版，将 无限相册 拖到「应用程序」，推出磁盘映像后从应用程序打开。
本地构建使用临时签名，未经 Apple 公证。只安装来源可信且校验值一致的副本。
旧版如带版本号，请避免同时打开多个版本。升级前建议备份图库和原片。
首次使用可从旅行样片开始。以后可在侧栏或设置里打开「使用指南」。
""",encoding='utf8')
    with DSStore.open(str(stage/'.DS_Store'),'w+') as ds:
        ds['.']['bwsp'] = dict(ShowStatusBar=False,ShowSidebar=False,ShowPathbar=False,
                                ShowToolbar=False,WindowBounds='{{220, 180}, {620, 340}}')
        ds['.']['vSrn'] = ('long',1)
        ds['.']['icvl'] = ('type',b'icnv')
        ds['.']['icvp'] = dict(viewOptionsVersion=1,backgroundType=0,showIconPreview=True,
                                arrangeBy='none',iconSize=88.0,textSize=13.0,labelOnBottom=True)
        ds['无限相册.app']['Iloc'] = (137,108)
        ds['Applications']['Iloc'] = (483,108)
        ds['安装说明.txt']['Iloc'] = (310,235)
    run('diskutil','image','create','from','--format','ULFO','--volumeName',name,stage,root/'install.dmg')
    (root/'install.dmg').replace(dmg)
    run('hdiutil','verify',dmg)
    mount = root/'mounted'
    mount.mkdir()
    run('hdiutil','attach','-nobrowse','-readonly','-mountpoint',mount,dmg)
    try:
        assert (mount/'Applications').readlink()==Path('/Applications')
        run('ditto',mount/'无限相册.app',root/'无限相册.app')
        run('codesign','--verify','--deep','--strict',root/'无限相册.app')
        run('diff','-qr',app,root/'无限相册.app')
    finally:
        run('hdiutil','detach',mount)
    # Mark non-ASCII names as UTF-8 so non-Apple readers can locate the bundle.
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for item in sorted(app.rglob('*')):
            if item.is_symlink():
                raise ValueError('Unexpected symlink in app')
            z.write(item,item.relative_to(app.parent))
    run('ditto','-x','-k',archive,root/'zip')
    run('codesign','--verify','--deep','--strict',root/'zip'/app.name)
    run('diff','-qr',app,root/'zip'/app.name)

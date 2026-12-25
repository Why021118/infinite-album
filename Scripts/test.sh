#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
Scripts/build.sh test
clang++ -ISources/Core -std=c++17 Tests/metrics.cpp .build/Metrics.o -o .build/metrics-test
.build/metrics-test
swiftc -swift-version 6 -import-objc-header Sources/Core/Metrics.h Sources/Apple/Analysis.swift Tests/metadata.swift .build/Metrics.o -lc++ -o .build/metadata-test
.build/metadata-test
sandbox=$(mktemp -d "$PWD/.build/test.XXXXXXXX")
trap 'rm -rf "$sandbox"' EXIT
for test in welcome reopenWelcome; do
 .build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Welcome" "$PWD/Tests/$test.js"
done
for test in integration reopen review smart local reopenLocal detail study stability color styles reopenStyles folders; do
 .build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Library" "$PWD/Tests/$test.js"
done
.build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Large" "$PWD/Tests/large.js"
for test in intelligence reopenIntelligence; do
 .build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Intelligence" "$PWD/Tests/$test.js"
done
for test in organizer reopenOrganizer; do
 .build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Organized" "$PWD/Tests/$test.js"
done
archive=("$sandbox"/无限相册\ 备份\ *)
.build/Testing.app/Contents/MacOS/PhotoLocal "${archive[0]}" "$PWD/Tests/reopenOrganizer.js"
for test in advanced reopenAdvanced; do
 .build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Advanced" "$PWD/Tests/$test.js"
done
.build/Testing.app/Contents/MacOS/PhotoLocal "$sandbox/Portable" "$PWD/Tests/portable.js"
python3 - "$sandbox" <<'PY'
from pathlib import Path
import hashlib,sys,sqlite3
root=Path(sys.argv[1])
remaining=list((root/'Organized/Originals').glob('*/*'))
assert len(remaining)==2 and all(hashlib.sha256(p.read_bytes()).hexdigest()==p.stem for p in remaining)
with sqlite3.connect(root/'Organized/Catalog.sqlite') as db:
    assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
    assert db.execute('select count(*) from discarded').fetchone()[0]==0
archive=next(root.glob('无限相册 备份 *'))
assert sorted(p.name for p in remaining)==sorted(p.name for p in (archive/'Originals').glob('*/*'))
copies=list(p for p in root.glob('无限相册 */*') if not p.parent.name.startswith('无限相册 备份 '))
assert len(copies)==4 and len({p.parent for p in copies})==3
assert sorted(p.name[:11] for p in copies if p.suffix=='.png')==['Trip_08-001','Trip_08-002','Trip_08-003']
for p in copies:
    raw=p.read_bytes()
    if p.suffix=='.png':
        assert raw.startswith(b'\x89PNG') and max(int.from_bytes(raw[i:i+4],'big') for i in (16,20))==800
    else:
        assert p.suffix=='.jpg' and raw[:2]==b'\xff\xd8'
files=list((root/'Library/Originals').glob('*/*'))
assert len(files)==2 and all(hashlib.sha256(p.read_bytes()).hexdigest()==p.stem for p in files)
with sqlite3.connect(root/'Library/Catalog.sqlite') as db:
    assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert db.execute('select count(*) from exports').fetchone()[0]==2
    assert db.execute('select count(*) from reports').fetchone()[0]>=14
assert not (root/'cancel.png').exists()
assert (root/'test.png').read_bytes()[:4]==b'\x89PNG'
assert (root/'test.jpg').read_bytes()[:2]==b'\xff\xd8'
print('Original checksums, SQLite integrity and both output formats passed.')
PY
sips -g pixelWidth -g pixelHeight "$sandbox/test.png" "$sandbox/test.jpg"

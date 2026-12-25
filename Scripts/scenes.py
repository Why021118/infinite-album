"""Replay the fixed, scene-stratified research sample inside the shipping WebKit pipeline."""
import base64
import collections
import hashlib
import json
from pathlib import Path
from statistics import mean
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1]).resolve()
test = root / ".build/Testing.app/Contents/MacOS/PhotoLocal"
bench = root / "Tests/Benchmarks"
manifest = json.loads((bench/"sources.json").read_text())["aadb"]["files"]
groups = json.loads((bench/"scenes-120.json").read_text())
if '--holdout' in sys.argv[2:]:
    used = {manifest[n] for names in groups.values() for n in names}
    unseen = {sha: n for n, sha in manifest.items() if sha not in used}
    groups = {'independent': [unseen[sha] for sha in sorted(unseen)[120:240]]}
items = [(n, g) for g, names in groups.items() for n in names]
assert len({manifest[n] for n, _ in items}) == len(items) == 120
body = (bench/"scenes.js").read_text()
body = "const diagnose=" + json.dumps("--diagnose" in sys.argv) + ";\n" + body
rows = []
with tempfile.TemporaryDirectory(dir=root/".build") as sandbox:
    tmp = Path(sandbox)
    for start in range(0, len(items), 10):
        cases = []
        for name, group in items[start:start+10]:
            data = (folder/name).read_bytes()
            if hashlib.sha256(data).hexdigest() != manifest[name]:
                raise ValueError(name)
            cases.append([name, base64.b64encode(data).decode("ascii"), group])
        js = tmp/"test.js"
        js.write_text("const cases="+json.dumps(cases)+"\n"+body)
        r = subprocess.run([test, tmp/"Library", js], capture_output=True, text=True, timeout=120)
        if r.returncode:
            raise RuntimeError(r.stdout[:600]+r.stderr[:600])
        rows.extend(json.loads(r.stdout))
        print("Measured", len(rows), file=sys.stderr)
assert [x["name"] for x in rows] == [n for n, _ in items]

if '--diagnose' in sys.argv:
    print(json.dumps([r for r in rows if r.get('variants')], ensure_ascii=False))
    sys.exit(0)

def summary(data):
    active = [r for r in data if r["active"]]
    def deltas(i):
        changes = [r["right"][i]-r["left"][i] for r in active
                   if r["right"][i] is not None and r["left"][i] is not None]
        return dict(pairs=len(changes), mean=round(mean(changes), 3) if changes else None,
                    up=sum(c>0 for c in changes), same=changes.count(0), down=sum(c<0 for c in changes))
    return dict(count=len(data), active=len(active), regions=dict(collections.Counter(k for row in data for k in row["zones"])), changedLabels=None if "--holdout" in sys.argv else sum(r["group"]!=r["scene"] for r in data),
                overOnePercent=[sum(r["difference"][i]>.01 for r in data) for i in range(3)],
                appearance=deltas(0), technical=deltas(1))
print(json.dumps({"all": summary(rows), "groups": {g: summary([r for r in rows if r["group"]==g])
                   for g in groups}}, indent=2, ensure_ascii=False))

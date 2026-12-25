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
    groups = {'independent': [unseen[sha] for sha in sorted(unseen)[:120]]}
items = [(n, g) for g, names in groups.items() for n in names]
assert len({manifest[n] for n, _ in items}) == len(items) == 120
body = (bench/"looks.js").read_text()
adaptive = '--adaptive' in sys.argv
body = "const adaptive=" + json.dumps(adaptive) + ";\n" + body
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


def summary(data):
    def stats(key):
        columns = list(zip(*(r["checks"][key] for r in data)))
        return dict(overOnePercent=[sum(v>.01 for v in c) for c in columns[:3]],
                    mean=[round(mean(c),5) for c in columns],
                    worst=[round(max(c),5) for c in columns[:3]])
    powers = [r['power'] for r in data if r.get('power')]
    return dict(count=len(data), powers=collections.Counter(powers), suggestions=collections.Counter(r["style"] for r in data),
                checks={key: stats(key) for key in rows[0]["checks"]})
print(json.dumps(dict(metrics=["new Y>=249","new Y<=6","new RGB channel at 255","delta Y","mean absolute RGB delta"],
                      all=summary(rows),groups={g:summary([r for r in rows if r["group"]==g]) for g in groups}),
                 ensure_ascii=False, indent=2))

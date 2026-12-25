"""Render identical inputs in WebKit with the two original rule sets, without writing user data."""
import base64
import collections
import hashlib
import json
from pathlib import Path
from statistics import median, mean
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
folder = Path(sys.argv[1]).resolve()
test = root / ".build/Testing.app/Contents/MacOS/PhotoLocal"
manifest = json.loads((root/"Tests/Benchmarks/sources.json").read_text())["audit"]["files"]

def previous(name):
    return subprocess.check_output(["git", "show", "v0.3.5:Sources/UI/"+name], cwd=root, text=True)

ui = previous("ui.js")
old = ui[ui.index("function adjust("):ui.index("function thumbs(")]
prefix = "const baseline=(()=>{"+previous("report.js")+"\nreturn q=>facts(q).tune})()\n"
prefix += "const legacyRender=("+old.strip()+")\n"
body = (root/"Tests/Benchmarks/optimize.js").read_text()
rows = []
with tempfile.TemporaryDirectory(dir=root/".build") as sandbox:
    tmp = Path(sandbox)
    for start in range(0,len(manifest),20):
        cases=[]
        for name in list(manifest)[start:start+20]:
            data = (folder/name).read_bytes()
            if hashlib.sha256(data).hexdigest()!=manifest[name]:
                raise ValueError(name)
            cases.append([name,base64.b64encode(data).decode("ascii")])
        js = tmp/"test.js"
        js.write_text(prefix+"const cases="+json.dumps(cases)+"\n"+body)
        r = subprocess.run([test,tmp/"Library",js],capture_output=True,text=True,timeout=120)
        if r.returncode:
            raise RuntimeError(r.stdout[:600]+r.stderr[:600])
        rows.extend(json.loads(r.stdout))
        print("Measured",len(rows), file=sys.stderr)
assert [x["name"] for x in rows]==list(manifest)
def summary(key):
    values = [r[key] for r in rows]
    dark = [r[key] for r in rows if r["dark"]]
    return dict(active=sum(r["active" if key=="after" else "oldActive"] for r in rows),
                overOnePercent=[sum(v[i]>.01 for v in values) for i in range(3)],
                avgPercentage=[round(100*mean(v[i] for v in values),4) for i in range(3)],
                darkCount=len(dark),medianDarkLift=round(median(v[3] for v in dark),3),
                meanAbsoluteLumaChange=round(mean(v[4] for v in values),3))
print(json.dumps(dict(count=len(rows),before=summary("before"),after=summary("after"),
     modules=collections.Counter(k for r in rows for k in r["items"])),indent=2))

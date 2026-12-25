"""Bundle a self-contained WebKit view and verify every packaged sample."""
import base64
import hashlib
import subprocess
import json
from pathlib import Path
import shutil
import sys

sys.dont_write_bytecode = True
from palette import compile_tables

out = Path(sys.argv[1])
ui = Path("Sources/UI")
assets = Path("Assets/Interface")
samples = Path("Assets/Samples")
manifest = (samples / "manifest.json").read_text()
rows = json.loads(manifest)
assert len({r["sha256"] for r in rows}) == len(rows)
for row in rows:
    assert hashlib.sha256((samples / row["file"]).read_bytes()).hexdigest() == row["sha256"]
target = out / "Samples"
if target.exists():
    shutil.rmtree(target)
shutil.copytree(samples, target)
script = "const icons=" + (assets / "Icons.json").read_text()
script += ",logo=" + json.dumps((assets / "logo.svg").read_text())
script += ",sampleInfo=" + manifest + ";\n"
# The freestanding detail and color kernels share memory and a stack
# supplied by WebKit. Neither depends on a native runtime.
kernel = subprocess.check_output([
    "clang", "-target", "wasm32", "-O3", "-ffp-contract=off", "-nostdlib",
    "-c", "Sources/Core/Detail.c", "-o", "-"
])
script += "const kernelBytes=" + json.dumps(base64.b64encode(kernel).decode("ascii")) + ";\n"
script += "const palette=" + json.dumps(compile_tables()) + ";\n"
if len(sys.argv)>2:
    platform = sys.argv[2]
    assert platform in ("Android","Windows","Offline")
    module = subprocess.check_output(["clang++","-target","wasm32","-std=c++17","-O3","-ffp-contract=off","-nostdlib","-c","Sources/Core/Metrics.cpp","-o","-"])
    script += "window.photoPlatform="+json.dumps(platform)+";const metricBytes="+json.dumps(base64.b64encode(module).decode('ascii'))+";\n"
    script += "const sampleData="+json.dumps([base64.b64encode((samples / row["file"]).read_bytes()).decode('ascii') for row in rows])+";\n"
    script += (ui/"portable.js").read_text()+"\n"
    shutil.rmtree(target)
for part in ["ui", "welcome", "organizer", "pro", "batch", "regions", "taste", "styles", "lookRank", "lookStudy", "library", "report", "smart", "local", "detail", "study", "render", "review"]:
    script += (ui / (part + ".js")).read_text() + "\n"
script += "const ready=boot();\n"
html = (ui / "ui.html").read_text().replace("/*LICENSE*/", (assets / "Lucide-LICENSE.txt").read_text())
html = html.replace("/*CSS*/", (ui / "ui.css").read_text() + (ui / "mobile.css").read_text() + (ui / "studio.css").read_text() + (ui / "organizer.css").read_text() + (ui / "welcome.css").read_text()).replace("/*SCRIPT*/", script)
(out / "index.html").write_text(html)

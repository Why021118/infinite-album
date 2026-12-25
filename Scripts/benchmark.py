"""Offline validation. Accept an external folder containing the two evaluation datasets."""
from pathlib import Path
from subprocess import run
import hashlib
import csv
import sys
import json

root = Path(__file__).resolve().parents[1]
ds = Path(sys.argv[1]).resolve()
out = root / ".build/benchmark"
out.mkdir(parents=True, exist_ok=True)
with (root / "Tests/Benchmarks/manifest.csv").open() as f:
    rows = list(csv.DictReader(f))
files = {f.name: f for f in ds.rglob("*") if f.suffix.lower() in [".jpg", ".jpeg"]}
for row in rows:
    file = files[row["file"]]
    if hashlib.sha256(file.read_bytes()).hexdigest() != row["sha256"]:
        raise ValueError(f"Hash mismatch for {file.name}")
labels = next(ds.rglob("bid_test_all.txt"))
grades = {line.split()[0].split("/")[-1]:float(line.split()[1]) for line in labels.read_text().splitlines()}
if any((r["file"] in grades) != (r["group"]=="external") for r in rows):
    raise ValueError("Unexpected BID labels")
groups = {}
for r in rows:
    if r["dataset"] == "kwentar":
        fields = Path(r["file"]).stem.split("_")
        split, kinds = groups.setdefault(fields[0], (r["group"],set()))
        assert split == r["group"], "Scene overlaps calibration and test"
        kinds.add(fields[-1])
assert len(groups)==120 and all(classes==set("FSM") for split, classes in groups.values())
run(["clang++","-std=c++17","-O3","-c","Sources/Core/Metrics.cpp","-o",out/"metrics.o"],cwd=root,check=True)
run(["swiftc","-swift-version","6","-O","-import-objc-header","Sources/Core/Metrics.h",
     "Sources/Apple/Analysis.swift","Tests/Benchmark.swift",out/"metrics.o","-lc++","-o",out/"benchmark"],cwd=root,check=True)
# The old edge response remains in the current measurement. This keeps the selection
# of the subject, pixel decoding and capture orientation identical between versions.
with (out/"metrics.tsv").open("w") as f:
    run([out/"benchmark"]+[files[r["file"]] for r in rows],check=True,stdout=f,cwd=root)
reports={name:json.loads(text) for name,text in (line.split("\t",1) for line in (out/"metrics.tsv").read_text().splitlines())}
data=[dict(**r,report=reports[r["file"]],grade=grades.get(r["file"])) for r in rows]
run(["node","Tests/Benchmarks/score.cjs"],cwd=root,input=json.dumps(data),text=True,check=True)

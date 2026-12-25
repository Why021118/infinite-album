"""Recompute measurements and statistics without network access. Run from the project root."""
import csv
import hashlib
import json
from pathlib import Path
from subprocess import run
import sys

root = Path(__file__).resolve().parents[1]
ds = Path(sys.argv[1]).resolve()
out = root / '.build/validation'
out.mkdir(parents=True, exist_ok=True)
mode = sys.argv[2] if len(sys.argv) > 2 else 'both'
if mode not in ('both', 'koniq', 'aadb','audit'):
    raise ValueError('Select both, koniq, aadb or audit')
manifest = json.loads((root / 'Tests/Benchmarks/sources.json').read_text())
def check(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError('Checksum mismatch for ' + path.name)
run(['clang++', '-std=c++17','-O3','-c','Sources/Core/Metrics.cpp','-o',out/'metrics.o'],cwd=root,check=True)
run(['swiftc','-swift-version','6','-O','-import-objc-header','Sources/Core/Metrics.h',
     'Sources/Apple/Analysis.swift','Tests/Benchmark.swift',out/'metrics.o','-lc++','-o',out/'benchmark'],cwd=root,check=True)
rows = []
seen = set()
for dataset, item in manifest.items():
    if mode not in ('both',dataset):
        continue
    labels = ds/item['labels']
    check(labels,item['sha256'])
    if dataset != 'aadb':
        ref = {r['image_name']:(r['set'],float(r['MOS'])) for r in csv.DictReader(labels.open())}
    else:
        ref = {k:('newtest',float(v)) for k,v in (line.split() for line in labels.read_text().splitlines())}
    files = []
    for name, sha in item['files'].items():
        path = ds/dataset/name
        check(path,sha)
        if sha in seen:
            raise ValueError('Duplicate ' + name)
        seen.add(sha)
        if name in ref:
            files.append(path)
    with (out/(dataset+'.tsv')).open('w') as stream:
        for i in range(0,len(files),150):
            run([out/'benchmark',*files[i:i+150]],stdout=stream,check=True,cwd=root)
    reports = {k:json.loads(v) for k,v in (line.split('\t',1) for line in (out/(dataset+'.tsv')).read_text().splitlines())}
    if set(reports) != {p.name for p in files}:
        raise ValueError('Incomplete benchmark')
    for name, report in reports.items():
        group,score = ref[name]
        if dataset == 'audit':
            group = 'audit'
        rows.append(dict(file=name, dataset=dataset, group=group, mos=score, report=report))
run(['node','Tests/Benchmarks/validate.cjs'],cwd=root,input=json.dumps(rows),text=True,check=True)

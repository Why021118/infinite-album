"""Check JSON emitted by Tests/portable.js and Tests/large.js on four test hosts."""
import json
from pathlib import Path
import sys

folder = Path(sys.argv[1])
hosts = {
    'macOS': ('final', 'final', 'macOS arm64'),
    'iOS': ('cat', 'cat-large', 'UIKit on Mac Catalyst arm64'),
    'Android': ('robot', 'android-large', 'Android 15 emulator arm64'),
    'Windows': ('electron', 'electron-large', 'Windows app code in Electron 45.8.2 on macOS arm64'),
}

def result(log, prefix):
    raw = (folder / (log + '.log')).read_text()
    return json.JSONDecoder().raw_decode(raw[raw.index(prefix):])[0]

samples = json.loads(Path('Assets/Samples/manifest.json').read_text())
runs = []
for platform, (test, large, host) in hosts.items():
    run = result(test, '{"platform":')
    assert run['platform'] == platform
    assert len(run['samples']) == len(samples) == 13
    assert len(set(run['hashes'])) == 25
    run['host'] = host
    run['large'] = result(large, '{"openMs":')
    assert run['large']['size'] == [4000, 3000]
    runs.append(run)
for key in ['axes', 'score', 'hashes', 'review', 'regionHash', 'professionalHash', 'strengths']:
    assert all(row[key] == runs[0][key] for row in runs), key
spans = [max(s)-min(s) for s in zip(*(r['samples'] for r in runs))]
print(json.dumps(dict(version='1.0.1', scene='街景', box=[.2,.18,.56,.6],
    files=[s['file'] for s in samples], spans=spans, runs=runs), indent=2, ensure_ascii=False))

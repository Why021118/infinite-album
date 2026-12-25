#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B Scripts/ios.py
for sdk in iphoneos iphonesimulator; do
  name="iPhone unsigned"
  dest="generic/platform=iOS"
  if [[ "$sdk" == iphonesimulator ]]; then
    name="iOS Simulator"
    dest="generic/platform=iOS Simulator"
  fi
  xcodebuild -project 'Release/iPhone 1.0.1/PhotoLocal.xcodeproj' -scheme PhotoLocal \
    -configuration Release -destination "$dest" -derivedDataPath "$PWD/.build/iOS" \
    ARCHS=arm64 CODE_SIGNING_ALLOWED=NO build
  app=".build/iOS/Build/Products/Release-$sdk/PhotoLocal.app"
  cmp "$app/index.html" "Release/iPhone 1.0.1/index.html"
  ditto -c -k --norsrc --keepParent "$app" "Release/无限相册 1.0.1 $name.zip"
done
# The project archive can be moved to a Mac with signing credentials.
python3 - <<'PY'
from pathlib import Path
import zipfile
root = Path("Release/iPhone 1.0.1")
with zipfile.ZipFile("Release/无限相册 1.0.1 Xcode.zip","w",zipfile.ZIP_DEFLATED) as z:
    for path in sorted(root.rglob("*")):
        if path.is_file() and not any(x.startswith(".") or x == "xcuserdata" for x in path.parts):
            z.write(path,path.relative_to(root.parent))
PY

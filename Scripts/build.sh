#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build Release
MODE="${1:-release}"
FLAGS=(-O)
APP="Release/无限相册 1.0.1.app"
if [[ "$MODE" = test ]]; then FLAGS=(-D TEST); APP=".build/Testing.app"; fi
D="$APP/Contents"
mkdir -p "$D/MacOS" "$D/Resources"
cp Sources/Mac/Info.plist "$D/"
cp Assets/Interface/Local.icns "$D/Resources/"
python3 Scripts/package.py "$D/Resources"
clang++ -target arm64-apple-macos14.0 -Wall -Wextra -std=c++17 -O3 -c Sources/Core/Metrics.cpp -o .build/Metrics.o
swiftc -swift-version 6 -target arm64-apple-macos14.0 "${FLAGS[@]}" -import-objc-header Sources/Core/Metrics.h Sources/Apple/*.swift Sources/Mac/*.swift .build/Metrics.o -lc++ -o "$D/MacOS/PhotoLocal"
codesign --force --sign - "$APP"
codesign --verify --deep --strict "$APP"
echo "Built $APP"

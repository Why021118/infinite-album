#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${JAVA_HOME:?Set JAVA_HOME}" "${ANDROID_HOME:?Set ANDROID_HOME}" "${PHOTO_KEY:?Set a private keystore path outside the repository}"
export PATH="$JAVA_HOME/bin:$PATH"
bt="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
jar="${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"
dst="$PWD/.build/android"
pkg="${PHOTO_APK:-$PWD/Release/无限相册 1.0.1.apk}"
mkdir -p "$dst"/{classes,dex,res/drawable,assets} Release
if [[ -d "$dst/classes/local" ]]; then find "$dst/classes/local" -name '*.class' -delete;fi
python3 -B Scripts/package.py "$dst/assets" Android
cp -R Sources/Android/res/. "$dst/res/"
mkdir -p "$dst/res/drawable-nodpi"
cp Assets/Interface/Local-foreground.png "$dst/res/drawable-nodpi/local_mark.png"
"$bt/aapt2" compile --dir "$dst/res" -o "$dst/compiled.zip"
"$bt/aapt2" link -I "$jar" --manifest Sources/Android/AndroidManifest.xml -A "$dst/assets" -o "$dst/base.apk" "$dst/compiled.zip"
javac --release 8 -cp "$jar" -d "$dst/classes" "${PHOTO_ACTIVITY:-Sources/Android/Studio.java}"
"$bt/d8" --lib "$jar" --min-api 28 --output "$dst/dex" "$dst/classes"/local/photolocal/studio/*.class
(cd "$dst/dex" && zip -q -j "$dst/base.apk" classes*.dex)
"$bt/zipalign" -f 4 "$dst/base.apk" "$dst/aligned.apk"
if [[ ! -f "$PHOTO_KEY" ]];then
  umask 077
  mkdir -p "$(dirname "$PHOTO_KEY")"
  openssl rand -hex 20 > "$PHOTO_KEY.pass"
  keytool -genkeypair -keystore "$PHOTO_KEY" -storepass:file "$PHOTO_KEY.pass" -keyalg RSA -keysize 3072 -validity 10000 -alias local -dname "CN=无限相册 Development"
fi
"$bt/apksigner" sign --ks "$PHOTO_KEY" --ks-pass "file:$PHOTO_KEY.pass" --out "$pkg" "$dst/aligned.apk"
"$bt/apksigner" verify --verbose "$pkg"
if [[ -e "$pkg.idsig" ]];then mv "$pkg.idsig" "$dst/signature.idsig";fi

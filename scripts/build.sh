#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/pack.py
if [ -x "$PWD/.tools/java/Contents/Home/bin/javac" ]; then export JAVA_HOME="$PWD/.tools/java/Contents/Home"; fi
export PATH="${JAVA_HOME:-/usr}/bin:$PATH"
sdk="${ANDROID_HOME:-$PWD/.tools/sdk}"
bt="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
if [ -x .tools/buildsdk/android-15/aapt2 ]; then bt="$PWD/.tools/buildsdk/android-15"; fi
if [ -f .tools/platform/android-35/android.jar ]; then jar="$PWD/.tools/platform/android-35/android.jar"; fi
output="$PWD/一页清单.apk"
mkdir -p build
tmp=$(mktemp -d "$PWD/build/apk.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{gen,classes,dex}
"$bt/aapt2" compile --dir android/res -o "$tmp/res.zip"
"$bt/aapt2" link -I "$jar" --manifest android/AndroidManifest.xml -A www -A licenses --java "$tmp/gen" -o "$tmp/base.apk" "$tmp/res.zip"
javac -encoding UTF-8 --release 8 -classpath "$jar" -d "$tmp/classes" android/src/cn/yiye/list/*.java "$tmp/gen/cn/yiye/list/R.java"
"$bt/d8" --release --min-api 26 --lib "$jar" --output "$tmp/dex" "$tmp/classes/cn/yiye/list/"*.class
(cd "$tmp/dex" && zip -q "$tmp/base.apk" classes.dex)
"$bt/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
keys="$PWD/.signing"
umask 077
mkdir -p "$keys"
if [ ! -f "$keys/yiye.p12" ]; then
  openssl rand -hex 24 > "$keys/password"
  keytool -genkeypair -keystore "$keys/yiye.p12" -storetype PKCS12 -storepass:file "$keys/password" -alias yiye -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Yiye Local'
fi
"$bt/apksigner" sign --ks "$keys/yiye.p12" --ks-pass "file:$keys/password" --v4-signing-enabled false --out "$tmp/signed.apk" "$tmp/aligned.apk"
"$bt/apksigner" verify --verbose "$tmp/signed.apk"
"$bt/zipalign" -c 4 "$tmp/signed.apk"
mv "$tmp/signed.apk" "$output"
chmod 644 "$output"
ls -lh "$output"

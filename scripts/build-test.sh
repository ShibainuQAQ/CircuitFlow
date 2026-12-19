#!/bin/bash
set -eu
export JAVA_HOME="$PWD/.tools/java/Contents/Home"
export PATH="$JAVA_HOME/bin:$PWD/.tools/buildsdk/android-15:$PATH"
jar="$PWD/.tools/platform/android-35/android.jar"
mkdir -p build/tests
aapt2 link -I "$jar" --manifest tests/android/AndroidManifest.xml -o build/tests/base.apk
javac --release 8 -classpath "$jar" -d build/tests tests/android/Check.java
d8 --release --min-api 26 --lib "$jar" --output build/tests build/tests/cn/yiye/tests/*.class
(cd build/tests && zip -q base.apk classes.dex)
zipalign -f 4 build/tests/base.apk build/tests/aligned.apk
apksigner sign --ks .signing/yiye.p12 --ks-pass file:.signing/password --out build/tests/test.apk build/tests/aligned.apk

#!/usr/bin/env bash
# Build the signed «ရွှေမြန်မာ» Android APK (WebView client for the game server).
# Requirements: Java 17 (javac/keytool) and an Android SDK with
# build-tools 34 + platform android-34. Point ANDROID_SDK at your SDK,
# e.g. ANDROID_SDK=$HOME/Android/Sdk ./build-apk.sh
set -euo pipefail
cd "$(dirname "$0")"
PROJECT_DIR="$(cd .. && pwd)"
APP_DIR="$PWD/app"
BUILD_DIR="$PWD/build"
OUTPUT_APK="$PROJECT_DIR/shwe-myanmar.apk"
KEYSTORE="$PWD/shwe-myanmar.keystore"
KEY_ALIAS="shwemyanmar"
# Dev signing key password. Change it (and keep the keystore safe):
# future APK updates must be signed with the same keystore.
KEY_PASS="${KEY_PASS:-shwemyanmar}"

ANDROID_SDK="${ANDROID_SDK:-${ANDROID_HOME:-}}"
for candidate in "$ANDROID_SDK" "$HOME/Android/Sdk" "$HOME/workspace/flash-pro/sdk" \
    "/opt/android-sdk" "/usr/lib/android-sdk"; do
  if [ -n "$candidate" ] && [ -d "$candidate/build-tools-34" ]; then
    ANDROID_SDK="$candidate"
    break
  fi
  if [ -n "$candidate" ] && [ -d "$candidate/build-tools" ]; then
    ANDROID_SDK="$candidate"
    break
  fi
done
if [ -d "$ANDROID_SDK/build-tools-34" ]; then
  BUILD_TOOLS="$ANDROID_SDK/build-tools-34"
else
  BUILD_TOOLS="$(ls -d "$ANDROID_SDK"/build-tools/*/ | sort -V | tail -1)"
fi
if [ -f "$ANDROID_SDK/android-34/android.jar" ]; then
  ANDROID_JAR="$ANDROID_SDK/android-34/android.jar"
else
  ANDROID_JAR="$(ls "$ANDROID_SDK"/platforms/*/android.jar | sort -V | tail -1)"
fi
echo "SDK: $ANDROID_SDK"
echo "Build tools: $BUILD_TOOLS"
echo "android.jar: $ANDROID_JAR"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/assets"

# Bundle the web game client as APK assets.
cp "$PROJECT_DIR/public/index.html" "$PROJECT_DIR/public/style.css" \
   "$PROJECT_DIR/public/game.js" "$BUILD_DIR/assets/"

# Generate a simple gold launcher icon if missing (e.g. fresh GitHub clone,
# where the binary PNG is not stored in the repository).
if [ ! -f "$APP_DIR/res/drawable/ic_launcher.png" ]; then
  mkdir -p "$APP_DIR/res/drawable"
  python3 - "$APP_DIR/res/drawable/ic_launcher.png" <<'PYEOF'
import struct, sys, zlib
w = h = 192
raw = b''.join(b'\x00' + bytes((212, 175, 55, 255)) * w for _ in range(h))
def chunk(t, d):
    return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = (b'\x89PNG\r\n\x1a\n'
       + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
       + chunk(b'IDAT', zlib.compress(raw))
       + chunk(b'IEND', b''))
open(sys.argv[1], 'wb').write(png)
PYEOF
fi

# Compile resources and link the base APK.
"$BUILD_TOOLS/aapt2" compile --dir "$APP_DIR/res" -o "$BUILD_DIR/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP_DIR/AndroidManifest.xml" \
  -A "$BUILD_DIR/assets" \
  "$BUILD_DIR/res.zip"

# Compile Java and dex it.
find "$APP_DIR/src" -name '*.java' > "$BUILD_DIR/sources.txt"
javac -encoding UTF-8 -source 17 -target 17 -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" @"$BUILD_DIR/sources.txt"
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 24 \
  --output "$BUILD_DIR/dex" $(find "$BUILD_DIR/classes" -name '*.class')

# Add classes.dex, align, sign.
cp "$BUILD_DIR/base.apk" "$BUILD_DIR/withdex.apk"
(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/withdex.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$BUILD_DIR/withdex.apk" "$BUILD_DIR/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  echo "Generating signing keystore: $KEYSTORE (back this file up!)"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KEY_PASS" -keypass "$KEY_PASS" \
    -dname "CN=Shwe Myanmar, O=Shwe Myanmar, C=MM"
fi
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" --key-pass "pass:$KEY_PASS" \
  --out "$OUTPUT_APK" "$BUILD_DIR/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUTPUT_APK" | head -5
echo "APK built: $OUTPUT_APK"
ls -lh "$OUTPUT_APK"

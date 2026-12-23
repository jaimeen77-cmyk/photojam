#!/bin/bash
# 켜져 있는 에뮬레이터에서 앱이 새 버전을 찾아 받고 설치까지 되는지 확인한다.
# 사용법: test-update.sh 지금버전.apk 새버전.apk 새버전
# 지금버전.apk는 -PupdateUrl=http://10.0.2.2:8099 로 만든 시험용 빌드여야 한다.
set -euo pipefail
OLD=$1 NEW=$2 VERSION=$3 APP=kr.photojam.app
WORK=$(mktemp -d)
finish() { code=$?; [ $code = 0 ] || { adb exec-out screencap -p > "${SHOTS:-$WORK}/fail.png" || true; adb logcat -d | grep -iE "photojam|Capacitor|FATAL|chromium" | tail -60 || true; }; kill "$SERVER" 2>/dev/null || true; exit $code; }
SERVER=
trap finish EXIT

mkdir -p "$WORK/www/latest/download" "$WORK/www/download/v$VERSION"
cp "$NEW" "$WORK/www/download/v$VERSION/photojam-$VERSION.apk"
"$(dirname "$0")/release-info.sh" "$NEW" "$VERSION" > "$WORK/www/latest/download/android.json"
python3 -m http.server 8099 -d "$WORK/www" & SERVER=$!

# 화면에서 글자가 정규식과 맞는 단추를 찾아 누른다
tap() {
  for _ in $(seq 60); do
    adb exec-out uiautomator dump /dev/tty 2>/dev/null > "$WORK/ui.xml" || true
    at=$(python3 - "$WORK/ui.xml" "$1" <<'PY'
import re, sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf8', errors='replace').read()):
    t = re.search(r' text="([^"]*)"', n); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    if t and b and re.fullmatch(sys.argv[2], t[1], re.I):
        x1, y1, x2, y2 = map(int, b.groups()); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
)
    if [ -n "$at" ]; then echo "누름: $1 ($at)"; adb shell input tap $at; return; fi
    sleep 2
  done
  echo "화면에서 찾지 못함: $1"; adb shell dumpsys window | grep mCurrentFocus; cat "$WORK/ui.xml"; return 1
}

# 느린 가상 기기에서 "응답하지 않음" 창이 앱을 가리지 않게 한다
adb shell settings put global hide_error_dialogs 1
adb install -r "$OLD"
adb shell appops set $APP REQUEST_INSTALL_PACKAGES allow
adb shell am start -W -n $APP/.MainActivity
tap '업데이트'
tap 'update|install|업데이트|설치'
for _ in $(seq 60); do
  now=$(adb shell dumpsys package $APP | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r')
  [ "$now" = "$VERSION" ] && { echo "업데이트 확인 완료: $now"; exit 0; }
  sleep 2
done
echo "업데이트되지 않음: $now"; exit 1

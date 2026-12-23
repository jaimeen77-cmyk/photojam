#!/bin/bash
# 켜져 있는 에뮬레이터에서 앱이 새 버전을 찾아 브라우저로 받게 하는지, 그 파일이 덮어 설치되는지 확인한다.
# 사용법: test-update.sh 지금버전.apk 새버전.apk 새버전
# 지금버전.apk는 -PupdateUrl=http://10.0.2.2:8099 로 만든 시험용 빌드여야 한다.
set -euo pipefail
OLD=$1 NEW=$2 VERSION=$3 APP=kr.photojam.app
WORK=$(mktemp -d)
finish() { code=$?; [ $code = 0 ] || { adb exec-out screencap -p > "${SHOTS:-$WORK}/fail.png" || true; echo "== 앱이 죽은 기록"; adb logcat -d -b crash | tail -40; echo "== 화면이 바뀐 기록"; adb logcat -d -b events | grep -E "am_(crash|anr|proc_died|kill)|wm_(create|on_paused|on_stop|finish|set_resumed)" | grep -iE "photojam|launcher|installer" | tail -40 || true; }; kill "$SERVER" 2>/dev/null || true; exit $code; }
SERVER=
trap finish EXIT

mkdir -p "$WORK/www/latest/download" "$WORK/www/download/v$VERSION"
cp "$NEW" "$WORK/www/download/v$VERSION/photojam-$VERSION.apk"
"$(dirname "$0")/release-info.sh" "$NEW" "$VERSION" > "$WORK/www/latest/download/android.json"
python3 -m http.server 8099 -d "$WORK/www" 2> "$WORK/server.log" & SERVER=$!

# 앱 화면에서 글자가 같은 단추를 찾아 누른다
tap() {
  for _ in $(seq 60); do
    adb exec-out uiautomator dump /dev/tty 2>/dev/null > "$WORK/ui.xml" || true
    at=$(python3 - "$WORK/ui.xml" "$1" $APP <<'PY'
import re, sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf8', errors='replace').read()):
    t = re.search(r' text="([^"]*)"', n); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    if t and b and f'package="{sys.argv[3]}"' in n and t[1] == sys.argv[2]:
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
"$(dirname "$0")/wait-home.sh"
adb install -r "$OLD"
if adb shell dumpsys package $APP | grep REQUEST_INSTALL_PACKAGES; then echo "앱에 다른 앱을 설치하는 권한이 있음"; exit 1; fi
adb shell am start -W -n $APP/.MainActivity
tap '업데이트'
for _ in $(seq 30); do grep -q "GET /download/v$VERSION/photojam-$VERSION.apk" "$WORK/server.log" && break; sleep 2; done
grep "GET /download/v$VERSION/photojam-$VERSION.apk" "$WORK/server.log" || { echo "브라우저가 새 버전을 받으러 오지 않음"; cat "$WORK/server.log"; exit 1; }
# 받은 파일을 누르는 일은 사람이 하므로, 여기서는 같은 파일이 덮어 설치되는지만 본다
adb install -r "$NEW"
now=$(adb shell dumpsys package $APP | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r')
[ "$now" = "$VERSION" ] || { echo "업데이트되지 않음: $now"; exit 1; }
echo "업데이트 확인 완료: $now"

#!/bin/bash
# 켜져 있는 에뮬레이터에서 앱이 새 버전을 찾아 받고 설치까지 되는지 확인한다.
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
python3 -m http.server 8099 -d "$WORK/www" & SERVER=$!

# 화면에서 글자가 정규식과 맞는 단추를 찾아 누른다. 사용법: tap app|system 정규식
# 받는 동안에도 앱에 "업데이트" 글자가 남아 있으므로 설치 화면(system)의 단추와 가려야 한다
tap() {
  for _ in $(seq 60); do
    adb exec-out uiautomator dump /dev/tty 2>/dev/null > "$WORK/ui.xml" || true
    at=$(python3 - "$WORK/ui.xml" "$2" "$1" $APP <<'PY'
import re, sys
for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf8', errors='replace').read()):
    t = re.search(r' text="([^"]*)"', n); b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    mine = f'package="{sys.argv[4]}"' in n
    if t and b and mine == (sys.argv[3] == 'app') and re.fullmatch(sys.argv[2], t[1], re.I):
        x1, y1, x2, y2 = map(int, b.groups()); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
)
    if [ -n "$at" ]; then echo "누름: $1 $2 ($at)"; adb shell input tap $at; return; fi
    sleep 2
  done
  echo "화면에서 찾지 못함: $1 $2"; adb shell dumpsys window | grep mCurrentFocus; cat "$WORK/ui.xml"; return 1
}

# 느린 가상 기기에서 "응답하지 않음" 창이 앱을 가리지 않게 한다
adb shell settings put global hide_error_dialogs 1
# 켜진 직후에는 홈 화면이 늦게 떠서 앱을 덮을 수 있다. 홈 화면이 떠서 자리 잡을 때까지 기다린다
seen=0
for _ in $(seq 60); do
  if adb shell dumpsys window | grep mCurrentFocus | grep -q launcher; then seen=$((seen + 1)); else seen=0; fi
  [ $seen -ge 8 ] && break
  sleep 2
done
adb install -r "$OLD"
adb shell appops set $APP REQUEST_INSTALL_PACKAGES allow
adb shell am start -W -n $APP/.MainActivity
tap app '업데이트'
tap system 'update|install|업데이트|설치'
for _ in $(seq 60); do
  now=$(adb shell dumpsys package $APP | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r')
  [ "$now" = "$VERSION" ] && { echo "업데이트 확인 완료: $now"; exit 0; }
  sleep 2
done
echo "업데이트되지 않음: $now"; exit 1

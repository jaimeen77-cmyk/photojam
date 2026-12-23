#!/bin/bash
# 가상 기기가 켜진 직후에는 홈 화면이 늦게 떠서 앱을 덮을 수 있다. 홈 화면이 떠서 자리 잡을 때까지 기다린다
seen=0
for _ in $(seq 60); do
  if adb shell dumpsys window | grep mCurrentFocus | grep -q launcher; then seen=$((seen + 1)); else seen=0; fi
  [ $seen -ge 8 ] && exit 0
  sleep 2
done
echo "홈 화면이 자리 잡지 않음: $(adb shell dumpsys window | grep mCurrentFocus)"

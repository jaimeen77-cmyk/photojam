#!/bin/sh
# 앱이 새 버전을 알아보는 android.json을 만든다. 사용법: release-info.sh 파일.apk 버전
set -e
CODE=$(echo "$2" | awk -F. '{ print $1 * 10000 + $2 * 100 + $3 }')
printf '{"version":"%s","versionCode":%s,"size":%s,"sha256":"%s"}\n' "$2" "$CODE" "$(wc -c < "$1" | tr -d ' ')" "$(sha256sum "$1" | cut -d' ' -f1)"

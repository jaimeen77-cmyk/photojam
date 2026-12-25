#!/bin/bash
# 앱을 GitHub의 깨끗한 기계에 깔아 앞 버전과 비교한다(.github/workflows/compare.yml). gh로 로그인되어 있어야 한다.
#   bash scripts/compare.sh start synology|apk|windows|all            공개된 최신 버전
#   bash scripts/compare.sh start synology|apk|windows|all 0.6.64     공개된 그 버전
#   bash scripts/compare.sh start synology|apk|windows|all 브랜치     배포 전의 앱(브랜치나 커밋)
#   bash scripts/compare.sh wait 번호      끝날 때까지 9분까지만 기다린다. 덜 끝났으면 75로 끝나니 다시 부른다
#   bash scripts/compare.sh released     지금 공개된 세 앱의 버전과 받는 주소
#   bash scripts/compare.sh report 번호    단계마다의 결과, 성능, 오류, 기록과 화면 사진의 자리
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=jaimeen77-cmyk/photojam cmd=${1:-} arg=${2:-} what=${3:-}
state() { gh api "repos/$REPO/actions/runs/$arg" --jq '.status + " " + (.conclusion // "")'; }
case $cmd in
  start)
    [[ $arg =~ ^(synology|apk|windows|all)$ ]] || { echo "synology, apk, windows, all 가운데 하나" >&2; exit 2; }
    id=$(date +%s)$RANDOM version= ref=
    if [[ $what =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]]; then version=$what; else ref=$what; fi
    gh api -X POST "repos/$REPO/actions/workflows/compare.yml/dispatches" -f ref="$(gh api "repos/$REPO" --jq .default_branch)" \
      -f "inputs[target]=$arg" -f "inputs[version]=$version" -f "inputs[ref]=$ref" -f "inputs[id]=$id" > /dev/null
    for _ in $(seq 20); do
      sleep 3
      run=$(gh api "repos/$REPO/actions/workflows/compare.yml/runs?per_page=20" --jq ".workflow_runs[] | select(.display_title | endswith(\"$id\")) | .id")
      [ -z "$run" ] || { echo "실행 번호 $run"; echo "https://github.com/$REPO/actions/runs/$run"; exit 0; }
    done
    echo "시작한 실행을 찾지 못했어요. 표시: $id" >&2; exit 1 ;;
  wait)
    for _ in $(seq 18); do s=$(state); [[ $s == completed* ]] && { echo "$s"; exit 0; }; sleep 30; done
    echo "아직 도는 중: $s"; exit 75 ;;
  released)
    rel=https://github.com/jaimeen77-cmyk/photojam-release/releases/download
    v=$(curl -fsSL https://raw.githubusercontent.com/jaimeen77-cmyk/photojam-release/main/synology.json | jq -r '.packages[0].version' | cut -d- -f1)
    a=$(curl -fsSL "$rel/v$v/android.json" | jq -r .version); w=$(curl -fsSL "$rel/v$v/latest.yml" | sed -n 's/^version: //p')
    echo "윈도우 $w $rel/v$v/photojam-setup-$v.exe"; echo "안드로이드 $a $rel/v$v/photojam-$v.apk"; echo "시놀로지 $v $rel/v$v/photojam-nas-$v.spk"
    for f in "photojam-setup-$v.exe" "photojam-$v.apk" "photojam-nas-$v.spk"; do curl -fsSIL -o /dev/null "$rel/v$v/$f" || { echo "받을 수 없음: $f"; exit 1; }; done ;;
  report)
    out=$(mktemp -d); state
    gh api "repos/$REPO/actions/runs/$arg/jobs?per_page=100" > "$out/jobs.json"
    jq -r '.jobs[] | "\n== \(.name): \(.conclusion // .status)", (.steps[]? | select(.name | test("^(Post|Set up|Complete|Run actions)") | not) | select(.conclusion != "skipped") | "  \(.conclusion // .status)\t\(.name)")' "$out/jobs.json"
    while IFS=$'\t' read -r job name result; do
      echo; echo "== $name 기록: $out/$name.txt"
      gh api "repos/$REPO/actions/jobs/$job/logs" > "$out/$name.raw" || { echo "기록을 읽지 못했어요"; continue; }
      node scripts/verify-shots.js save "$out/$name" < "$out/$name.raw"
      grep -v '@그림@' "$out/$name.raw" > "$out/$name.txt"
      sed 's/^[^ ]*Z //' "$out/$name.txt" | grep -E '^(성능 |권한이 앞|설치됨|내보낸 사진의|검증할 앱|비교할 앞)|확인 완료' | grep -v '||' | cut -c1-300 | awk '!seen[$0]++' || true
      if [ "$result" != success ]; then echo "-- 오류"; grep -nE '##\[error\]|Error:|찾지 못함|느려짐' "$out/$name.txt" | cut -c1-600 | tail -30 || true; fi
    done < <(jq -r '.jobs[] | select(.conclusion != "skipped" and .status == "completed") | [.id, (.name | gsub("[ /]+"; "-")), .conclusion] | @tsv' "$out/jobs.json") ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac

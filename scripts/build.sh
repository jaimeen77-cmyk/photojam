#!/bin/sh
# web/ 소스를 실행할 수 있는 형태로 모은다.
#   app: 안드로이드 앱용(www/). 인터넷 없이 열리도록 앱 안의 글꼴을 쓴다.
#   desktop: PC 앱용(desktop/www/). 내용은 app과 같다.
#   web: 웹용(dist-web/).
set -e
cd "$(dirname "$0")/.."
case "$1" in app) OUT=www ;; desktop) OUT=desktop/www ;; web) OUT=dist-web ;; *) echo "사용법: build.sh app|desktop|web" >&2; exit 1 ;; esac
rm -rf "./$OUT"
cp -R web "$OUT"
cp node_modules/@colorhythm/libraw-wasm/dist/libraw.wasm "$OUT/vendor/"
mkdir -p "$OUT/vendor/ort" "$OUT/vendor/models"
for f in ort.webgpu.min.mjs ort-wasm-simd-threaded.asyncify.mjs ort-wasm-simd-threaded.asyncify.wasm; do cp "node_modules/onnxruntime-web/dist/$f" "$OUT/vendor/ort/"; done
cp models/*.onnx "$OUT/vendor/models/"
npx esbuild src/raw-worker.js --bundle --format=iife --external:module \
  --define:import.meta.url=self.location.href --outfile="$OUT/raw-worker.js" --log-level=warning
npx esbuild src/gif-worker.js --bundle --format=iife --outfile="$OUT/gif-worker.js" --log-level=warning
# 제목 옆에 작게 보이는 버전. 설치 파일과 같은 desktop/package.json에서 읽는다
V=$(node -p 'require("./desktop/package.json").version')
sed -i.bak "s#<h1>포토잼<small></small></h1>#<h1>포토잼<small>$V</small></h1>#" "$OUT/index.html"
rm "$OUT/index.html.bak"
grep -q "<small>$V</small></h1>" "$OUT/index.html" || { echo "제목 옆에 버전을 넣지 못했어요" >&2; exit 1; }
if [ "$OUT" != dist-web ]; then
  cp assets/jua-logo.woff2 "$OUT/"
  sed -i.bak '/fonts.googleapis.com/d' "$OUT/index.html"; rm "$OUT/index.html.bak"
  { echo '@font-face{font-family:Jua;src:url(jua-logo.woff2) format("woff2")}'; cat web/style.css; } > "$OUT/style.css"
fi

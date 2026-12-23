#!/bin/sh
# web/ 소스를 실행할 수 있는 형태로 모은다.
#   app: 안드로이드 앱용(www/). 인터넷 없이 열리도록 앱 안의 글꼴을 쓴다.
#   desktop: PC 앱용(desktop/www/). 내용은 app과 같다.
#   web: 웹용(dist-web/).
#   nas: 시놀로지에 까는 웹 버전용(dist-nas/). 패키지로 묶는 일은 build-spk.sh가 한다.
set -e
cd "$(dirname "$0")/.."
case "$1" in app) OUT=www ;; desktop) OUT=desktop/www ;; web) OUT=dist-web ;; nas) OUT=dist-nas ;; *) echo "사용법: build.sh app|desktop|web|nas" >&2; exit 1 ;; esac
rm -rf "./$OUT"
cp -R web "$OUT"
cp node_modules/@colorhythm/libraw-wasm/dist/libraw.wasm "$OUT/vendor/"
mkdir -p "$OUT/vendor/ort" "$OUT/vendor/models"
for f in ort.webgpu.min.mjs ort-wasm-simd-threaded.asyncify.mjs ort-wasm-simd-threaded.asyncify.wasm; do cp "node_modules/onnxruntime-web/dist/$f" "$OUT/vendor/ort/"; done
cp models/*.onnx "$OUT/vendor/models/"
npx esbuild src/raw-worker.js --bundle --format=iife --external:module \
  --define:import.meta.url=self.location.href --outfile="$OUT/raw-worker.js" --log-level=warning
if [ "$OUT" != dist-web ]; then
  cp assets/jua-logo.woff2 "$OUT/"
  sed '/fonts.googleapis.com/d' web/index.html > "$OUT/index.html"
  { echo '@font-face{font-family:Jua;src:url(jua-logo.woff2) format("woff2")}'; cat web/style.css; } > "$OUT/style.css"
fi
if [ "$OUT" = dist-nas ]; then
  # data-nas: 화면이 자기가 깔린 시놀로지에 연결한다(web/nas-web.js)
  sed -i.bak 's/<html lang="ko">/<html lang="ko" data-nas="web">/' "$OUT/index.html"
  # DSM의 웹 서버가 .mjs를 스크립트로 알려 주지 않으면 브라우저가 거절하므로 .js로 바꾼다
  for f in "$OUT"/vendor/ort/*.mjs; do mv "$f" "${f%.mjs}.js"; done
  sed -i.bak -e 's/ort\.webgpu\.min\.mjs/ort.webgpu.min.js/' \
    -e "s#^ort.env.wasm.wasmPaths=.*#ort.env.wasm.wasmPaths=Object.fromEntries([['mjs','js'],['wasm','wasm']].map(([k,x])=>[k,new URL('./vendor/ort/ort-wasm-simd-threaded.asyncify.'+x,import.meta.url).href]));#" "$OUT/ai-worker.js"
  grep -q 'data-nas="web"' "$OUT/index.html" && grep -q "'mjs','js'" "$OUT/ai-worker.js" || { echo "웹 버전에 맞게 바꾸지 못했어요" >&2; exit 1; }
  rm -f "$OUT"/*.bak
fi

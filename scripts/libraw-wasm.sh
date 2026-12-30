#!/bin/sh
# web/vendor/libraw.wasm과 src/libraw/glue.mjs를 만든다. Emscripten 4.0.15의 emcc, em++가 필요하다(emsdk install 4.0.15).
# LibRaw는 정식 버전보다 앞선 커밋이다. 2026년 11월 스냅샷부터 니콘 HE/HE*와 2025년 이후 기종이 들어 있다. 새 정식 버전이 나오면 REV를 바꾼다
set -e
cd "$(dirname "$0")/.."; HERE=$PWD
REV=${LIBRAW_REV:-b2065d21f2fa40c732d7b2eccb04ddf097366659}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git init -q "$T"; git -C "$T" fetch -q --depth 1 https://github.com/LibRaw/LibRaw "$REV"; git -C "$T" checkout -q FETCH_HEAD
cp src/libraw/api.cpp "$T/src/photojam_api.cpp"; cd "$T"
F="-O3 -I. -w -fexceptions -DLIBRAW_NOTHREADS -DUSE_X3FTOOLS"
# LibRaw의 Makefile이 고른 파일만 쓴다
SRC=$(sed -n 's/^object\/[a-z0-9_]*\.o: *\(src\/[^ ]*\.cpp\).*/\1/p' Makefile.dist | sort -u)
[ "$(echo "$SRC" | wc -l)" -gt 60 ] || { echo "LibRaw의 파일 목록을 읽지 못했어요" >&2; exit 1; }
echo "$SRC src/photojam_api.cpp" | tr ' ' '\n' | xargs -P "$(nproc)" -I{} sh -c 'em++ -c $0 "$1" -o "$(echo "$1" | tr / _).o"' "$F" {}
em++ -O3 -fexceptions -o glue.mjs *.o -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,worker,node -s FILESYSTEM=0 -s ALLOW_MEMORY_GROWTH=1 -s MAXIMUM_MEMORY=4GB -s STACK_SIZE=1MB -s EXPORTED_RUNTIME_METHODS=HEAPU8 \
  -s EXPORTED_FUNCTIONS=_malloc,_free,_libraw_open_buffer,_libraw_unpack,_libraw_dcraw_process,_libraw_dcraw_make_mem_image,_libraw_dcraw_clear_mem,_libraw_close,_libraw_strerror,_libraw_version,_libraw_cameraCount,_libraw_cameraList,_libraw_COLOR,_libraw_get_color_maximum,_libraw_get_cam_mul,_libraw_get_rgb_cam,_pj_new,_pj_name,_pj_size,_pj_raw,_pj_xyz,_pj_black,_pj_setup
mv glue.wasm "$HERE/web/vendor/libraw.wasm"; mv glue.mjs "$HERE/src/libraw/glue.mjs"; ls -l "$HERE/web/vendor/libraw.wasm" "$HERE/src/libraw/glue.mjs"

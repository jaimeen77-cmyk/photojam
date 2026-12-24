#!/bin/sh
# web/vendor/h264.wasm을 만든다. clang과 wasm-ld(lld)가 필요하다. 압축기는 minih264(CC0), 이어 주는 코드는 src/h264.c
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
curl -fsSL https://raw.githubusercontent.com/lieff/minih264/5d2b0058143ae225a7eb9664bba1f7324ab4a098/minih264e.h -o "$T/minih264e.h"
# 표준 라이브러리 없이 만들므로, 쓰는 것만 선언한 머리글을 준다
echo '#define assert(x) ((void)0)' > "$T/assert.h"; : > "$T/stdio.h"
printf '#include <stddef.h>\nvoid*memcpy(void*,const void*,size_t);void*memset(void*,int,size_t);void*memmove(void*,const void*,size_t);\n' > "$T/string.h"
clang --target=wasm32 -O3 -msimd128 -mbulk-memory -fno-strict-aliasing -nostdlib -ffreestanding -w -I"$T" -DH264E_MAX_THREADS=0 -DH264E_SVC_API=0 \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -Wl,-z,stack-size=1048576 -o web/vendor/h264.wasm src/h264.c
ls -l web/vendor/h264.wasm

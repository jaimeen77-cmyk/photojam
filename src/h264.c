// 영상 만들기(web/make-video.js)의 H.264 압축기. minih264(CC0)를 웹어셈블리로 만든다. 만드는 법은 scripts/h264-wasm.sh
// 브라우저의 WebCodecs는 http로 연 시놀로지 웹에서 쓸 수 없어서, 어디서나 같은 결과가 나오게 직접 넣었다
#include <stddef.h>
#include <stdint.h>
#define MINIH264_IMPLEMENTATION
#include "minih264e.h"
#define API(n) __attribute__((export_name(#n)))

void *memcpy(void *d, const void *s, size_t n) { __builtin_memcpy(d, s, n); return d; }
void *memset(void *d, int v, size_t n) { __builtin_memset(d, v, n); return d; }
void *memmove(void *d, const void *s, size_t n) { __builtin_memmove(d, s, n); return d; }

extern unsigned char __heap_base;
static uint32_t top;
static void *take(uint32_t n) { // 작업자를 끝낼 때 한꺼번에 없어지므로 돌려주지 않는다
    uint32_t at = (top + 63) & ~63u, need = (at + n + 65535) >> 16, now = __builtin_wasm_memory_size(0);
    if (need > now && __builtin_wasm_memory_grow(0, need - now) == (size_t)-1) return 0;
    top = at + n; return (void *)at;
}
static H264E_persist_t *enc; static H264E_scratch_t *scratch; static H264E_io_yuv_t yuv;
static unsigned char *rgba, *out; static int W, H, S, T, size;

// w, h는 짝수. RGBA를 써 넣을 자리를 돌려준다. 0이면 메모리가 모자란 것이다
API(start) unsigned char *start(int w, int h) {
    H264E_create_param_t c; int a, b; memset(&c, 0, sizeof c); c.width = w; c.height = h; c.const_input_flag = 1; c.vbv_size_bytes = 0;
    top = (uint32_t)&__heap_base; W = w; H = h; S = (w + 15) & ~15; T = (h + 15) & ~15;
    if (H264E_sizeof(&c, &a, &b)) return 0;
    enc = take(a); scratch = take(b); rgba = take(w * h * 4); yuv.yuv[0] = take(S * T); yuv.yuv[1] = take(S * T / 4); yuv.yuv[2] = take(S * T / 4);
    if (!enc || !scratch || !rgba || !yuv.yuv[0] || !yuv.yuv[1] || !yuv.yuv[2]) return 0;
    memset(enc, 0, a); yuv.stride[0] = S; yuv.stride[1] = yuv.stride[2] = S / 2;
    return H264E_init(enc, &c) ? 0 : rgba;
}
// RGBA → YUV 4:2:0 (BT.709, 16~235)
static void convert(void) {
    for (int y = 0; y < T; y++) { const uint8_t *restrict p = rgba + (y < H ? y : H - 1) * W * 4; uint8_t *restrict o = yuv.yuv[0] + y * S;
        for (int x = 0; x < W; x++) o[x] = (11966 * p[x * 4] + 40254 * p[x * 4 + 1] + 4064 * p[x * 4 + 2] + (16 << 16) + 32768) >> 16;
        for (int x = W; x < S; x++) o[x] = o[W - 1]; }
    for (int y = 0; y < T / 2; y++) { int r = y < H / 2 ? y : H / 2 - 1; const uint8_t *restrict p = rgba + r * 2 * W * 4, *restrict q = p + W * 4; uint8_t *restrict u = yuv.yuv[1] + y * S / 2, *restrict v = yuv.yuv[2] + y * S / 2;
        for (int x = 0; x < W / 2; x++) { int i = x * 8, R = p[i] + p[i + 4] + q[i] + q[i + 4], G = p[i + 1] + p[i + 5] + q[i + 1] + q[i + 5], B = p[i + 2] + p[i + 6] + q[i + 2] + q[i + 6];
            u[x] = (-6596 * R - 22189 * G + 28784 * B + (512 << 16) + 131072) >> 18; v[x] = (28784 * R - 26145 * G - 2639 * B + (512 << 16) + 131072) >> 18; }
        for (int x = W / 2; x < S / 2; x++) { u[x] = u[W / 2 - 1]; v[x] = v[W / 2 - 1]; } }
}
// 써 넣은 그림 한 장을 압축한다. key: 여기서부터 재생할 수 있는 그림, fresh: 앞 그림과 다른지. 결과의 자리를 돌려주고 크기는 length()
API(frame) unsigned char *frame(int key, int qp, int speed, int fresh) {
    H264E_run_param_t r; memset(&r, 0, sizeof r); r.encode_speed = speed; r.frame_type = key ? H264E_FRAME_TYPE_KEY : H264E_FRAME_TYPE_P; r.qp_min = r.qp_max = qp;
    if (fresh) convert();
    size = 0; return H264E_encode(enc, scratch, &r, &yuv, &out, &size) ? 0 : out;
}
API(length) int length(void) { return size; }

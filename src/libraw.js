// LibRaw(web/vendor/libraw.wasm)를 부르는 얇은 층. 만드는 방법은 scripts/libraw-wasm.sh, 부르는 함수는 src/libraw/api.cpp
import create from "./libraw/glue.mjs";
let M;
const text = p => { let s = ""; for (const h = M.HEAPU8; h[p]; p++) s += String.fromCharCode(h[p]); return s; };
const ok = code => { if (code) throw new Error(text(M._libraw_strerror(code) >>> 0) || "LibRaw " + code); };
export class LibRaw {
  // wasm: libraw.wasm의 내용
  static async initialize(wasm) { M = await create({ wasmBinary: wasm }); }
  static version() { return text(M._libraw_version() >>> 0); }
  static cameras() { const p = (M._libraw_cameraList() >>> 0), n = M._libraw_cameraCount(), v = new DataView(M.HEAPU8.buffer); return Array.from({ length: n }, (_, i) => text(v.getUint32(p + i * 4, true))); }
  constructor() { this.l = M._pj_new() >>> 0; if (!this.l) throw new Error("memory"); }
  open(buf) {
    const p = M._malloc(buf.byteLength) >>> 0; if (!p) throw new Error("memory"); this.file = p; M.HEAPU8.set(new Uint8Array(buf), p); ok(M._libraw_open_buffer(this.l, p, buf.byteLength));
    const s = i => M._pj_size(this.l, i), n = i => text(M._pj_name(this.l, i) >>> 0);
    this.name = `${n(0) || n(2)} ${n(1) || n(3)}`.trim(); this.colors = s(7);
  }
  // LibRaw가 푸는 동안 크기를 고치는 기종이 있어서 부를 때마다 읽는다
  get size() { const s = i => M._pj_size(this.l, i); return { rawW: s(0), rawH: s(1), w: s(2), h: s(3), left: s(4), top: s(5), flip: s(6) }; }
  unpack() { ok(M._libraw_unpack(this.l)); }
  // 색을 채우기 전의 센서 값. 색이 줄어든 RAW에는 없다
  sensor() {
    const p = M._pj_raw(this.l) >>> 0; if (!p) return null; const { rawW: w, rawH: h } = this.size, step = (M._pj_size(this.l, 8) || w * 2) >> 1, all = new Uint16Array(M.HEAPU8.buffer, p, step * h);
    if (step === w) return all.slice(); const out = new Uint16Array(w * h); for (let y = 0; y < h; y++) out.set(all.subarray(y * step, y * step + w), y * w); return out;
  }
  color(y, x) { return M._libraw_COLOR(this.l, y, x); }
  get black() { return M._pj_black(this.l) >>> 0; }
  get max() { return M._libraw_get_color_maximum(this.l); }
  // m: 카메라의 색을 sRGB로 바꾸는 행렬, mul: 찍을 때의 화이트밸런스
  get cam() { const mul = [0, 1, 2].map(i => M._libraw_get_cam_mul(this.l, i)); return { m: [0, 1, 2].flatMap(i => [0, 1, 2].map(j => M._libraw_get_rgb_cam(this.l, i, j))), mul: mul.every(v => v > 0) ? mul : [1, 1, 1] }; }
  get xyz() { return [0, 1, 2].flatMap(i => [0, 1, 2].map(j => M._pj_xyz(this.l, i, j))); }
  // 현상한다. color: 0 카메라의 색 그대로, 1 sRGB. demosaic: LibRaw의 번호. {px, w, h, colors}
  develop({ color, half, demosaic = -1 }) {
    M._pj_setup(this.l, color, +half, demosaic); ok(M._libraw_dcraw_process(this.l));
    const e = M._malloc(4) >>> 0, p = M._libraw_dcraw_make_mem_image(this.l, e) >>> 0, v = new DataView(M.HEAPU8.buffer), code = v.getInt32(e, true); M._free(e); if (!p) { ok(code); throw new Error("memory"); } // 성공하면 오류 칸은 채워지지 않는다
    // libraw_processed_image_t: 종류(4바이트), 높이, 너비, 색의 수, 비트(각 2바이트), 크기(4바이트), 픽셀
    const [h, w, colors, bits] = [4, 6, 8, 10].map(o => v.getUint16(p + o, true)), n = v.getUint32(p + 12, true); let px = null;
    if (v.getInt32(p, true) === 2 && bits === 16 && n === w * h * colors * 2) px = new Uint16Array(M.HEAPU8.buffer.slice(p + 16, p + 16 + n)); M._libraw_dcraw_clear_mem(p);
    if (!px || (colors !== 3 && colors !== 1)) throw new Error("format"); return { px, w, h, colors };
  }
  dispose() { M._libraw_close(this.l); M._free(this.file); this.l = this.file = 0; }
}

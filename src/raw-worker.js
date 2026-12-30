// RAW 현상 작업자. LibRaw(WebAssembly)를 화면과 분리된 스레드에서 돌린다.
import { LibRaw } from "./libraw.js";
import { readLens } from "./lens.js";
import { cameraLook } from "./camera-look.js";
import "../web/pixel-shift.js";
let ready;
// 소니 ARW는 타일 크기를 맞추려고 오른쪽과 아래에 빈 영역을 붙인다. 파일에 적힌 실제 사진 영역을 읽는다.
function defaultCrop(buf) {
  try {
    const v = new DataView(buf); if (v.getUint16(0) !== 0x4949) return null;
    const u16 = o => v.getUint16(o, true), u32 = o => v.getUint32(o, true);
    const scan = (o, depth) => {
      let org, size, subs = [];
      for (let i = 0, n = u16(o); i < n; i++) {
        const e = o + 2 + i * 12, tag = u16(e), type = u16(e + 2), count = u32(e + 4);
        if (tag === 0x14a) subs = count === 1 ? [u32(e + 8)] : Array.from({ length: Math.min(count, 8) }, (_, j) => u32(u32(e + 8) + j * 4));
        if (type === 4 && count === 2 && (tag === 0xc61f || tag === 0xc620)) { const p = u32(e + 8), a = [u32(p), u32(p + 4)]; if (tag === 0xc61f) org = a; else size = a; }
      }
      if (org && size) return { x: org[0], y: org[1], w: size[0], h: size[1] };
      if (depth) for (const s of subs) { const r = scan(s, depth - 1); if (r) return r; }
      return null;
    };
    return scan(u32(4), 1);
  } catch { return null; }
}
function cropTo(px, w, h, c, flip, aw, ah) {
  const k = (flip >= 4 ? h : w) / aw; let { x, y, w: cw, h: ch } = c;
  if (cw < 16 || ch < 16 || x + cw > aw || y + ch > ah) return { px, w, h };
  if (flip === 3) { x = aw - x - cw; y = ah - y - ch; }
  else if (flip === 6) [x, y, cw, ch] = [ah - y - ch, x, ch, cw];
  else if (flip === 5) [x, y, cw, ch] = [y, aw - x - cw, ch, cw];
  else if (flip) return { px, w, h };
  x = Math.round(x * k); y = Math.round(y * k); cw = Math.min(w - x, Math.floor(cw * k)); ch = Math.min(h - y, Math.floor(ch * k));
  const out = new Uint16Array(cw * ch * 3);
  for (let r = 0; r < ch; r++) { const s = ((y + r) * w + x) * 3; out.set(px.subarray(s, s + cw * 3), r * cw * 3); }
  return { px: out, w: cw, h: ch };
}
// 색을 채우기 전의 센서 값과, 픽셀시프트를 합쳐 DNG로 적는 데 필요한 것들 (web/shift.js)
function sensor(raw, file, camera) {
  raw.unpack(); const d = raw.sensor(), { rawW: W, rawH: H, w, h, left: l, top: t } = raw.size, say = t => Object.assign(new Error(t), { say: true });
  if (!d || raw.colors !== 3 || d.length !== W * H) throw say("색 정보가 줄어든 RAW는 합칠 수 없어요. 카메라의 RAW 형식을 비압축이나 무손실 압축(L)으로 두고 찍어 주세요.");
  const c = defaultCrop(file), area = c ? { x: c.x + l, y: c.y + t, w: c.w, h: c.h } : { x: l, y: t, w, h };
  const cfa = [0, 1, 2, 3].map(i => { const k = raw.color(i >> 1, i & 1); return k === 3 ? 1 : k; }), black = raw.black, cam = raw.cam;
  // 카메라가 적을 수 있는 가장 큰 값보다 실제로 찍힌 가장 밝은 값이 작으면 그것을 흰색으로 본다 (LibRaw의 현상과 같다)
  let top = 0; for (let i = 0; i < d.length; i++) if (d[i] > top) top = d[i]; const max = raw.max;
  return { d, W, H, area, cfa, black, white: top > max * 0.75 && top < max ? top : max, cam, camera, xyz: raw.xyz, info: PixelShift.meta(file) };
}
// half: 가로세로 절반 크기로 현상한다. 숫자면 줄여도 긴 변이 그만큼은 될 때만 줄인다
self.onmessage = async ({ data: { wasm, file, half, fine, cfa } }) => {
  let raw;
  try {
    const own = cfa ? null : PixelShift.readDng(file, half); // 포토잼이 합친 픽셀시프트 사진
    if (own) return self.postMessage({ ...own, lens: readLens(file) }, [own.px.buffer]);
    ready ??= LibRaw.initialize(wasm);
    await ready;
    raw = new LibRaw(); raw.open(file);
    const { flip, w: aw, h: ah } = raw.size;
    if (typeof half === "number") half = Math.max(aw, ah) / 2 >= half;
    const camera = raw.name;
    if (cfa) { const r = sensor(raw, file, camera); return self.postMessage(r, [r.d.buffer]); }
    raw.unpack();
    // 카메라의 색 그대로 받고, sRGB로 바꾸는 일은 엔진이 한다. 그래야 카메라 프로필이 진한 색까지 쓸 수 있다
    const rgb = raw.colors === 3, m = raw.develop({ color: rgb ? 0 : 1, half, demosaic: fine && !half ? 11 : -1 }); // 11 DHT: 기본(AHD)보다 가는 선과 무늬를 잘 살린다
    const cam = rgb ? raw.cam : null; let { px } = m;
    if (m.colors === 1) { const g = px; px = new Uint16Array(g.length * 3); for (let i = 0; i < g.length; i++) px[i * 3] = px[i * 3 + 1] = px[i * 3 + 2] = g[i]; }
    const area = /^sony/i.test(camera) ? defaultCrop(file) : null;
    const r = area ? cropTo(px, m.w, m.h, area, flip, aw, ah) : { px, w: m.w, h: m.h };
    const lens = readLens(file), look = await cameraLook(file, { ...r, cam }, flip, lens); // look: 카메라 JPG의 색을 따라가는 프로필
    self.postMessage({ ...r, camera, cam, lens, look, halved: Math.max(m.w, m.h) < Math.max(aw, ah) * 0.75 }, [r.px.buffer]);
  } catch (e) { self.postMessage({ error: String(e?.message || e), say: !!e?.say }); }
  finally { try { raw?.dispose(); } catch {} }
};

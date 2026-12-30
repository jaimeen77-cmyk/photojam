// RAW 현상 작업자. LibRaw(WebAssembly)를 화면과 분리된 스레드에서 돌린다.
import { LibRaw } from "@colorhythm/libraw-wasm";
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
  raw.unpack(); const d = raw.getRawImage(), W = raw.getRawWidth(), H = raw.getRawHeight(), say = t => Object.assign(new Error(t), { say: true });
  if (!d || raw.getColors() !== 3 || d.length !== W * H) throw say("색 정보가 줄어든 RAW는 합칠 수 없어요. 카메라의 RAW 형식을 비압축이나 무손실 압축(L)으로 두고 찍어 주세요.");
  const c = defaultCrop(file), l = raw.getLeftMargin(), t = raw.getTopMargin(), area = c ? { x: c.x + l, y: c.y + t, w: c.w, h: c.h } : { x: l, y: t, w: raw.getActiveWidth(), h: raw.getActiveHeight() };
  const cfa = [0, 1, 2, 3].map(i => { const k = raw.color(i >> 1, i & 1); return k === 3 ? 1 : k; }), black = Math.round(raw.getBlackLevel(0)), cam = { m: [0, 1, 2].flatMap(i => [0, 1, 2].map(j => raw.getRgbCam(i, j))), mul: [0, 1, 2].map(i => raw.getCamMul(i)) };
  if (!cam.mul.every(v => v > 0)) cam.mul = [1, 1, 1];
  // 카메라가 적을 수 있는 가장 큰 값보다 실제로 찍힌 가장 밝은 값이 작으면 그것을 흰색으로 본다 (LibRaw의 현상과 같다)
  let top = 0; for (let i = 0; i < d.length; i++) if (d[i] > top) top = d[i]; const max = raw.getColorMaximum();
  return { d, W, H, area, cfa, black, white: top > max * 0.75 && top < max ? top : max, cam, camera, xyz: [0, 1, 2].flatMap(i => [0, 1, 2].map(j => raw.getCamXyz(i, j))), info: PixelShift.meta(file) };
}
// half: 가로세로 절반 크기로 현상한다. 숫자면 줄여도 긴 변이 그만큼은 될 때만 줄인다
self.onmessage = async ({ data: { wasm, file, half, fine, cfa } }) => {
  let raw;
  try {
    const own = cfa ? null : PixelShift.readDng(file, half); // 포토잼이 합친 픽셀시프트 사진
    if (own) return self.postMessage({ ...own, lens: readLens(file) }, [own.px.buffer]);
    ready ??= LibRaw.initialize(wasm);
    await ready;
    raw = new LibRaw();
    await raw.waitUntilReady();
    await new Promise(r => setTimeout(r));
    raw.open(file);
    const flip = raw.getFlip(), aw = raw.getActiveWidth(), ah = raw.getActiveHeight();
    if (typeof half === "number") half = Math.max(aw, ah) / 2 >= half;
    const id = raw.getIParams(), camera = `${id.normalized_make || id.make} ${id.normalized_model || id.model}`.trim();
    if (cfa) { const r = sensor(raw, file, camera); return self.postMessage(r, [r.d.buffer]); }
    raw.unpack();
    // 카메라의 색 그대로 받고, sRGB로 바꾸는 일은 엔진이 한다. 그래야 카메라 프로필이 진한 색까지 쓸 수 있다
    const rgb=raw.getColors()===3; raw.setUseCameraWb(1); raw.setOutputColor(rgb?0:1); raw.setOutputBps(16);
    raw.setGamma(0, 1 / 2.4); raw.setGamma(1, 12.92); raw.setNoAutoBright(1); raw.setHalfSize(half ? 1 : 0);
    if (fine && !half) raw.setDemosaic(11); // DHT: 기본(AHD)보다 가는 선과 무늬를 잘 살린다
    raw.dcrawProcess();
    const m = raw.dcrawMakeMemImage();
    if (m.bits !== 16 || (m.colors !== 3 && m.colors !== 1)) throw new Error("format");
    const cam = rgb ? { m: [0, 1, 2].flatMap(i => [0, 1, 2].map(j => raw.getRgbCam(i, j))), mul: [0, 1, 2].map(i => raw.getCamMul(i)) } : null;
    if (cam && !cam.mul.every(v => v > 0)) cam.mul = [1, 1, 1];
    const bytes = m.data; let px = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1);
    if (m.colors === 1) { const g = px; px = new Uint16Array(g.length * 3); for (let i = 0; i < g.length; i++) px[i * 3] = px[i * 3 + 1] = px[i * 3 + 2] = g[i]; }
    const area = /^sony/i.test(camera) ? defaultCrop(file) : null;
    const r = area ? cropTo(px, m.width, m.height, area, flip, aw, ah) : { px, w: m.width, h: m.height };
    const lens = readLens(file), look = await cameraLook(file, { ...r, cam }, flip, lens); // look: 카메라 JPG의 색을 따라가는 프로필
    self.postMessage({ ...r, camera, cam, lens, look, halved: Math.max(m.width, m.height) < Math.max(aw, ah) * 0.75 }, [r.px.buffer]);
  } catch (e) { self.postMessage({ error: String(e?.message || e), say: !!e?.say }); }
  finally { try { raw?.dispose(); } catch {} }
};

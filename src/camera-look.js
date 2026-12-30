// 카메라가 RAW 안에 넣어 둔 JPEG와 현상한 RAW를 견주어, 그 카메라의 색을 따라가는 프로필을 만든다.
// 기종마다 색 자료를 모아 두지 않아도 되고, 카메라에서 고른 색 설정(필름 시뮬레이션, 픽처 스타일 등)도 따라온다.
// 결과는 PhotoProfile.develop의 결과와 같은 모양이다. 모르는 색은 원래대로 두도록, 사진에 있는 색만큼만 옮긴다.
import "../web/profile.js";
const { mul, by, inv, PRO, SRGB, plain, gam, lin } = self.PhotoProfile.tools, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const WIDE = mul(inv(PRO), SRGB), SIDE = 432; // WIDE: sRGB → ProPhoto(둘 다 선형)

// 파일 안의 JPEG 가운데 쓸 것을 고른다: 비율이 RAW와 맞고 긴 변이 600 이상인 것 중 가장 작은 것(빨리 풀리므로)
export function findJpeg(buf, w, h) {
  const b = new Uint8Array(buf), r = Math.max(w, h) / Math.min(w, h); let best = null;
  for (let i = b.indexOf(0xff); i >= 0 && i + 12 < b.length; i = b.indexOf(0xff, i + 1)) {
    if (b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) continue;
    for (let o = i + 2, n = 0, body = 0; n < 60 && b[o] === 0xff && o + 9 < b.length; n++) {
      const k = b[o + 1]; if (!body && k !== 0xfe && k >> 4 !== 0xe) body = o; if (k === 0xc0 || k === 0xc1 || k === 0xc2) {
        const H = b[o + 5] << 8 | b[o + 6], W = b[o + 7] << 8 | b[o + 8], L = Math.max(W, H), q = L / Math.min(W, H); if (b[o + 4] !== 8 || b[o + 9] !== 3 || L < 600 || !(q < 3)) break;
        const cost = L * (Math.abs(q - r) < .03 ? 1 : 100); if (!best || cost < best.cost) best = { at: i, body, w: W, h: H, cost }; break; }
      if (k < 0xc0 || k === 0xd9 || k === 0xda) break; o += 2 + (b[o + 2] << 8 | b[o + 3]);
    }
  }
  return best;
}

// 현상한 RAW(카메라 색, sRGB 감마 16비트)를 긴 변 SIDE의 선형 sRGB로 줄인다
export function shrink({ px, w, h, cam }) {
  const k = Math.max(1, Math.max(w, h) / SIDE), W = Math.floor(w / k), H = Math.floor(h / k), out = new Float32Array(W * H * 3), step = Math.max(1, Math.floor(k / 4)), T = Float32Array.from({ length: 4096 }, (_, i) => lin((i + .5) / 4096)), M = cam.m;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, n = 0;
    for (let Y = Math.floor(y * k); Y < Math.min(h, (y + 1) * k); Y += step) for (let X = Math.floor(x * k); X < Math.min(w, (x + 1) * k); X += step) { const i = (Y * w + X) * 3; r += T[px[i] >> 4]; g += T[px[i + 1] >> 4]; b += T[px[i + 2] >> 4]; n++; }
    r /= n; g /= n; b /= n; for (let c = 0; c < 3; c++) out[(y * W + x) * 3 + c] = M[c * 3] * r + M[c * 3 + 1] * g + M[c * 3 + 2] * b; }
  return { d: out, w: W, h: H };
}
const poly = (k, t) => k ? k[0] + t * (k[1] + t * (k[2] + t * k[3])) : 1;

// jpg: {data: RGBA, w, h}(RAW와 같은 방향). 카메라 JPEG는 렌즈 교정이 되어 있을 수도, 가장자리가 조금 잘려 있을 수도 있어서 가장 잘 겹치는 자리를 찾는다
export function align(raw, jpg, lens) {
  const f = Math.min(raw.w / jpg.w, raw.h / jpg.h), hd = Math.hypot(raw.w, raw.h) / 2, R = new Float32Array(raw.w * raw.h), J = new Float32Array(jpg.w * jpg.h); let best = { c: -1 };
  for (let i = 0; i < R.length; i++) R[i] = gam(clamp(raw.d[i * 3 + 1] * 3, 0, 1)); for (let i = 0; i < J.length; i++) J[i] = jpg.data[i * 4 + 1];
  const place = (d, s) => (x, y) => { const X = (x + .5 - jpg.w / 2) * f * s, Y = (y + .5 - jpg.h / 2) * f * s, k = poly(d, (X * X + Y * Y) / hd / hd); return [X * k + raw.w / 2 - .5, Y * k + raw.h / 2 - .5]; };
  const score = p => { let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0; for (let y = 6; y < jpg.h - 6; y += 3) for (let x = 6; x < jpg.w - 6; x += 3) { const [X, Y] = p(x, y), i = Math.round(X), j = Math.round(Y); if (i < 5 || j < 5 || i >= raw.w - 5 || j >= raw.h - 5) continue;
      const u = R[j * raw.w + i], v = J[y * jpg.w + x], q = 2 * u - R[j * raw.w + i + 5] - R[(j + 5) * raw.w + i], z = 2 * v - J[y * jpg.w + x + 5] - J[(y + 5) * jpg.w + x]; n++; a += q; b += z; aa += q * q; bb += z * z; ab += q * z; } // 이웃과의 차이를 견주어 밝기 곡선의 영향을 덜 받는다
    return n < 500 ? -1 : (ab - a * b / n) / Math.sqrt((aa - a * a / n) * (bb - b * b / n) + 1e-9); };
  for (const d of lens?.d ? [null, lens.d] : [null]) { let top = { c: -1, s: 1 }; const go = (a, b, t) => { for (let s = a; s <= b + 1e-9; s += t) { const c = score(place(d, s)); if (c > top.c) top = { c, s, d }; } }; go(.88, 1.06, .006); go(top.s - .004, top.s + .004, .002); if (top.c > best.c) best = top; }
  return { c: best.c, at: place(best.d, best.s), hd };
}

// 두 그림에서 같은 자리의 색 쌍을 모은다. 경계와 하얗게 날아간 곳은 뺀다
function pairs(raw, jpg, { at, hd }, lens) {
  const out = [];
  for (let y = 2; y < jpg.h - 2; y += 3) for (let x = 2; x < jpg.w - 2; x += 3) {
    const [X, Y] = at(x, y), i = Math.round(X), j = Math.round(Y); if (i < 2 || j < 2 || i >= raw.w - 2 || j >= raw.h - 2 || Math.hypot(X - raw.w / 2, Y - raw.h / 2) > hd * .8) continue; // 모서리는 주변부 밝기가 달라서 뺀다
    const a = [0, 0, 0], b = [0, 0, 0]; let lo = 255, hi = 0, dark = 9, light = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const m = ((y + q) * jpg.w + x + p) * 4, n = ((j + q) * raw.w + i + p) * 3; for (let c = 0; c < 3; c++) { a[c] += raw.d[n + c] / 9; b[c] += lin(jpg.data[m + c] / 255) / 9; } const g = jpg.data[m + 1], r = raw.d[n + 1]; lo = Math.min(lo, g); hi = Math.max(hi, g); dark = Math.min(dark, r); light = Math.max(light, r); }
    if (hi - lo > 30 || light > .97 || light > dark * 1.8 + .001) continue; const p = by(WIDE, a).map(v => Math.max(v, 1e-6)), q = by(WIDE, b).map(v => clamp(v, 0, 1)); out.push({ a: p, b: q, rough: 1 + (hi - lo) / 10 });
  }
  return out;
}

// JPEG를 RAW와 같은 방향으로 돌려 작게 편다. 브라우저가 촬영 정보의 방향대로 먼저 돌리는 일이 있어, 촬영 정보는 떼고(j.body부터) 푼다. flip: LibRaw가 알려 주는 방향(3은 180도, 5는 왼쪽, 6은 오른쪽으로 90도)
async function open(buf, j, flip) {
  const k = Math.min(1, SIDE / Math.max(j.w, j.h)), w = Math.round(j.w * k), h = Math.round(j.h * k), b = await createImageBitmap(new Blob([new Uint8Array([0xff, 0xd8]), new Uint8Array(buf, j.body, Math.min(buf.byteLength - j.body, j.w * j.h * 2))], { type: "image/jpeg" }), { resizeWidth: w, resizeHeight: h, resizeQuality: "medium" });
  const side = flip >= 4 && j.w > j.h, c = new OffscreenCanvas(side ? h : w, side ? w : h), x = c.getContext("2d"); x.translate(c.width / 2, c.height / 2); x.rotate(side ? flip === 5 ? -Math.PI / 2 : Math.PI / 2 : flip === 3 ? Math.PI : 0); x.drawImage(b, -w / 2, -h / 2); b.close();
  return { data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
// shot: raw-worker.js가 현상한 것. 견줄 JPEG가 없으면(HEIF로 찍은 캐논 등) 밝기만 보통 곡선으로 맞춘 것을 준다
export async function cameraLook(buf, shot, flip, lens) {
  if (!shot.cam || Math.min(shot.w, shot.h) < 200) return null; let r = null;
  try { const j = findJpeg(buf, shot.w, shot.h); if (j) r = fitLook(shot, await open(buf, j, flip), lens); } catch (e) { console.warn("카메라 색", e); }
  return r || { to: WIDE, from: inv(WIDE), hs: null, hsEnc: false, look: null, lookEnc: false, ev: 0, curve: Float32Array.from({ length: N }, (_, i) => clamp(plain(Math.min(1, (i / (N - 1)) ** 2 * 2 ** .5)), 0, 1)), fit: null };
}

// 대칭 행렬 방정식 (가우스 소거)
function solve(A, y) { const n = y.length; for (let i = 0; i < n; i++) { const d = A[i][i] || 1e-12; for (let k = i + 1; k < n; k++) { const f = A[k][i] / d; if (!f) continue; for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; y[k] -= f * y[i]; } }
  for (let i = n - 1; i >= 0; i--) { for (let j = i + 1; j < n; j++) y[i] -= A[i][j] * y[j]; y[i] /= A[i][i] || 1e-12; } return y; }
// 이웃한 칸끼리 이어지는 값들. s: [자리, 값, 무게], ring: 끝과 처음이 이어지는지, soft: 이웃과 비슷하게, hold: 0에 가깝게
function smooth(n, s, ring, soft, hold) {
  let c = new Float64Array(n), total = s.reduce((t, e) => t + e[2], 0) || 1;
  for (let turn = 0; turn < 3; turn++) { // 동떨어진 쌍은 되풀이하며 무게를 줄인다
    const A = Array.from({ length: n }, () => new Float64Array(n)), y = new Float64Array(n), m = i => ring ? (i + n) % n : clamp(i, 0, n - 1);
    for (const [t, v, w0] of s) { const i = Math.floor(t), u = t - i, p = m(i), q = m(i + 1), e = Math.abs(v - (c[p] * (1 - u) + c[q] * u)), w = w0 / total * n / (turn ? 1 + (e / .04) ** 2 : 1); A[p][p] += w * (1 - u) ** 2; A[q][q] += w * u * u; if (p !== q) { A[p][q] += w * u * (1 - u); A[q][p] += w * u * (1 - u); } y[p] += w * (1 - u) * v; y[q] += w * u * v; }
    for (let i = 0; i < n; i++) { A[i][i] += hold; if (ring || i < n - 1) { const j = m(i + 1); A[i][i] += soft; A[j][j] += soft; A[i][j] -= soft; A[j][i] -= soft; } }
    c = solve(A, y);
  }
  return c;
}
const hsv = c => { const v = Math.max(...c), d = v - Math.min(...c); return [d > 0 ? (v === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : v === c[1] ? 2 + (c[2] - c[0]) / d : 4 + (c[0] - c[1]) / d) : 0, v > 0 ? d / v : 0, v]; };
const BASE = Float32Array.from({ length: 4096 }, (_, i) => gam(clamp(plain((i / 4095) ** 2), 0, 1))); // 보통 곡선 (제곱 간격, sRGB 감마)
const LOW = -13, KNOT = .8, KN = 18, HUES = 24, N = 1024;

export function fitLook(shot, jpg, lens) {
  if (!shot.cam || shot.w < 200 || shot.h < 200) return null;
  const raw = shrink(shot), g = align(raw, jpg, lens); if (g.c < .6) return null;
  const all = pairs(raw, jpg, g, lens); if (all.length < 300) return null;
  for (const e of all) { e.s = hsv(e.a)[1]; e.sj = hsv(e.b)[1]; }
  const quiet = l => l.map(e => ({ e, w: (Math.exp(-((e.s / .22) ** 2)) + .02) / e.rough })), mid = c => (c[0] + c[1] + c[2]) / 3;
  // 밝기 곡선: 직접 잰 보통 곡선에서 노출만 맞춘 것을 바탕으로, 이 사진과 다른 만큼만 고친다
  let ev = 0, w3 = [1, 1, 1], curve; const base = u => BASE[Math.sqrt(clamp(u, 0, 1)) * 4095 + .5 | 0];
  const tone = () => {
    const l = quiet(all).flatMap(({ e, w }) => { const a = e.a.map((v, i) => v * w3[i]), A = Math.max(...a), B = Math.min(...a); return [[A, gam(Math.max(...e.b)), w], [B, gam(Math.min(...e.b)), w]]; });
    let top = 1e9; const some = l.filter((_, i) => i % 5 === 0); for (let t = -1; t <= 4; t += .05) { let s = 0; for (const [u, y, w] of some) s += w * Math.min(.2, Math.abs(base(u * 2 ** t) - y)); if (s < top) { top = s; ev = t; } }
    const c = smooth(KN, l.map(([u, y, w]) => [clamp((Math.log2(u) - LOW) / KNOT, 0, KN - 1.001), y - base(u * 2 ** ev), w]), false, .15, .004), at = u => { const t = clamp((Math.log2(Math.max(u, 1e-9)) - LOW) / KNOT, 0, KN - 1.001), i = Math.floor(t); return base(u * 2 ** ev) + (c[i] * (1 - t + i) + c[i + 1] * (t - i)) * Math.min(1, u * 2000) * Math.min(1, (1 - u) * 6); };
    curve = new Float32Array(N); for (let i = 1; i < N; i++) curve[i] = Math.max(curve[i - 1], clamp(lin(clamp(at((i / (N - 1)) ** 2), 0, 1)), 0, 1)); curve[N - 1] = 1;
  };
  const up = v => { const x = Math.sqrt(clamp(v, 0, 1)) * (N - 1), i = Math.min(N - 2, Math.floor(x)); return curve[i] + (curve[i + 1] - curve[i]) * (x - i); };
  const down = v => { let a = 0, b = N - 1; while (b - a > 1) { const m = a + b >> 1; if (curve[m] > v) b = m; else a = m; } const d = curve[b] - curve[a]; return ((a + (d > 0 ? clamp((v - curve[a]) / d, 0, 1) : 0)) / (N - 1)) ** 2; };
  const bend = (c, f) => { const a = Math.max(...c), b = Math.min(...c), A = f(a), B = f(b); return c.map(v => a > b ? B + (A - B) * (v - b) / (a - b) : A); };
  const usable = e => { const a = Math.max(...e.b), b = Math.min(...e.b); return a < .9 && a > .004 && b > .0006; }; // 끝에 붙은 색은 거꾸로 풀 수 없다
  tone();
  const flat = all.reduce((t, e) => t + e.sj, 0) / all.length < .012 && all.reduce((t, e) => t + e.s, 0) / all.length > .03; // 흑백으로 찍은 사진: 밝기만 따라간다
  const look = { h: HUES, s: 2, v: 1, data: new Float32Array(HUES * 2 * 3).fill(1) }; for (let i = 0; i < look.data.length; i += 3) look.data[i] = 0;
  if (!flat) {
    // 회색의 색조: 카메라가 흰색을 살짝 옮겨 만든 것
    const d = [[], [], []], ws = []; for (const { e, w } of quiet(all)) if (e.s < .25 && usable(e)) { const t = bend(e.b, down); for (let c = 0; c < 3; c++) d[c].push(Math.log(t[c] / e.a[c]) - Math.log(t[1] / e.a[1])); ws.push(w); }
    if (ws.length > 60) { const med = l => { const o = l.map((v, i) => [v, ws[i]]).sort((a, b) => a[0] - b[0]), half = ws.reduce((a, b) => a + b) / 2; let s = 0; for (const [v, w] of o) if ((s += w) >= half) return v; }, k = Math.min(1, ws.length / 300); w3 = [Math.exp(clamp(med(d[0]) * k, -.2, .2)), 1, Math.exp(clamp(med(d[2]) * k, -.2, .2))]; tone(); }
    // 색조마다 돌리고, 진하게 하고, 밝게 하는 양
    const H = [], S = [], V = []; for (const e of all) { if (!usable(e)) continue; const [h, s, v] = hsv(e.a.map((q, i) => q * w3[i])), [h2, s2, v2] = hsv(bend(e.b, down)); if (s < .06 || s2 < .02 || v2 <= 0) continue; const w = Math.min(1, s * 2.5) ** 2 / e.rough, at = h / 6 * HUES; let dh = h2 - h; if (dh > 3) dh -= 6; if (dh < -3) dh += 6; if (Math.abs(dh) > 1) continue;
      H.push([at, dh, w]); S.push([at, Math.log(s2 / s), w]); V.push([at, Math.log(v2 / v) / s, w * s]); }
    if (H.length > 100) { const a = smooth(HUES, H, true, .08, .03), b = smooth(HUES, S, true, .08, .03), c = smooth(HUES, V, true, .08, .06);
      for (let i = 0; i < HUES; i++) for (let j = 0; j < 2; j++) look.data.set([clamp(a[i] * 60, -25, 25), Math.exp(clamp(b[i], -.7, .5)), j ? Math.exp(clamp(c[i], -.6, .6)) : 1], (i * 2 + j) * 3); }
  }
  return { to: mul([w3[0], 0, 0, 0, w3[1], 0, 0, 0, w3[2]], WIDE), from: inv(WIDE), hs: null, hsEnc: false, look, lookEnc: false, ev: 0, curve, fit: { match: g.c, pairs: all.length, ev, wb: w3, mono: flat } };
}

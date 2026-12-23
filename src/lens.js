// RAW 파일에 카메라가 적어 둔 렌즈 교정 정보를 읽는다. 모두 중심에서의 거리(대각선 절반이 1)에 대한 값이라 회전과 크기에 상관없다.
// 돌려주는 값: d 왜곡, r·b 빨강과 파랑의 색수차, v 주변부 밝기. 거리의 제곱에 대한 3차 다항식의 계수 4개씩이다.

// 점 [r, 값]들에 맞는 다항식 (최소제곱)
function fit(points) {
  const A = Array.from({ length: 4 }, () => new Array(5).fill(0));
  for (const [r, y] of points) { const t = r * r, x = [1, t, t * t, t * t * t]; for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += x[i] * x[j]; A[i][4] += x[i] * y; } }
  for (let i = 0; i < 4; i++) {
    let p = i; for (let k = i; k < 4; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]];
    for (let k = 0; k < 4; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 5; j++) A[k][j] -= f * A[i][j]; }
  }
  return A.map((r, i) => r[4] / r[i]);
}

const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 13: 4 };
// base: TIFF 머리글의 위치. 값의 위치와 개수를 태그별로 모은다
function ifd(v, base, o) {
  const m = new Map(), n = v.getUint16(base + o, true);
  for (let i = 0; i < n && i < 400; i++) {
    const e = base + o + 2 + i * 12, type = v.getUint16(e + 2, true), count = v.getUint32(e + 4, true), len = (SIZE[type] || 1) * count;
    m.set(v.getUint16(e, true), { type, count, len, at: len <= 4 ? e + 8 : base + v.getUint32(e + 8, true), num: v.getUint32(e + 8, true) });
  }
  return m;
}
const text = (v, t) => { if (!t) return ''; let s = ''; for (let i = 0; i < t.len; i++) { const c = v.getUint8(t.at + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
const shorts = (v, t) => t ? Array.from({ length: t.len >> 1 }, (_, i) => v.getInt16(t.at + i * 2, true)) : [];

function sony(v) {
  const top = ifd(v, 0, v.getUint32(4, true)), ex = top.get(0x8769), sub = top.get(0x14a); if (!sub) return null;
  const s = ifd(v, 0, sub.count === 1 ? sub.num : v.getUint32(sub.at, true));
  const [dn, ...d] = shorts(v, s.get(0x7037)), [cn, ...c] = shorts(v, s.get(0x7035)), [vn, ...g] = shorts(v, s.get(0x7032)), at = (a, n, f) => fit(a.slice(0, n).map((x, i) => [(i + .5) / (n - 1), f(x)]));
  const name = ex ? text(v, ifd(v, 0, ex.num).get(0xa434)) : '', r = { name }, ok = (n, a) => n > 3 && a.length >= n && a.slice(0, n).some(x => x);
  if (ok(dn, d)) r.d = at(d, dn, x => 1 + x / 16384);
  if (ok(cn, c)) { const n = cn >> 1; r.r = at(c, n, x => 1 + x / 2097152); r.b = at(c.slice(n), n, x => 1 + x / 2097152); }
  if (ok(vn, g)) r.v = at(g, vn, x => 2 ** (2 ** (x / 8192 - 1) - .5));
  return r;
}

function panasonic(v) {
  const top = ifd(v, 0, v.getUint32(4, true)), a = shorts(v, top.get(0x119)), jpg = top.get(0x2e), r = { name: '' };
  if (a.length >= 12 && (a[8] || a[4] || a[11])) {
    // 파일의 식은 "찍힌 거리에서 바로잡힌 거리"라서 뒤집어 맞춘다. 식과 부호는 같은 파일의 카메라 JPEG와 비교해 확인했다
    const k = [a[8], a[4], a[11]].map(x => x / 32768), scale = 1 / (1 + a[5] / 32768), p = [];
    for (let i = 1; i <= 60; i++) { const q = i / 52, t = q * q, u = q * scale * (1 + t * (k[0] + t * (k[1] + t * k[2]))); p.push([u, q / u]); }
    r.d = fit(p);
  }
  if (jpg) try { // 렌즈 이름은 안에 든 JPEG의 제조사 기록에 있다
    let o = jpg.at + 2; for (let i = 0; i < 8 && v.getUint16(o) !== 0xffe1; i++) o += 2 + v.getUint16(o + 2);
    const base = o + 10, le = ifd(v, base, v.getUint32(base + 4, true)), ex = ifd(v, base, le.get(0x8769).num), mk = ex.get(0x927c);
    r.name = text(v, ifd(v, base, mk.at + 12 - base).get(0x51)) || text(v, ex.get(0xa434));
  } catch { }
  return r;
}

export function readLens(buf) {
  try {
    const v = new DataView(buf); if (v.getUint16(0) !== 0x4949) return null;
    const r = v.getUint16(2, true) === 0x55 ? panasonic(v) : sony(v); if (!r) return null;
    for (const k of 'drbv') if (r[k] && !r[k].every(x => Math.abs(x) < 3)) delete r[k];
    return r;
  } catch { return null; }
}

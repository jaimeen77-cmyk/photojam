// RAW 파일에 카메라가 적어 둔 렌즈 교정 정보를 읽는다. 모두 중심에서의 거리(대각선 절반이 1)에 대한 값이라 회전과 크기에 상관없다.
// 돌려주는 값: d 왜곡, r·b 빨강과 파랑의 색수차, v 주변부 밝기. 거리의 제곱에 대한 3차 다항식의 계수 4개씩이다.

// 점 [r, 값, 무게]들에 맞는 다항식 (최소제곱)
function fit(points) {
  const A = Array.from({ length: 4 }, () => new Array(5).fill(0));
  for (const [r, y, w = 1] of points) { const t = r * r, x = [1, t, t * t, t * t * t]; for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += w * x[i] * x[j]; A[i][4] += w * x[i] * y; } }
  for (let i = 0; i < 4; i++) {
    let p = i; for (let k = i; k < 4; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]];
    for (let k = 0; k < 4; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 5; j++) A[k][j] -= f * A[i][j]; }
  }
  return A.map((r, i) => r[4] / r[i]);
}

const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
// base: TIFF 머리글의 위치. 값의 위치와 개수를 태그별로 모은다. le: 작은 자리부터 적는 파일인지
function ifd(v, base, o, le = true) {
  const m = new Map(), n = v.getUint16(base + o, le);
  for (let i = 0; i < n && i < 400; i++) {
    const e = base + o + 2 + i * 12, type = v.getUint16(e + 2, le), count = v.getUint32(e + 4, le), len = (SIZE[type] || 1) * count;
    m.set(v.getUint16(e, le), { type, count, len, at: len <= 4 ? e + 8 : base + v.getUint32(e + 8, le), num: v.getUint32(e + 8, le) });
  }
  return m;
}
const text = (v, t) => { if (!t) return ''; let s = ''; for (let i = 0; i < t.len; i++) { const c = v.getUint8(t.at + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); };
const shorts = (v, t) => t ? Array.from({ length: t.len >> 1 }, (_, i) => v.getInt16(t.at + i * 2, true)) : [];
const ratio = (v, at, le) => { const d = v.getInt32(at + 4, le); return d ? v.getInt32(at, le) / d : 0; };
const list = (v, t) => t ? Array.from({ length: t.count }, (_, i) => t.type === 10 ? ratio(v, t.at + i * 8, true) : v.getFloat32(t.at + i * 4, true)) : []; // 분수나 소수
const RADII = Array.from({ length: 53 }, (_, i) => (i + 1) / 50); // 식을 다항식으로 옮길 때 재는 거리. 모서리를 조금 넘는 곳까지 본다
const ONE = [0, 1, 100]; // 가운데는 그대로 둔다
const curve = f => fit(RADII.map(q => [q, f(q)]));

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

// JPEG 안의 촬영 정보. at: JPEG의 시작
function exifIn(v, at) {
  let o = at + 2; for (let i = 0; i < 8 && v.getUint16(o) !== 0xffe1; i++) o += 2 + v.getUint16(o + 2);
  const base = o + 10, le = v.getUint16(base) === 0x4949, top = ifd(v, base, v.getUint32(base + 4, le), le); return ifd(v, base, top.get(0x8769).num, le);
}

// 후지 RAF: 거리(k)마다 왜곡(%), 색수차(비율), 주변부 밝기(%)가 적혀 있다. 거리는 바로잡기 전의 거리다
function fuji(v) {
  const base = v.getUint32(100), s = ifd(v, base, ifd(v, base, v.getUint32(base + 4, true)).get(0xf000).num), r = { name: '' }; let crop = 1;
  try {
    const ex = exifIn(v, v.getUint32(84)), mk = ex.get(0x927c).at; r.name = text(v, ex.get(0xa434));
    const c = ifd(v, mk, v.getUint32(mk + 8, true)).get(0x104d); if (c && [2, 4].includes(v.getUint16(c.at, true))) crop = 1.25; // 1.25배 잘라 찍기
  } catch { }
  const D = list(v, s.get(0xf00b)), C = list(v, s.get(0xf00f)), V = list(v, s.get(0xf010)), n = D.length === 19 ? 9 : D.length === 23 ? 11 : 0; if (!n) return r;
  const k = D.slice(1, n + 1).map(x => x * crop), m = D.slice(n + 1, 2 * n + 1).map(x => 1 + x / 100), use = k.map((_, i) => i).filter(i => k[i] > 0 && k[i] < 1.3 && !(n === 9 && i === 8)); // 새 기종의 마지막 칸은 모서리 밖이고 앞의 값을 되풀이한 것이라 뺀다
  const at = (f, ...mid) => fit([...mid, ...use.map(i => [k[i] / m[i], f(i)])]);
  if (m.some(x => x !== 1)) r.d = at(i => m[i], ONE);
  if (C.length === D.length + (n === 9 ? 10 : 8)) { const c = (i, j) => n === 9 ? C[10 + j * 9 + i] : C[10 + j * 10 + i]; r.r = at(i => 1 + c(i, 0)); r.b = at(i => 1 + c(i, 1)); }
  if (V.length === D.length && V.slice(n + 1).every(x => x > 5)) r.v = at(i => 100 / V[n + 1 + i], ONE);
  return r;
}

// OM(올림푸스) ORF: 바로잡힌 거리에서 찍힌 거리로 가는 식. 주변부 밝기는 적혀 있지 않다
function om(v) {
  const ex = ifd(v, 0, ifd(v, 0, v.getUint32(4, true)).get(0x8769).num), mk = ex.get(0x927c).at, r = { name: text(v, ex.get(0xa434)) };
  const s = ifd(v, mk, ifd(v, mk, v.getUint32(mk) === 0x4f4c594d ? 12 : 16).get(0x2040).num), [a = 0, b = 0, c = 0, k = 1] = list(v, s.get(0x150a)), C = list(v, s.get(0x150c)); // "OLYM"이면 옛 머리글
  const d = q => { const t = (q * k) ** 2; return k * (1 + t * (a + t * (b + t * c))); };
  if (a || b || c) r.d = curve(d);
  if (C.length === 6 && C.some(x => x)) for (const [n, i] of [['r', 0], ['b', 3]]) r[n] = curve(q => { const t = (q * (r.d ? d(q) : 1)) ** 2; return 1 + C[i] + t * (C[i + 1] + t * C[i + 2]); });
  return r;
}

// 니콘 Z의 NEF: 센서 그림 칸의 0xc7d5에 식의 계수가 높은 차수부터 적혀 있다
function nikon(v, subs, name) {
  const r = { name }, t = subs.map(s => s.get(0xc7d5)).find(Boolean); if (!t) return r;
  const base = t.at + 10, le = v.getUint16(base) === 0x4949, n = ifd(v, base, v.getUint32(base + 4, le), le), D = n.get(5), V = n.get(6), C = n.get(7), at = (e, ...l) => l.map(o => ratio(v, e.at + o, le));
  if (D?.len >= 72 && v.getUint8(D.at + 4)) { const [e, c, b, z] = at(D, 0x14, 0x1c, 0x24, 0x40); if (b || c || e) r.d = curve(q => (1 + q * q * (b + q * (c + q * e))) / (1 + z)); }
  if (V?.len >= 92) { const [e, d, c, b] = at(V, 0x14, 0x24, 0x34, 0x44); if (b || c || d || e) r.v = curve(q => { const t = q * q; return 1 + t * (b + t * (c + t * (d + t * e))); }); }
  if (C?.len >= 88) for (const [k, o] of [['r', 0], ['b', 0x24]]) { const [c, b, a] = at(C, 0x14 + o, 0x1c + o, 0x2c + o); if (a || b || c) r[k] = curve(q => 1 + a + q * q * (b + q * c)); }
  return r;
}

// 캐논: 제조사 기록 0x4015에 거리(k), 왜곡(16384가 1), 주변부 밝기(8192가 1)의 곡선이 있다. 자리는 기종마다 달라서 두 곡선의 첫 값으로 알아본다
const HALF = 3786; // 화면 대각선의 절반에 해당하는 거리
function canon(v, t, name) {
  const r = { name }; if (!t || t.len < 200) return r;
  const a = shorts(v, t), [V, K, D] = [[67, 183, 366], [69, 185, 368], [246, 523, 545]].find(o => a[o[2]] === 16384 && a[o[0]] === 8191) || []; if (!D) return r;
  let n = 0; while (n < 22 && a[K + n] > (n ? a[K + n - 1] : 0)) n++; if (n < 5) return r;
  const k = a.slice(K, K + n).map(x => x / HALF), d = a.slice(D + 1, D + 1 + n), g = a.slice(V + 1, V + 1 + n);
  if (d.some(x => x !== 16384) && d.every(x => x > 8192)) r.d = fit(k.map((q, i) => [q, d[i] / 16384]));
  if (g.every(x => x > 400 && x < 9000)) r.v = fit([ONE, ...k.map((q, i) => [q, 8192 / g[i]]).filter(([q]) => q < 1.11)]);
  return r;
}
// CR3(MP4와 같은 상자 구조): 렌즈 이름은 CMT2에, 곡선은 촬영 기록 트랙(CTMD)에 있다
function cr3(v) {
  const id = at => String.fromCharCode(...[0, 1, 2, 3].map(i => v.getUint8(at + i))), long = at => v.getUint32(at) * 2 ** 32 + v.getUint32(at + 4);
  const boxes = (o, end) => { const l = []; while (o + 8 <= end) { let n = v.getUint32(o), h = 8; if (n === 1) { n = long(o + 8); h = 16; } if (n < 8) break; const t = id(o + 4); l.push({ t, at: o + h + (t === 'uuid' ? 16 : 0), end: Math.min(end, o + n) }); o += n; } return l; };
  const go = (l, ...p) => p.reduce((l, t) => l.flatMap(b => boxes(b.at, b.end)).filter(b => b.t === t), l), moov = boxes(0, v.byteLength).filter(b => b.t === 'moov');
  const c = go(moov, 'uuid', 'CMT2')[0], name = c ? text(v, ifd(v, c.at, v.getUint32(c.at + 4, true)).get(0xa434)) : ''; let t;
  for (const s of go(moov, 'trak', 'mdia', 'minf', 'stbl')) {
    const b = Object.fromEntries(boxes(s.at, s.end).map(x => [x.t, x.at])); if (!b.stsd || id(b.stsd + 12) !== 'CTMD') continue;
    let o = b.co64 ? long(b.co64 + 8) : v.getUint32(b.stco + 8); const end = o + (v.getUint32(b.stsz + 4) || v.getUint32(b.stsz + 12));
    while (o + 12 < end) { // 기록마다 [길이, 종류]가 있고, 종류 7~9 안에 다시 [길이, 태그, TIFF]가 이어진다
      const n = v.getUint32(o, true), kind = v.getUint16(o + 4, true); if (n < 12) break;
      if (kind > 6 && kind < 10) for (let q = o + 12, m; q + 16 < o + n && (m = v.getUint32(q, true)) > 8; q += m) if (v.getUint32(q + 4, true) === 0x927c) t = ifd(v, q + 8, v.getUint32(q + 12, true)).get(0x4015) || t;
      o += n;
    }
  }
  return canon(v, t, name);
}

// DNG(라이카, 시그마, 리코 등): 규격의 OpcodeList3에 적힌 왜곡(1번)과 주변부 밝기(3번). 이 칸은 파일과 상관없이 큰 자리부터 적는다
function dng(v, subs, name) {
  const r = { name }, t = subs.map(s => s.get(0xc74e)).find(Boolean); if (!t) return r;
  const end = t.at + t.len, poly = (k, x) => k[0] + x * (k[1] + x * (k[2] + x * k[3])), mid = o => [o, o + 8].every(p => Math.abs(v.getFloat64(p) - .5) < .02);
  for (let i = v.getUint32(t.at), o = t.at + 4; i > 0 && o + 16 <= end; i--) {
    const id = v.getUint32(o), len = v.getUint32(o + 12), f = j => v.getFloat64(o + j); o += 16; if (o + len > end) break;
    if (id === 1) { // 색마다 계수 여섯 개(마지막 둘은 기울어진 렌즈용이라 쓰지 않는다)와 가운데
      const n = v.getUint32(o); if ((n === 1 || n === 3) && mid(o + 4 + n * 48)) { const k = Array.from({ length: n }, (_, p) => [0, 1, 2, 3].map(j => f(4 + p * 48 + j * 8))), g = r.d = k[n >> 1]; if (n > 1) for (const [c, p] of [['r', 0], ['b', 2]]) r[c] = curve(q => poly(k[p], q * q) / poly(g, q * q)); }
    } else if (id === 3 && mid(o + 40)) r.v = curve(q => { const x = q * q; return 1 + x * (f(0) + x * (f(8) + x * (f(16) + x * (f(24) + x * f(32))))); });
    o += len;
  }
  return r;
}

function tiff(v, le) {
  if (le && v.getUint16(2, true) === 0x55) return panasonic(v);
  const top = ifd(v, 0, v.getUint32(4, le), le), x = top.get(0x8769), ex = x ? ifd(v, 0, x.num, le) : new Map(), sub = top.get(0x14a), name = text(v, ex.get(0xa434)), make = text(v, top.get(0x10f));
  const at = sub ? sub.count === 1 ? [sub.num] : Array.from({ length: Math.min(sub.count, 8) }, (_, i) => v.getUint32(sub.at + i * 4, le)) : [], subs = [top, ...at.map(o => { try { return ifd(v, 0, o, le); } catch { return new Map(); } })];
  if (le && subs[1]?.has(0x7037)) return sony(v); // 포토잼이 픽셀시프트를 합쳐 만든 DNG도 여기로 온다
  if (top.has(0xc612)) return dng(v, subs, name);
  if (/^nikon/i.test(make)) return nikon(v, subs, name);
  if (/^canon/i.test(make)) return canon(v, ifd(v, 0, ex.get(0x927c).num, le).get(0x4015), name);
  return le ? sony(v) : null;
}
export function readLens(buf) {
  try {
    const v = new DataView(buf), m = v.getUint32(0), end = m >>> 16;
    const r = m === 0x46554a49 ? fuji(v) : v.getUint32(4) === 0x66747970 ? cr3(v) : m === 0x4949524f || m === 0x49495253 ? om(v) : end === 0x4949 || end === 0x4d4d ? tiff(v, end === 0x4949) : null; // "FUJI", "ftyp", "IIRO", "IIRS"
    if (!r) return null;
    for (const k of 'drbv') if (r[k] && !r[k].every(x => Math.abs(x) < (k === 'v' ? 20 : 3))) delete r[k]; // 읽지 못한 값(NaN)도 여기서 빠진다
    return r;
  } catch { return null; }
}

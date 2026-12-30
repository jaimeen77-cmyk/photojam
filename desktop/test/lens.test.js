// 브랜드별 렌즈 교정 값 읽기(src/lens.js)와 카메라 JPG에 맞춘 색(src/camera-look.js). 작은 가짜 파일에 진짜 RAW에서 본 값을 넣어 본다
const assert = require('node:assert/strict'), path = require('node:path'), ROOT = path.join(__dirname, '../..');
const load = f => { const m = { exports: {} }; globalThis.self = globalThis; new Function('module', 'exports', require(path.join(ROOT, 'node_modules/esbuild')).buildSync({ entryPoints: [path.join(ROOT, f)], bundle: true, format: 'cjs', write: false }).outputFiles[0].text)(m, m.exports); return m.exports; };
const { readLens } = load('src/lens.js'), { fitLook } = load('src/camera-look.js');

const at = (k, r) => k[0] + r * r * (k[1] + r * r * (k[2] + r * r * k[3])), near = (a, b, e, why) => assert.ok(Math.abs(a - b) < e, `${why}: ${a} ≠ ${b}`);
const i16 = l => Buffer.from(Int16Array.from(l).buffer), f32 = l => Buffer.from(Float32Array.from(l).buffer), rat = l => { const b = Buffer.alloc(l.length * 8); l.forEach((v, i) => { b.writeInt32LE(Math.round(v * 2 ** 20), i * 8); b.writeInt32LE(2 ** 20, i * 8 + 4); }); return b; };
const SIZE = { 2: 1, 3: 2, 4: 4, 7: 1, 8: 2, 10: 8, 11: 4 };
// TIFF 칸 하나. l: [태그, 종류, 값], base: 위치를 세는 기준에서 이 칸까지의 거리. 값이 함수면 자기가 놓일 위치를 받아 내용을 만든다
function ifd(l, base) {
  const head = 2 + l.length * 12 + 4, h = Buffer.alloc(head), tail = []; let p = base + head; h.writeUInt16LE(l.length);
  l.forEach(([tag, type, v], i) => { const o = 2 + i * 12, sub = typeof v === 'function', b = sub ? v(p) : typeof v === 'string' ? Buffer.from(v + '\0') : v; h.writeUInt16LE(tag, o); h.writeUInt16LE(sub ? 4 : type, o + 2); h.writeUInt32LE(sub ? 1 : b.length / SIZE[type], o + 4);
    if (b.length <= 4 && !sub) b.copy(h, o + 8); else { h.writeUInt32LE(p, o + 8); const q = Buffer.concat([b, Buffer.alloc(b.length % 2)]); tail.push(q); p += q.length; } });
  return Buffer.concat([h, ...tail]);
}
const HEAD = Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0]), tiff = l => Buffer.concat([HEAD, ifd(l, 8)]), read = b => readLens(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), box = (t, ...b) => { const d = Buffer.concat(b), h = Buffer.alloc(8); h.writeUInt32BE(d.length + 8); h.write(t, 4, 'latin1'); return Buffer.concat([h, d]); };

// 후지 X-T4: 거리는 바로잡기 전의 것이다
{ const k = [.353521, .5, .612676, .707042, .790845, .866197, .935211, 1, 1.060563], d = [-1.172516, -2.35466, -3.458115, -4.434677, -5.274719, -5.918793, -6.328369, -6.426346, -6.426346], c = k.map(x => -.0006 * x), v = [98.46, 96.88, 94.9, 90.98, 84.73, 78.44, 72.96, 67.46, 67.46];
  const raf = Buffer.concat([Buffer.alloc(108), HEAD, ifd([[0xf000, 4, p => ifd([[0xf00b, 10, rat([416, ...k, ...d])], [0xf00f, 10, rat([416, ...k, ...c, ...c.map(x => -x), 416])], [0xf010, 10, rat([416, ...k, ...v])]], p)]], 8)]); raf.write('FUJIFILMCCD-RAW '); raf.writeUInt32BE(108, 100);
  const r = read(raf), m = 1 + d[5] / 100; near(at(r.d, k[5] / m), m, .002, '후지 왜곡'); near(at(r.r, k[5] / m), 1 + c[5], 5e-5, '후지 빨강'); near(at(r.b, k[5] / m), 1 - c[5], 5e-5, '후지 파랑'); near(at(r.v, k[5] / m), 100 / v[5], .03, '후지 주변부'); near(r.d[0], 1, .001, '가운데'); }
// OM-1과 옛 올림푸스의 머리글
for (const [head, n] of [['OM SYSTEM\0\0\0II\x04\0', 16], ['OLYMPUS\0II\x03\0', 12]]) {
  const D = [.045107, -.053016, .014279, .988281], C = [.000173, .00034, -.000237, .00044, -.000471, .000366], r = read(Buffer.concat([Buffer.from('IIRO\x08\0\0\0', 'latin1'), tiff([[0x8769, 4, p => ifd([[0x927c, 7, Buffer.concat([Buffer.from(head, 'latin1'), ifd([[0x2040, 4, q => ifd([[0x150a, 11, f32(D)], [0x150c, 11, f32(C)]], q)]], n)])], [0xa434, 2, 'M.7-14mm']], p)]]).subarray(8)]));
  const t = .988281 ** 2, d = .988281 * (1 + t * (D[0] + t * (D[1] + t * D[2]))); near(at(r.d, 1), d, 1e-4, 'OM 왜곡'); near(at(r.r, 1), 1 + C[0] + d * d * (C[1] + d * d * C[2]), 2e-5, 'OM 빨강'); assert.equal(r.name, 'M.7-14mm'); assert.equal(r.v, undefined); }
// 니콘 Z8
{ const put = (len, o) => { const b = Buffer.alloc(len); b.write('0100'); b[4] = 1; for (const [k, v] of o) { b.writeInt32LE(Math.round(v * 2 ** 20), k); b.writeInt32LE(2 ** 20, k + 4); } return b; }, info = Buffer.concat([Buffer.from('Nikon\0\x01\x03\0\0', 'latin1'), tiff([[5, 7, put(84, [[0x14, .008971], [0x1c, -.010481], [0x24, .020781], [0x40, .019808]])], [6, 7, put(116, [[0x24, .071795], [0x34, .012581], [0x44, .512631], [0x54, 1]])], [7, 7, put(104, [[0x14, -.000645], [0x1c, .000971], [0x2c, -.000197], [0x38, .000725], [0x40, -.001038], [0x50, .000377]])]])]);
  const r = read(tiff([[0x10f, 2, 'NIKON CORPORATION'], [0x14a, 4, p => ifd([[0xc7d5, 7, info]], p)]])); near(at(r.d, 1), 1.019271 / 1.019808, 2e-4, '니콘 왜곡'); near(at(r.d, 0), 1 / 1.019808, 2e-4, '니콘 가운데'); near(at(r.v, 1), 1.597007, 1e-3, '니콘 주변부'); near(at(r.r, 1), 1.000129, 2e-5, '니콘 빨강'); near(at(r.b, 1), 1.000064, 2e-5, '니콘 파랑'); }
// 캐논 R의 CR3: 촬영 기록 트랙 안의 제조사 기록
{ const a = new Array(550).fill(0); a[1] = 1100; [8191, 8184, 8163, 8128, 8077, 8015, 7943, 7861, 7775, 7686, 7600, 7523, 7466, 7445, 7487, 7372].forEach((x, i) => { a[67 + i] = x; }); [303, 606, 909, 1211, 1514, 1817, 2120, 2423, 2726, 3028, 3331, 3634, 3937, 4240, 4543].forEach((x, i) => { a[183 + i] = x; }); [16384, 16314, 16325, 16341, 16365, 16394, 16430, 16470, 16515, 16564, 16614, 16663, 16708, 16742, 16757, 16734].forEach((x, i) => { a[366 + i] = x; });
  const mk = tiff([[0x4015, 7, i16(a)]]), n4 = (...l) => Buffer.concat(l.map(x => { const b = Buffer.alloc(4); b.writeUInt32LE(x); return b; })), rec = Buffer.concat([n4(12 + 8 + mk.length, 9, 0), n4(8 + mk.length, 0x927c), mk]), be = (...l) => Buffer.concat(l.map(x => { const b = Buffer.alloc(4); b.writeUInt32BE(x); return b; }));
  const moov = off => box('moov', box('uuid', Buffer.alloc(16), box('CMT2', tiff([[0xa434, 2, 'RF85mm F2']]))), box('trak', box('mdia', box('minf', box('stbl', box('stsd', be(0, 1, 16), Buffer.from('CTMD')), box('stsz', be(0, rec.length, 1)), box('co64', be(0, 1, 0, off)))))));
  const ftyp = box('ftyp', Buffer.from('crx ')), file = off => Buffer.concat([ftyp, moov(off), rec]), r = read(file(ftyp.length + moov(0).length)); assert.equal(r.name, 'RF85mm F2'); near(at(r.d, 3028 / 3786), 16614 / 16384, .001, '캐논 왜곡'); near(at(r.v, 3028 / 3786), 8192 / 7600, .01, '캐논 주변부');
  assert.equal(read(file(0))?.d, undefined, '기록이 엉뚱한 곳을 가리키면 쓰지 않는다'); }
// DNG: 세 색의 왜곡과 주변부 밝기. 큰 자리부터 적힌다
{ const be = l => Buffer.concat(l.map(([t, x]) => { const b = Buffer.alloc(t); t === 8 ? b.writeDoubleBE(x) : b.writeUInt32BE(x); return b; })), u = x => [4, x], f = x => [8, x], warp = [u(1), u(0x1030000), u(0), u(4 + 3 * 48 + 16), u(3), ...[1.001, 1, .999].flatMap(k => [k, -.05, .01, 0, 0, 0].map(f)), f(.5), f(.5)], vig = [u(3), u(0x1030000), u(0), u(56), ...[.3, .1, 0, 0, 0, .5, .5].map(f)];
  const r = read(tiff([[0x10f, 2, 'LEICA CAMERA AG'], [0x14a, 4, p => ifd([[0xc74e, 7, be([u(2), ...warp, ...vig])]], p)], [0xc612, 7, Buffer.from([1, 4, 0, 0])]])); near(at(r.d, 1), .96, 1e-6, 'DNG 왜곡'); near(at(r.r, 1), .961 / .96, 1e-4, 'DNG 빨강'); near(at(r.v, 1), 1.4, 1e-3, 'DNG 주변부'); }
for (const b of [Buffer.alloc(0), Buffer.from('FUJIFILM'), Buffer.concat([Buffer.alloc(4), box('ftyp')]), Buffer.from('IIRO\xff\xff\xff\xff', 'latin1'), HEAD]) assert.equal(read(b), null, '온전하지 않은 파일');

// 카메라 JPG에 맞춘 색: RAW에 곡선과 색 바꾸기를 넣어 만든 JPG를 주면 그 색을 되찾는다
{ const { gam, lin, by, inv, PRO, SRGB, shift, bend } = PhotoProfile.tools, W = 432, H = 288, px = new Uint16Array(W * H * 3), data = new Uint8ClampedArray(W * H * 4), cam = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], mul: [2, 1, 1.5] }, clip = v => Math.max(0, Math.min(1, v)); let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const paint = (mono, k = 1) => { for (let y = 0; y < H; y += 12) for (let x = 0; x < W; x += 12) { const v = .004 + .45 * rnd() ** 2, s = rnd() * .6, c = [0, 1, 2].map(() => v * (1 - s * rnd())), j = c.map(v => gam(clip(v * 2.2) ** 1.15)), g = j.reduce((a, b) => a + b) / 3; if (!mono) { j[0] = clip(g + (j[0] - g) * 1.2); j[1] = clip(g + (j[1] - g) * 1.2); j[2] = clip(g + (j[2] - g) * 1.2); } else j.fill(g);
      for (let q = y; q < y + 12; q++) for (let p = x; p < x + 12; p++) for (let i = 0; i < 3; i++) { px[(q * W + p) * 3 + i] = Math.round(gam(c[i]) * 65535); data[(q * W + p) * 4 + i] = Math.round(j[i] * 255); } } };
  const error = r => { let s = 0, n = 0; const up = v => { const x = Math.sqrt(clip(v)) * 1023, i = Math.min(1022, Math.floor(x)); return r.curve[i] + (r.curve[i + 1] - r.curve[i]) * (x - i); }; for (let i = 0; i < W * H; i += 97) { let c = by(r.to, [0, 1, 2].map(k => lin(px[i * 3 + k] / 65535))).map(clip); c = by(r.from, bend(shift(c, r.look, false), up)); for (let k = 0; k < 3; k++) { s += Math.abs(gam(clip(c[k])) * 255 - data[i * 4 + k]); n++; } } return s / n; };
  const shot = { px, w: W, h: H, cam }, jpg = { data, w: W, h: H }; paint(); const a = fitLook(shot, jpg, null); assert.ok(a && error(a) < 5, '카메라 색과의 차이 ' + (a && error(a))); assert.ok(a.curve.every((v, i) => !i || v >= a.curve[i - 1]), '곡선은 거꾸로 가지 않는다'); assert.equal(a.fit.mono, false);
  paint(true); const b = fitLook(shot, jpg, null); assert.equal(b.fit.mono, true, '흑백 JPG는 밝기만 따라간다'); assert.ok([...b.look.data].every((v, i) => v === (i % 3 ? 1 : 0)));
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 255; assert.equal(fitLook(shot, jpg, null), null, '다른 그림이면 쓰지 않는다'); }
console.log('렌즈 교정 값과 카메라 색 확인 완료');

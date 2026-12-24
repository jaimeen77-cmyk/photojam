// 픽셀시프트 합치기의 계산(web/pixel-shift.js). 만든 장면을 센서처럼 한 칸, 반 칸씩 옮겨 찍어서, 합친 값이 장면과 같은지 본다
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
globalThis.self = globalThis; for (const f of ['align', 'pixel-shift']) require(path.join(__dirname, '../../web/' + f + '.js'));
const { arw } = require('./arw-make.js'), S = PixelShift, N = 256, r = PhotoAlign.random(3), noise = Float32Array.from({ length: N * N }, () => r());
const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = (a, b) => noise[(b & N - 1) * N + (a & N - 1)]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; };
// 장면의 색(빨강, 초록, 파랑). 센서의 칸을 단위로 한 자리에서 묻는다
const scene = (y, x, c) => 600 + Math.round((3000 + 1500 * c) * (.6 * at(x / 23 + c * 40, y / 23) + .4 * at(x / 7, y / 7 + 60 + c * 9)));
const BLACK = 512, W = 1000, H = 720, X = 8, Y = 6, BAYER = [0, 1, 1, 2];
// see(y,x,색,몇 번째): 찍히는 값. move: 정해진 자리에서 카메라가 더 움직인 칸
function shoot(total, { see = scene, move = () => [0, 0], order = i => i, cfa = BAYER } = {}) {
  const s = total === 16 ? 2 : 1; return Array.from({ length: total }, (_, i) => { const [a, b] = S.nominal(order(i + 1), total), [u, v] = move(i + 1), d = new Uint16Array(W * H);
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) d[o] = see(y + a / s + u, x + b / s + v, cfa[(y & 1) * 2 + (x & 1)], i + 1); return { shot: i + 1, d, W, H }; }); }
function merge(l, o = {}) { const m = new S.Merge({ total: l.length, w: W - 20, h: H - 12, x: X, y: Y, black: BLACK, white: 16383, ...o }); for (let i = 0; i < l.length; i += 4) m.group(l.slice(i, i + 4)); m.part = m.mend(); return m; }
const wrong = (m, see = scene, step = 7) => { let bad = 0, n = 0; for (let y = 0; y < m.H; y += step) for (let x = 0; x < m.W; x += step) for (let c = 0; c < 3; c++) { n++; if (Math.abs(m.out[(y * m.W + x) * 3 + c] / 2 - see(Y + y / m.s, X + x / m.s, c)) > 1) bad++; } return bad / n; };

for (const total of [4, 16]) test(total + '장: 색을 채우지 않고 장면 그대로 짜 맞춘다', () => {
  const m = merge(shoot(total)); assert.deepEqual([m.W, m.H], total === 16 ? [(W - 20) * 2, (H - 12) * 2] : [W - 20, H - 12]); assert.equal(m.part, 0); assert.ok(m.shift < .15, String(m.shift)); assert.equal(wrong(m), 0); });

test('센서의 색 순서가 달라도 된다', () => { const cfa = [1, 0, 2, 1]; assert.equal(wrong(merge(shoot(4, { cfa }), { cfa })), 0); });

test('16장의 순서가 알려진 것과 달라도 찍힌 사진을 보고 맞춘다', () => { const m = merge(shoot(16, { order: i => i > 12 ? i - 8 : i > 8 ? i : i > 4 ? i + 8 : i })); assert.equal(wrong(m), 0); assert.ok(m.shift < .15); });

test('움직인 물체는 첫 장으로 채우고, 끄면 그대로 둔다', () => {
  const ball = i => (y, x) => (y - 300) ** 2 + (x - 300 - i * 25) ** 2 < 40 ** 2, see = (y, x, c, i) => ball(i)(y, x) ? 5000 : scene(y, x, c), l = shoot(4, { see }), m = merge(l), first = (y, x, c) => see(y, x, c, 1);
  assert.ok(m.part > .01 && m.part < .12, String(m.part)); // 첫 장 하나로 채운 곳은 장면과 조금 다르지만 잔상은 없다
  const ghost = m => { let n = 0; for (let y = 262; y < 338; y += 2) for (let x = 375; x < 440; x += 2) if (ball(4)(y, x) && !ball(1)(y, x)) { const o = ((y - Y) * m.W + x - X) * 3 + 1; if (Math.abs(m.out[o] / 2 - first(y, x, 1)) > 500) n++; } return n; }; const off = ghost(merge(l, { still: false })); assert.ok(off > 200 && ghost(m) < off * .05, ghost(m) + ' / ' + off); });

test('노이즈가 있어도 움직임으로 잘못 보지 않고, 밝기가 흔들리면 첫 장에 맞춘다', () => {
  const q = PhotoAlign.random(9), g = () => Math.sqrt(-2 * Math.log(q() + 1e-9)) * Math.cos(2 * Math.PI * q()), k = [0, 1, .97, 1.02, 1], see = (y, x, c, i) => { const v = (scene(y, x, c) - BLACK) * k[i] + BLACK; return Math.max(0, Math.round(v + g() * Math.sqrt(v) * .5)); };
  const m = merge(shoot(4, { see })); assert.ok(m.part < .002, String(m.part)); let d = 0, n = 0; for (let y = 0; y < m.H; y += 5) for (let x = 0; x < m.W; x += 5) { const t = scene(Y + y, X + x, 0); d += Math.abs(m.out[(y * m.W + x) * 3] / 2 / t - 1); n++; } assert.ok(d / n < .02, String(d / n)); });

test('카메라가 움직였으면 까닭을 알린다. 꼭 맞는 칸만큼 움직였으면 그대로 합친다', () => { const m = merge(shoot(4, { move: i => i > 2 ? [3, 2] : [0, 0] })); assert.ok(m.shift < .15); assert.equal(wrong(m), 0); assert.throws(() => merge(shoot(4, { move: i => i > 2 ? [3, 1.5] : [0, 0] })), e => e.say && /삼각대/.test(e.message)); assert.ok(merge(shoot(4, { move: i => i === 3 ? [.6, 0] : [0, 0] })).shift > .4); });

test('DNG로 적고 그대로 읽는다. 절반으로, 돌려서도 읽는다', () => {
  const w = 1300, h = 700, rgb = Uint16Array.from({ length: w * h * 3 }, (_, i) => i % 5003 === 0 ? 65535 : i % 4001 === 0 ? 0 : 2000 + (i * 7919) % 9000), cam = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], mul: [2, 1, 1.5] }, black = 1024, white = 32766;
  const info = { make: 'SONY', model: 'ILCE-1M2', day: '2026:01:01 00:00:00', turn: 1, exif: [[0x9003, 2, 20, Buffer.from('2026:01:01 00:00:00\0')]], gps: [], lens: [], jpeg: null }, make = turn => { const b = Buffer.concat(S.dng({ rgb, W: w, H: h, black, white, info: { ...info, turn }, xyz: [1, 0, 0, 0, 1, 0, 0, 0, 1], cam, camera: 'Sony ILCE-1M2', total: 4 })); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const gam = x => Math.round(65535 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055)), val = (v, c) => gam(Math.min(1, Math.max(0, (v - black) * cam.mul[c] / (white - black)))), a = S.readDng(make(1), false);
  assert.deepEqual([a.w, a.h, a.halved, a.camera], [w, h, false, 'Sony ILCE-1M2']); assert.deepEqual(a.cam, cam); for (let i = 0; i < rgb.length; i++) if (a.px[i] !== val(rgb[i], i % 3)) assert.fail(i + ': ' + a.px[i] + ' ' + rgb[i]);
  const half = S.readDng(make(1), true); assert.deepEqual([half.w, half.h, half.halved], [w / 2, h / 2, true]); const o = (101 * w / 2 + 77) * 3, p = (202 * w + 154) * 3; assert.equal(half.px[o], val(rgb[p] + rgb[p + 3] + rgb[p + w * 3] + rgb[p + w * 3 + 3] + 2 >> 2, 0));
  for (const [turn, X, Y] of [[3, w - 1 - 40, h - 1 - 9], [6, h - 1 - 9, 40], [8, 9, w - 1 - 40]]) { const b = S.readDng(make(turn), false); assert.deepEqual([b.w, b.h], turn > 4 ? [h, w] : [w, h]); for (const c of [0, 1, 2]) assert.equal(b.px[(Y * b.w + X) * 3 + c], a.px[(9 * w + 40) * 3 + c], turn + '번 방향'); }
  assert.equal(S.readDng(new ArrayBuffer(100), false), null); });

test('소니가 적어 둔 묶음 번호와 순서를 읽는다', () => { const b = arw({ id: [1, 2, 3, 4], shot: 7, total: 16 }); assert.deepEqual(S.tag(b), { id: '1.2.3.4/16', shot: 7, total: 16, model: 'ILCE-1M2' }); assert.equal(S.tag(arw({ id: [0, 0, 0, 0], shot: 0, total: 0 })), null); assert.equal(S.tag(new Uint8Array(10)), null); });

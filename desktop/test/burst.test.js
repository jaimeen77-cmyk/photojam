// 사진 고르기의 계산(web/burst.js): 또렷함, 닮은 정도, 연사 묶기, 묶음에서 한 장 추천하기
const assert = require('node:assert/strict'), B = require('../../web/burst.js');
const W = 640, H = 480, rnd = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
// 크기가 다른 네모로 채운 그림. 진짜 사진처럼 여러 방향의 가장자리가 있다
function scene(seed) { const g = new Float32Array(W * H).fill(120), r = rnd(seed); for (let i = 0; i < 220; i++) { const x0 = r() * W | 0, y0 = r() * H | 0, w = 10 + r() * 90, h = 10 + r() * 70, v = 20 + r() * 215, k = r() - .5; for (let y = y0; y < Math.min(H, y0 + h); y++) for (let x = Math.max(0, x0 + (y - y0) * k | 0); x < Math.min(W, x0 + w + (y - y0) * k); x++) g[y * W + x] = v; } return g; }
const smear = (g, dx, dy, n) => g.map((_, i) => { const x = i % W, y = i / W | 0; let s = 0; for (let k = 0; k < n; k++) s += g[Math.min(H - 1, Math.max(0, y + dy * k)) * W + Math.min(W - 1, Math.max(0, x + dx * k))]; return s / n; });
const q = (g, box) => B.sharp(B.cells(g, W, H), box), shift = (g, d) => g.map((_, i) => g[(i / W | 0) * W + Math.min(W - 1, i % W + d)]);

const a = scene(5), clear = q(a); assert.ok(clear > .6, `또렷한 그림 ${clear}`);
for (const [n, dx, dy] of [['가로', 1, 0], ['세로', 0, 1], ['대각선', 1, 1], ['다른 대각선', -1, 1]]) { const v = q(smear(a, dx, dy, 14)); assert.ok(v < .33 && v < clear * .6, `${n}로 흔들림 ${v}`); }
assert.equal(q(new Float32Array(W * H).fill(90)), null, '무늬가 없으면 잴 수 없다');
// 배경이 흐려도 초점이 맞은 곳이 있으면 또렷하다
const back = smear(smear(a, 1, 0, 14), 0, 1, 14), part = back.map((v, i) => { const x = i % W, y = i / W | 0; return x > 200 && x < 440 && y > 130 && y < 350 ? a[i] : v; }); assert.ok(q(part) > .5, `배경 흐림 ${q(part)}`); assert.ok(q(part, [230, 160, 410, 320]) > .5 && q(part, [0, 0, 150, 480]) < .33);

const k = g => B.sketch(g, W, H), like = (x, y) => B.alike(k(x), k(y)); assert.ok(like(a, shift(a, 30)) > .8, '조금 움직인 같은 장면'); assert.ok(like(a, a.map(v => v * .6)) > .95, '밝기만 다른 장면'); for (const n of [6, 7, 8]) assert.ok(like(a, scene(n)) < .6, '다른 장면'); assert.equal(like(a.map(() => 30), a.map(() => 32)), 1);

let n = 0; const shot = (d, g, o) => ({ name: `DSC${String(9998 + n++).slice(-4)}.JPG`, d, sure: true, c: 'A', a: 1.5, k: k(g), q: .7, f: [], ...o }), b = scene(6), names = l => l.map(g => g.map(r => r.d).join());
assert.deepEqual(names(B.bundle([shot(103, a), shot(100, a), shot(101, shift(a, 12)), shot(102, b), shot(104, a)])), ['100,101', '103,104'], '사이에 다른 장면이 끼면 나눈다');
assert.deepEqual(names(B.bundle([shot(0, a), shot(10, a), shot(40, a)])), ['0,10'], '한참 뒤에 찍은 것은 닮아도 다른 묶음이다'); assert.equal(B.bundle([shot(0, a), shot(1, a, { c: 'B' })]).length, 0, '다른 카메라'); assert.equal(B.bundle([shot(0, a), shot(0, a, { a: .667 })]).length, 0, '가로와 세로');
assert.equal(B.bundle([shot(0, a, { sure: false }), shot(10, a, { sure: false })]).length, 0, '찍은 시각을 모르면 파일 날짜가 아주 가까울 때만'); let asked = 0; B.bundle([shot(0, a), shot(1, a)], (x, y) => B.near(x, y, () => (asked++, 1))); assert.equal(asked, 1);
assert.ok(B.bracket([{ e: -2 }, { e: 0 }, { e: 2 }])); assert.ok(!B.bracket([{ e: 0 }, { e: 0 }]) && !B.bracket([{}, {}]));

const P = v => [v, v, v, v], face = (b, p = 2, s = 200, y = .8) => ({ b, p: P(p), s, y }), best = l => B.judge(l).best, one = (p, f = [], q = .6) => ({ q, p: P(p), f });
assert.equal(best([one(2), one(3)]), 1, '더 또렷한 것'); assert.equal(best([one(3, [face(.8)]), one(2, [face(.1)])]), 1, '눈을 뜬 것'); assert.equal(best([one(3, [face(.1, .5)]), one(2, [face(.1, 2)])]), 1, '얼굴이 또렷한 것'); assert.equal(best([one(3), one(2.8, [face(.1)])]), 1, '얼굴이 보이는 것');
assert.deepEqual(B.judge([one(3), one(.6), one(2, [], .2), { q: null, p: P(0), f: [] }, one(.6, [], .7)]).blur, [false, true, true, true, false]); assert.deepEqual(B.judge([{ q: null, p: P(0), f: [] }, { q: null, p: P(0), f: [] }]).blur, [false, false], '무늬가 없는 사진끼리');
// 같은 장면에서 흔들린 사진은 고운 무늬가 준다. 밝기만 다르면 그대로다
const pow = g => B.power(B.cells(g, W, H)); assert.deepEqual(B.judge([a, smear(a, 1, 1, 12), a.map(v => v * .7)].map(g => ({ q: .5, p: pow(g), f: [] }))).blur, [false, true, false]);
assert.ok(B.shut({ f: [face(.1), face(.7)] }), '한 명이라도 감았으면'); assert.ok(!B.shut({ f: [face(.1), face(.9, 2, 50)] }), '뒤에 작게 나온 사람'); assert.ok(!B.shut({ f: [face(.9, 2, 200, .2)] }), '옆얼굴'); assert.ok(!B.shut({ f: [face(.45)] }), '웃어서 가늘어진 눈');
console.log('사진 고르기 계산 확인 완료');

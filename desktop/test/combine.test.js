// 초점 합성, HDR, 파노라마의 계산(web/align.js, stack.js, hdr.js, pano.js). 만든 무늬를 돌려 찍고 흐리게 해서, 구한 값이 넣은 값과 맞는지 본다
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
globalThis.self = globalThis; for (const f of ['align', 'stack', 'hdr', 'pano']) require(path.join(__dirname, '../../web/' + f + '.js'));
const A = PhotoAlign, S = PhotoStack, Q = PhotoPano, D = PhotoHdr;

// 크고 작은 얼룩이 섞인 무늬. 어느 자리든 색을 물을 수 있다
const N = 256, noise = (() => { const r = A.random(5); return Float32Array.from({ length: N * N }, () => r()); })();
const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = (a, b) => noise[(b & N - 1) * N + (a & N - 1)]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; };
const tone = (x, y) => 25 + 205 * (.45 * at(x / 37 + 9, y / 37) + .35 * at(x / 13, y / 13 + 50) + .2 * at(x / 5 + 99, y / 5));
function shot(w, h, get) { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = get(x - (w - 1) / 2, y - (h - 1) / 2), o = (y * w + x) * 4; d[o] = v; d[o + 1] = v * .9 + 10; d[o + 2] = 240 - v * .8; d[o + 3] = 255; } return { w, h, d }; }
const gauss = (s, r) => { const a = new Float32Array(s.w * s.h), o = { ...s, d: s.d.slice() }; for (let c = 0; c < 3; c++) { for (let i = 0; i < a.length; i++) a[i] = s.d[i * 4 + c]; S.blur(a, s.w, s.h, r); for (let i = 0; i < a.length; i++) o.d[i * 4 + c] = a[i]; } return o; };

test('초점 합성: 흐림이 다른 사진을 맞추고, 딴 사진은 뺀다', () => {
  const w = 480, h = 320, zoom = (k, x, y) => shot(w, h, (a, b) => tone(a * k + x, b * k + y)), l = [gauss(zoom(1.02, 5, -3), 3), gauss(zoom(1.01, 2, 1), 1.5), zoom(1, 0, 0), gauss(zoom(.99, -3, 2), 1.5), shot(w, h, (a, b) => tone(a + 900, b - 700))];
  const p = S.line(l); assert.deepEqual(p[2], A.SAME); assert.equal(p[4], null);
  // p는 기준의 자리를 그 사진의 자리로 옮긴다: 기준의 a = 사진의 u*k + x
  for (const [i, k, x, y] of [[0, 1.02, 5, -3], [1, 1.01, 2, 1], [3, .99, -3, 2]]) { assert.ok(Math.abs(1 + p[i].a - 1 / k) < .0008, i + ' 크기 ' + p[i].a); assert.ok(Math.abs(p[i].x + x / k) < .25 && Math.abs(p[i].y + y / k) < .25, i + ' 자리 ' + p[i].x + ',' + p[i].y); }
  const q = A.join(p[0], A.invert(p[0])); assert.ok(Math.abs(q.a) + Math.abs(q.b) + Math.abs(q.x) + Math.abs(q.y) < 1e-9);
  const b = S.common(p, w, h); [0, (2 + 160 * .01) / h, 1 - (3 + 240 * .01) / w, 1].forEach((v, i) => assert.ok(Math.abs(b[i] - v) < .002, String(b))); // 가장 좁게 찍힌 마지막 사진(0.99배)의 위와 오른쪽이 잘린다
});

test('초점 합성: 자리마다 또렷한 사진을 고르고, 섞는 비율을 더하면 1이다', () => {
  const w = 300, h = 200, sharp = shot(w, h, tone), dull = gauss(sharp, 3), half = (a, b) => { const d = a.d.slice(); for (let y = 0; y < h; y++) d.set(b.d.subarray((y * w + w / 2) * 4, (y + 1) * w * 4), (y * w + w / 2) * 4); return { w, h, d }; };
  const p = new S.Pick(w, h); [half(sharp, dull), half(dull, sharp)].forEach((s, i) => { const E = new Float32Array(w * h); S.sharp(s.d, w, h, 1, E, w); p.add(i, E, 3); }); p.tidy();
  let ok = 0, all = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(x - w / 2) > 8) { all++; ok += p.at[y * w + x] === +(x > w / 2); } assert.ok(ok / all > .98, String(ok / all));
  const m = p.weight(0, 4), n = p.weight(1, 4); for (let i = 0; i < m.length; i += 97) assert.ok(Math.abs(m[i] + n[i] - 1) < 1e-3); assert.equal(p.weight(5, 4), null);
});

// 왼쪽은 그늘, 오른쪽은 하늘처럼 밝은 곳이 있는 풍경을 노출만 달리해 찍는다. 밝기는 빛의 세기(0~)
const light = (x, y) => (.25 + tone(x, y) / 255) * (x > 0 ? 1.6 : .05), film = v => 255 * Math.min(1, v) ** (1 / 2.2), lit = (w, h, ev, x = 0, y = 0, who = null) => { const d = new Uint8ClampedArray(w * h * 4); for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { const a = i - (w - 1) / 2, b = j - (h - 1) / 2, v = (who !== null && Math.hypot(a - who, b - 60) < 16 ? .012 : light(a + x, b + y)) * 2 ** ev; d[o] = film(v); d[o + 1] = film(v * .9); d[o + 2] = film(v * .8); d[o + 3] = 255; } return { w, h, d }; }; // 노출이 달라도 색의 비율은 같다
const cells = s => { const c = new Uint16Array(s.w * s.h * 3); for (let i = 0; i < s.w * s.h; i++) for (let q = 0; q < 3; q++) c[i * 3 + q] = s.d[i * 4 + q] * 256; return { c }; };
const spot = (m, x, y, r = 6) => { let v = 0, n = 0; for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) { v += m.out[0][b * m.w + a]; n++; } return v / n; };

test('HDR: 밝기가 달라도 맞추고, 딴 사진은 뺀다', () => {
  const w = 480, h = 320, l = [lit(w, h, 2, 5, -3), lit(w, h, -2, -4, 2), lit(w, h, 0), shot(w, h, (a, b) => tone(a * 1.4 + 900, b * 1.4 - 700))], p = D.line(l.slice(0, 3));
  const of = i => i === p.ref ? { x: 0, y: 0 } : p.at[i], X = [5, -4, 0], Y = [-3, 2, 0]; assert.ok(p.spread > 40);
  for (const i of [0, 1, 2]) { assert.ok(p.at[i], i + '번'); assert.ok(Math.abs(of(i).x + X[i] - X[p.ref]) < .35 && Math.abs(of(i).y + Y[i] - Y[p.ref]) < .35, i + ' 자리 ' + of(i).x + ',' + of(i).y); }
  const q = D.line(l); assert.equal(q.at.filter(Boolean).length, 3); assert.equal(q.at[3], null);
});

test('HDR: 피라미드를 나눴다 합치면 그대로이고, 세기가 0이면 기준 사진이다', () => {
  for (const [w, h] of [[61, 44], [64, 33]]) { const a = Float32Array.from({ length: w * h }, (_, i) => noise[i]), d = D.down(a, w, h), b = D.up(d, w, h), [, [W, H]] = D.sizes(w, h); assert.equal(d.length, W * H); assert.equal(b.length, a.length); const one = D.up(D.down(new Float32Array(w * h).fill(.7), w, h), w, h); assert.ok(one.every(v => Math.abs(v - .7) < 1e-5)); }
  const w = 200, h = 140, l = [-2, 0, 2].map(e => lit(w, h, e)), m = new D.Mix(l.map(cells), 1, w, h).run({ power: 0 }); let e = 0; for (let i = 0; i < w * h; i++) e = Math.max(e, Math.abs(m.out[0][i] - l[1].d[i * 4])); assert.ok(e < .1, '차이 ' + e);
});

test('HDR: 그늘과 하늘의 무늬를 모두 살리고, 움직인 것은 기준 사진의 것만 남긴다', () => {
  const w = 360, h = 240, l = [-2, 0, 2].map(e => lit(w, h, e)), m = new D.Mix(l.map(cells), 1, w, h).run({}), sd = (get, x0) => { let s = 0, t = 0, n = 0; for (let y = 30; y < h - 30; y++) for (let x = x0; x < x0 + 100; x++) { const v = get(y * w + x); s += v; t += v * v; n++; } return [s / n, Math.sqrt(t / n - (s / n) ** 2)]; };
  const mid = x => sd(i => l[1].d[i * 4], x), out = x => sd(i => m.out[0][i], x); assert.ok(out(30)[0] > mid(30)[0] + 15, '그늘이 밝아진다 ' + mid(30) + ' / ' + out(30)); assert.ok(out(230)[1] > mid(230)[1] * 3, '하얗게 날아간 곳의 무늬가 살아난다 ' + mid(230) + ' / ' + out(230)); assert.ok(m.ghost.every(g => !g), '움직인 것이 없으면 찾지 않는다');
  // 그늘에서 사람이 -140, -100, -60 자리로 걸어간다
  const r = [-2, 0, 2].map((e, k) => lit(w, h, e, 0, 0, -140 + k * 40)), fix = new D.Mix(r.map(cells), 1, w, h).run({}), keep = new D.Mix(r.map(cells), 1, w, h).run({ ghost: 'keep' }), y = 60 + h / 2, at = [-140, -100, -60].map(x => x + w / 2);
  for (const k of [0, 2]) { const d = Math.abs(spot(fix, at[k], y) - spot(m, at[k], y)), o = Math.abs(spot(keep, at[k], y) - spot(m, at[k], y)); assert.ok(d < 14, k + ' 흔적 ' + d); if (k === 2) assert.ok(o > 25, '그대로 합치면 흔적이 남는다 ' + o); }
  assert.ok(spot(m, at[1], y) - spot(fix, at[1], y) > 20, '기준 사진의 사람은 남는다');
});

test('HDR: 한 장의 색을 크게 바꿔도 움직인 것으로 보지 않는다', () => {
  const w = 360, h = 240, color = (a, b) => (b < -20 ? [.25, .3, .38] : a < -90 && b < 50 ? [.6, .14, .08] : a > 70 && b < 50 ? [.3, .1, .06] : b > 70 ? [.1, .15, .05] : [.5, .48, .45]).map(v => v * (.5 + tone(a, b) / 255)); // 하늘, 빨간 집, 지붕, 풀, 벽
  const snap = (ev, tint, who) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const a = x - w / 2, b = y - h / 2; let c = Math.hypot(a - who, b) < 14 ? [.02, .6, .02] : color(a, b); if (tint) { const l = (c[0] + c[1] + c[2]) / 3; c = c.map((v, q) => Math.max(0, l + (v - l) * 1.5) * [1.1, .8, 1.1][q]); } for (let q = 0; q < 3; q++) d[o + q] = film(c[q] * 2 ** ev); d[o + 3] = 255; } return { w, h, d }; };
  for (const edited of [false, true]) { const m = new D.Mix([snap(-1.5, false, -90), snap(0, edited, 0), snap(1.5, false, 90)].map(cells), 1, w, h).run({}); for (const [k, who] of [[0, -90], [2, 90]]) { const g = m.ghost[k]; assert.ok(g, k + '번에서 움직인 것을 찾는다'); let wrong = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = x - w / 2, b = y - h / 2; if (Math.hypot(a - who, b) > 45 && Math.hypot(a, b) > 45 && g.m[y * w + x] > .5) wrong++; } assert.ok(wrong < w * h * .02, k + '번에서 잘못 본 곳 ' + wrong / w / h); for (const x of [who, 0]) assert.ok(g.m[h / 2 * w + w / 2 + x] > .9, k + '번에서 놓친 것 ' + x); } }
});

test('파노라마: 화각과 방향을 찾고, 밝기가 달라도 이음매 없이 잇고, 이어지지 않는 사진은 뺀다', () => {
  const w = 600, h = 420, F = 620, yaw = [-.36, 0, .37], bright = [1.12, 1, .9];
  const view = (r, k) => shot(w, h, (a, b) => { const c = Math.cos(r), s = Math.sin(r), X = c * a + s * F, Z = -s * a + c * F; return k * tone(X / Z * F, b / Z * F); });
  const l = [...yaw.map((r, i) => view(r, bright[i])), shot(w, h, (a, b) => tone(a * 1.3 + 3000, b * 1.3 + 2000))], p = Q.solvePano(l);
  assert.deepEqual(p.used, [0, 1, 2]); for (const i of p.used) assert.ok(Math.abs(p.cams[i].f / (F / 300) - 1) < .02, '화각 ' + p.cams[i].f);
  const look = p.used.map(i => Math.atan2(p.cams[i].R[2], p.cams[i].R[8])); assert.ok(Math.abs(look[1] - look[0] - .36) < .01 && Math.abs(look[2] - look[1] - .37) < .01, String(look));
  const lay = Q.layout(p, l), sm = Q.seams(p, lay, l, 2e5); assert.equal(lay.kind, 'wide'); assert.equal(Q.layout(p, l, 'flat').kind, 'flat');
  assert.ok(sm.gain[0][0] < sm.gain[1][0] && sm.gain[1][0] < sm.gain[2][0]); for (const i of [0, 1, 2]) assert.ok(sm.at.includes(i));
  // 결과를 무늬와 견준다. 전체 밝기만 맞추면 어디든 거의 같아야 한다
  const [x0, y0, W, H] = Q.inner(sm); assert.ok(W > sm.W * .9 && H > sm.H * .6); let k = 0, n = 0; const off = look[1], pts = [];
  for (let y = y0 + 3; y < y0 + H - 3; y += 3) for (let x = x0 + 3; x < x0 + W - 3; x += 3) { const u = lay.box[0] + (x + .5) / sm.s - off, v = lay.box[1] + (y + .5) / sm.s, t = tone(Math.tan(u) * F, v / Math.cos(u) * F), o = (y * sm.W + x) * 3, g = sm.mix[o] + sm.fix[o]; pts.push([t, g]); k += g / t; n++; }
  k /= n; const err = pts.reduce((s, [t, g]) => s + Math.abs(g - t * k), 0) / n; assert.ok(err < 7, '평균 차이 ' + err);
});

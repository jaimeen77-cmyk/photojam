// 마스크 확인. engine: 보정 엔진이 마스크를 제자리에 제대로 그리는지 픽셀로 본다. pc, phone: 화면에서 마스크를 만들고 고친다.
const assert = require('node:assert/strict'), path = require('node:path');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });

async function engine(page) {
  const r = await page.evaluate(() => {
    const W = 400, H = 200, src = document.createElement('canvas'); src.width = W; src.height = H; const x = src.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, W, H); x.fillStyle = '#3060c0'; x.fillRect(300, 0, 100, 100); // 회색 바탕, 오른쪽 위에 파란 칸
    const E = new PhotoEngine(document.createElement('canvas')); E.setImage(src);
    const Z = { exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, srad: 1, sdet: 25, smask: 0, nl: 0, nd: 50, nc: 0, fp: 0, fg: 0, glow: 0, glr: 50, rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    let n = 0; const part = (kind, o) => ({ id: 'p' + ++n, kind, op: 'add', inv: false, ...o }), mask = (parts, o) => ({ id: 'm' + ++n, inv: false, off: false, amt: 100, adj: { exp: 2 }, parts, ...o });
    const see = (masks, pts, P = {}) => { const p = { ...Z, ...P, masks }, { w, h } = E.outSize(p), px = E.read(p, w, h); return pts.map(([u, v]) => px[(Math.floor(v * h) * w + Math.floor(u * w)) * 4]); };
    const lin = o => part('linear', { x1: .25, y1: .5, x2: .75, y2: .5, ...o }), rad = o => part('radial', { x: .25, y: .5, rx: .1, ry: .1, a: 0, fe: 0, ...o });
    const dab = (p, o) => ({ id: 's' + ++n, r: .05, fe: 0, flow: 100, au: false, er: false, p, ...o }), at = [[.1, .5], [.25, .5], [.5, .5], [.7, .9]], out = {};
    out.old = see(undefined, at); out.none = see([], at);
    out.linear = see([mask([lin()])], [[.1, .5], [.5, .5], [.9, .9]]);
    out.radial = see([mask([rad()])], at); out.radialInv = see([mask([rad({ inv: true })])], at); out.maskInv = see([mask([rad()], { inv: true })], at);
    out.off = see([mask([rad()], { off: true })], at); out.half = see([mask([rad()], { amt: 50 })], at);
    out.sub = see([mask([lin({ x1: .98, x2: .99 }), rad({ op: 'sub' })])], at); out.int = see([mask([lin({ x1: .24, x2: .26 }), rad({ op: 'int' })])], [[.2, .5], [.3, .5], [.1, .5]]);
    out.color = see([mask([part('color', { tol: 20, picks: [E.pick(.9, .2)] })])], [[.9, .2], [.1, .5]]);
    out.lum = see([mask([part('lum', { lo: 55, hi: 100, flo: 0, fhi: 0 })])], [[.9, .2], [.1, .5]]);
    // 붓질은 이어서 늘어나도, 처음부터 다시 그려도 같아야 한다
    const b = part('brush', { strokes: [dab([.2, .5])] }), m = mask([b]); see([m], at); b.strokes[0].p.push(.3, .5); b.strokes = [...b.strokes, dab([.5, .5, .55, .5])]; out.brush = see([m], at);
    b.strokes = [...b.strokes, dab([.5, .5], { er: true })]; out.erased = see([m], at); b.strokes = b.strokes.slice(0, 2); out.undone = see([m], at);
    out.auto = see([mask([part('brush', { strokes: [dab([.72, .25], { r: .1, au: true })] })])], [[.72, .25], [.78, .25]]);
    // 돌리고 자르고 기울여도 사진의 같은 자리에 붙어 있다
    for (const P of [{ rot: 1 }, { rot: 3, flip: 1 }, { angle: 7 }, { flip: 1, angle: -5, crop: { x: .1, y: .2, w: .7, h: .6 } }, { pv: 30, ph: -20, dist: 40 }]) {
      const p = { ...Z, ...P }, [u, v] = E.fromSrc(p, .25, .5), back = E.toSrc(p, u, v); (out.moved ??= []).push({ px: see([mask([rad({ rx: .03, ry: .03 })])], [[u, v], [.5, .5]], P), back }); }
    const big = see([mask([rad()])], [[.25, .5]]); out.gl = E.gl.getError(); out.big = big; out.blur = see([mask([rad({ x: .75, y: .5, rx: .05, ry: .05 })], { adj: { shp: -100 } })], [[.75, .3]]);
    // RAW처럼 어둡게 기록된 16비트 사진에서도 고른 색과 밝기가 맞는다
    const raw = new Uint16Array(W * H * 3); for (let i = 0; i < W * H; i++) raw.set(i % W < 200 ? [16000, 16000, 16000] : [20000, 8000, 4000], i * 3);
    E.setRaw16(raw, W, H); const dim = see([], [[.25, .5], [.75, .5]]), hit = see([mask([part('color', { tol: 20, picks: [E.pick(.75, .5)] })], { adj: { exp: -2 } })], [[.25, .5], [.75, .5]]); out.raw = [E.base, dim, hit, E.gl.getError()];
    E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  });
  const G = 128, near = (a, b, t = 2) => Math.abs(a - b) <= t, lit = v => v > 200, plain = v => near(v, G);
  assert.deepEqual(r.old, r.none, '마스크가 없던 때의 보정값도 그대로 열린다'); assert.ok(r.none.every(plain));
  assert.ok(lit(r.linear[0]) && plain(r.linear[2]) && r.linear[1] > 140 && r.linear[1] < r.linear[0], '선형 ' + r.linear);
  assert.ok(lit(r.radial[1]) && plain(r.radial[0]) && plain(r.radial[2]), '방사형 ' + r.radial);
  for (const k of ['radialInv', 'maskInv', 'sub']) assert.ok(plain(r[k][1]) && lit(r[k][0]) && lit(r[k][2]), k + ' ' + r[k]);
  assert.ok(r.off.every(plain), '끈 마스크'); assert.ok(r.half[1] > 150 && r.half[1] < r.radial[1], '세기');
  assert.ok(lit(r.int[0]) && plain(r.int[1]) && plain(r.int[2]), '교차 ' + r.int);
  assert.ok(r.color[0] > 60 && plain(r.color[1]), '색상 범위 ' + r.color); assert.ok(near(r.lum[0], 48) && lit(r.lum[1]), '밝기 범위 ' + r.lum);
  assert.ok(lit(r.brush[1]) && lit(r.brush[2]) && plain(r.brush[0]), '붓 ' + r.brush); assert.ok(plain(r.erased[2]) && lit(r.erased[1]), '지우기'); assert.deepEqual(r.undone, r.brush, '되돌리기');
  assert.ok(lit(r.auto[0]) && near(r.auto[1], 48), '자동 마스크 ' + r.auto);
  for (const m of r.moved) { assert.ok(lit(m.px[0]), JSON.stringify(m)); assert.ok(near(m.back[0], .25, 1e-6) && near(m.back[1], .5, 1e-6)); }
  assert.ok(r.raw[0] > 0 && near(r.raw[1][0], r.raw[2][0]) && r.raw[2][1] < r.raw[1][1] - 40 && r.raw[3] === 0, 'RAW ' + JSON.stringify(r.raw));
  assert.ok(near(r.big[0], r.radial[1]), '다시 그려도 같다');
  assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

// 마스크마다 주는 색상 혼합, 포인트 색상, 신비로운 효과, 글로우
async function effects(page) {
  const r = await page.evaluate(async () => {
    const W = 600, H = 400, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H), out = { fx: {} };
    g.addColorStop(0, '#5a78b4'); g.addColorStop(.6, '#e6be8c'); g.addColorStop(1, '#1c211c'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (const [u, k] of [[60, '#c03028'], [140, '#309040'], [420, '#c03028'], [500, '#309040']]) { x.fillStyle = k; x.fillRect(u, 40, 50, 50); }
    const E = new PhotoEngine(document.createElement('canvas')); E.setImage(c);
    const Z = o => ({ exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, ...o }), read = P => E.read(P, W, H), base = read(Z());
    let n = 0; const all = () => [{ id: 'p' + ++n, kind: 'lum', op: 'add', inv: false, lo: 0, hi: 100, flo: 0, fhi: 0 }], left = () => [{ id: 'p' + ++n, kind: 'linear', op: 'add', inv: false, x1: .499, y1: .5, x2: .501, y2: .5 }], mask = (adj, parts = left(), o) => ({ id: 'm' + ++n, inv: false, off: false, amt: 100, adj, parts, ...o });
    const half = (a, b, u0, u1) => { let s = 0, k = 0; for (let v = 0; v < H; v++) for (let u = u0; u < u1; u++) for (let i = 0; i < 3; i++) { s += Math.abs(a[(v * W + u) * 4 + i] - b[(v * W + u) * 4 + i]); k++; } return s / k; }, at = (p, u, v) => [...p.slice((v * W + u) * 4, (v * W + u) * 4 + 3)];
    const red = [192, 48, 40].map(v => v / 255), pts = [{ c: PhotoEngine.okLab(red), rgb: [192, 48, 40], h: 100, s: 0, l: 0, v: 0, r: 40 }];
    const FX = { mix: { sa0: -100, hue3: 80, lu5: 40 }, pts: { pts }, my: { my: 70, mys: 30, myw: 20 }, soft: { lga: 70 }, glow: { lga: 70, lgt: 1, lgs: 80 }, orton: { lga: 70, lgt: 2, lgb: 20, lgc: 20 }, sorton: { lga: 70, lgt: 3, lgs: 0, lgw: 40 } };
    for (const k in FX) { const P = Z({ masks: [mask(FX[k])] }), p = read(P), whole = read(Z({ masks: [mask(FX[k], all())] })), glob = read(Z(FX[k]));
      const T = { ...P, angle: 4, crop: { x: .05, y: .1, w: .8, h: .8 } }, s = await E.render(T), w = s.canvas.width, h = s.canvas.height, a = s.canvas.getContext('2d').getImageData(0, 0, w, h).data, b = E.read(T, w, h); let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
      out.fx[k] = { on: half(base, p, 0, 290), off: half(base, p, 310, W), whole: half(whole, glob, 0, W), save: d }; }
    // 마스크 여러 개가 저마다 다른 값을 쓴다. 끈 마스크와 세기 0은 아무것도 하지 않는다
    const two = read(Z({ masks: [mask({ exp: 0 }), mask({ sa0: -100 }), mask({ hue3: 100 }, left().map(p => ({ ...p, inv: true })))] })); out.two = [at(two, 85, 65), at(two, 445, 65), at(two, 165, 65), at(two, 525, 65), at(base, 85, 65), at(base, 165, 65)];
    out.none = [half(base, read(Z({ masks: [mask(FX.my, left(), { off: true })] })), 0, W), half(base, read(Z({ masks: [mask(FX.my, left(), { amt: 0 })] })), 0, W)]; out.half = half(base, read(Z({ masks: [mask(FX.glow, left(), { amt: 50 })] })), 0, 290);
    const many = Z({ masks: Array.from({ length: 16 }, (_, i) => mask({ my: 20, lga: 20, lgs: i * 6, sa0: 10, pts: Array(6).fill(pts[0]) })) }); read(many); read(Z({ lga: 40, my: 40, masks: many.masks.slice(0, 2) })); out.gl = E.gl.getError();
    E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  });
  console.log('마스크 효과:', JSON.stringify(r));
  for (const [k, v] of Object.entries(r.fx)) { assert.ok(v.on > .1, k + ' 고른 곳이 바뀐다 ' + v.on); assert.equal(v.off, 0, k + ' 밖은 그대로다'); assert.ok(v.whole < .6, k + ' 전체를 고르면 사진 전체에 준 것과 같다 ' + v.whole); assert.ok(v.save <= 3, k + ' 저장한 사진이 화면과 같다 ' + v.save); }
  const [ra, rb, ga, gb, R, G] = r.two, gray = c => Math.max(...c) - Math.min(...c), far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  assert.ok(gray(ra) < 12 && far(rb, R) <= 1 && far(ga, G) <= 1 && far(gb, G) > 20, '마스크마다 색이 따로다 ' + JSON.stringify(r.two)); assert.deepEqual(r.none, [0, 0]); assert.ok(r.half > 0 && r.half < r.fx.glow.on, '마스크 세기'); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

const kind = (page, t) => page.click(`#maskKinds button:text-is("${t}")`);
const names = page => page.$$eval('#maskList .mk .nm', l => l.map(b => b.textContent));

async function pc(page) {
  const b = await (await page.$('#stage')).boundingBox(), at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
  const drag = async (p, q) => { await page.mouse.move(...at(...p)); await page.mouse.down(); await page.mouse.move(...at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), { steps: 4 }); await page.mouse.move(...at(...q), { steps: 4 }); await page.mouse.up(); };
  await page.keyboard.press('m'); assert.ok(await page.isVisible('#maskKinds'));
  await kind(page, '선형'); await drag([.5, .2], [.5, .5]); assert.deepEqual(await names(page), ['마스크 1']);
  await page.fill('#m_expN', '-1.5'); await page.press('#m_expN', 'Tab'); assert.equal(await page.isChecked('#maskSee'), false, '보정하면 빨간 표시가 꺼진다');
  await page.click('#maskNew'); await kind(page, '방사형'); await drag([.5, .5], [.65, .65]);
  const top = async s => (await page.locator(s).boundingBox()).y; // 고르는 칸은 누른 단추 쪽에, 새 마스크는 그 아래에 있다
  for (const t of ['더하기', '빼기', '교차']) { await page.click(`#maskList button:text-is("${t}")`); const y = [await top(`#maskList button:text-is("${t}")`), await top('#maskKinds'), await top('#maskNew')]; assert.ok(y[0] < y[1] && y[1] < y[2], t + ' 단추 차례 ' + y); }
  await shot(page, '65-마스크 교차 고르기'); await page.click('#maskList .mk:not(.on) .nm'); assert.equal(await page.isVisible('#maskKinds'), false); await page.click('#maskList .mk:not(.on) .nm');
  await page.click('#maskList button:text-is("빼기")'); await kind(page, '브러시'); await drag([.45, .5], [.55, .5]);
  assert.equal(await page.locator('#maskList .mp').count(), 2); assert.deepEqual(await names(page), ['마스크 1', '마스크 2']);
  await page.click('#maskNew'); await kind(page, '색상 범위'); await page.mouse.click(...at(.5, .4)); await page.click('#maskNew'); await kind(page, '밝기 범위'); assert.equal((await names(page)).length, 4);
  await page.click('#undo'); await page.click('#undo'); assert.equal((await names(page)).length, 2, '실행 취소'); await page.click('#redo'); assert.equal((await names(page)).length, 3);
  await page.click('#maskList .mk:nth-of-type(1) .nm'); assert.equal(await page.inputValue('#m_expN'), '-1.5', '마스크마다 보정값이 따로다');
  // 색상 혼합, 포인트 색상, 신비로운 효과, 글로우
  const open = s => page.click(`[data-s=${s}] .fold`), set = async (k, v) => { await page.fill(`#${k}N`, v); await page.press(`#${k}N`, 'Tab'); }, changed = () => page.$$eval('#maskAdj .acc.changed', l => l.map(s => s.dataset.s));
  assert.equal(await page.locator('#maskAdj .acc .body:visible').count(), 0, '처음에는 닫혀 있다'); await open('m_mix'); assert.equal(await page.locator('#maskAdj .acc .s:visible').count(), 3, '고른 색의 막대 세 개'); await page.click('#maskAdj .chips button:nth-child(4)'); await set('m_hue3', '40');
  await page.click('#m_mixAim'); await page.mouse.move(...at(.5, .4)); await page.mouse.down(); await page.mouse.move(...at(.5, .25), { steps: 4 }); await page.mouse.up(); assert.ok(await page.$$eval('[id^=m_sa][type=range]', l => l.some(i => i.id !== 'm_sat' && +i.value > 0)), '사진에서 끌면 채도가 오른다'); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('#aim'), false); assert.ok(await page.isVisible('#maskList'), 'Esc는 고르기만 끈다');
  await page.click('#m_ptPick'); await page.mouse.click(...at(.5, .4)); assert.equal(await page.locator('#m_ptList button').count(), 1); await set('m_pt_s', '60'); await shot(page, '66-마스크 색상 혼합');
  await open('m_mystic'); await set('m_my', '40'); await open('m_glow'); await page.selectOption('#m_lgt', '2'); assert.equal(await page.inputValue('#m_lgaN'), '50', '종류를 고르면 바로 보인다'); await set('m_lgs', '0'); assert.deepEqual(await changed(), ['m_mix', 'm_mystic', 'm_glow']); await page.locator('[data-s=m_glow]').scrollIntoViewIfNeeded(); await shot(page, '67-마스크 글로우');
  await page.click('#maskList .mk .nm >> nth=1'); assert.deepEqual(await changed(), [], '다른 마스크에는 없다'); await page.click('#maskList .mk .nm >> nth=0'); assert.equal(await page.inputValue('#m_lgt'), '2'); assert.equal(await page.inputValue('#m_lgsN'), '0'); assert.equal(await page.inputValue('#m_pt_sN'), '60');
  await page.click('[data-s=m_glow] .reset'); assert.equal(await page.inputValue('#m_lgaN'), '0'); assert.equal(await page.inputValue('#m_lgsN'), '50'); assert.equal(await page.inputValue('#m_myN'), '40'); await page.click('#undo'); assert.equal(await page.inputValue('#m_lgaN'), '50', '실행 취소'); assert.equal(await page.inputValue('#m_expN'), '-1.5');
  await page.keyboard.press('Escape'); assert.equal(await page.isVisible('#maskList'), false); assert.ok(await page.locator('#tabs [data-t=mask].has').count(), '마스크가 있으면 탭에 점이 찍힌다');
}

async function phone(page) {
  await page.tap('#tabs [data-t=mask]'); const b = await (await page.$('#stage')).boundingBox(), cdp = await page.context().newCDPSession(page), pt = (x, y, id = 0) => ({ x: b.x + b.width * x, y: b.y + b.height * y, id });
  const touch = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l });
  await kind(page, '브러시'); await touch('touchStart', pt(.3, .4)); for (let i = 1; i < 6; i++) await touch('touchMove', pt(.3 + i * .06, .4)); await touch('touchEnd');
  assert.equal(await page.textContent('#maskHint'), '', '칠하면 안내가 사라진다'); await page.click('#undo'); assert.notEqual(await page.textContent('#maskHint'), ''); await page.click('#redo');
  // 두 손가락은 칠하지 않고 확대한다
  await touch('touchStart', pt(.4, .5)); await touch('touchStart', pt(.4, .5), pt(.6, .5, 1)); for (let i = 1; i < 6; i++) await touch('touchMove', pt(.4 - i * .05, .5), pt(.6 + i * .05, .5, 1)); await touch('touchEnd');
  await page.waitForTimeout(300); assert.equal(await page.textContent('#zoom'), '화면 맞춤', '확대됐다'); await page.click('#zoom');
  await page.click('#undo'); assert.notEqual(await page.textContent('#maskHint'), '', '확대는 붓질로 남지 않는다'); await page.click('#redo');
  for (const s of ['m_mix', 'm_mystic', 'm_glow']) { await page.tap(`[data-s=${s}] .fold`); await page.locator(`[data-s=${s}]`).scrollIntoViewIfNeeded(); await shot(page, '68-휴대폰 ' + s); }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('panel').scrollWidth <= document.getElementById('panel').clientWidth), '옆으로 넘치지 않는다');
}
// 진짜 모델로 예시 사진에서 피사체를 고르고, 사람과 하늘은 없다고 답하는지 본다
async function ai(page) {
  await page.keyboard.press('m'); const wait = (f, a) => page.waitForFunction(f, a, { timeout: 120000 }), n = await page.locator('#maskList .mk').count();
  await page.click('#maskNew'); await kind(page, '피사체'); await wait(k => document.querySelectorAll('#maskList .mk').length === k, n + 1); assert.equal(await page.textContent('#maskList .mp .nm'), '피사체');
  await page.click('#maskNew'); await kind(page, '인물'); await wait(() => /찾지 못했어요/.test(document.getElementById('msg').textContent)); assert.equal(await page.locator('#maskList .mk').count(), n + 1);
  await page.keyboard.press('Escape'); if (await page.isVisible('#maskList')) await page.keyboard.press('Escape');
}
module.exports = { engine, effects, pc, phone, ai };

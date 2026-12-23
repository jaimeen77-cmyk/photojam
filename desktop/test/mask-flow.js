// 마스크 확인. engine: 보정 엔진이 마스크를 제자리에 제대로 그리는지 픽셀로 본다. pc, phone: 화면에서 마스크를 만들고 고친다.
const assert = require('node:assert/strict');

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

const kind = (page, t) => page.click(`#maskKinds button:text-is("${t}")`);
const names = page => page.$$eval('#maskList .mk .nm', l => l.map(b => b.textContent));

async function pc(page) {
  const b = await (await page.$('#stage')).boundingBox(), at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
  const drag = async (p, q) => { await page.mouse.move(...at(...p)); await page.mouse.down(); await page.mouse.move(...at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), { steps: 4 }); await page.mouse.move(...at(...q), { steps: 4 }); await page.mouse.up(); };
  await page.keyboard.press('m'); assert.ok(await page.isVisible('#maskKinds'));
  await kind(page, '선형'); await drag([.5, .2], [.5, .5]); assert.deepEqual(await names(page), ['마스크 1']);
  await page.fill('#m_expN', '-1.5'); await page.press('#m_expN', 'Tab'); assert.equal(await page.isChecked('#maskSee'), false, '보정하면 빨간 표시가 꺼진다');
  await page.click('#maskNew'); await kind(page, '방사형'); await drag([.5, .5], [.65, .65]);
  await page.click('#maskList button:text-is("빼기")'); await kind(page, '브러시'); await drag([.45, .5], [.55, .5]);
  assert.equal(await page.locator('#maskList .mp').count(), 2); assert.deepEqual(await names(page), ['마스크 1', '마스크 2']);
  await page.click('#maskNew'); await kind(page, '색상 범위'); await page.mouse.click(...at(.5, .4)); await page.click('#maskNew'); await kind(page, '밝기 범위'); assert.equal((await names(page)).length, 4);
  await page.click('#undo'); await page.click('#undo'); assert.equal((await names(page)).length, 2, '실행 취소'); await page.click('#redo'); assert.equal((await names(page)).length, 3);
  await page.click('#maskList .mk:nth-of-type(1) .nm'); assert.equal(await page.inputValue('#m_expN'), '-1.5', '마스크마다 보정값이 따로다');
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
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('panel').scrollWidth <= document.getElementById('panel').clientWidth), '옆으로 넘치지 않는다');
}
// 진짜 모델로 예시 사진에서 피사체를 고르고, 사람과 하늘은 없다고 답하는지 본다
async function ai(page) {
  await page.keyboard.press('m'); const wait = (f, a) => page.waitForFunction(f, a, { timeout: 120000 }), n = await page.locator('#maskList .mk').count();
  await page.click('#maskNew'); await kind(page, '피사체'); await wait(k => document.querySelectorAll('#maskList .mk').length === k, n + 1); assert.equal(await page.textContent('#maskList .mp .nm'), '피사체');
  await page.click('#maskNew'); await kind(page, '인물'); await wait(() => /찾지 못했어요/.test(document.getElementById('msg').textContent)); assert.equal(await page.locator('#maskList .mk').count(), n + 1);
  await page.keyboard.press('Escape'); if (await page.isVisible('#maskList')) await page.keyboard.press('Escape');
}
module.exports = { engine, pc, phone, ai };

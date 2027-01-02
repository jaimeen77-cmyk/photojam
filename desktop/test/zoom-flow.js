// 확대 비율 확인. pc, phone: 보이는 숫자가 원본에서의 비율과 같은지, 고르기, 맞춤보다 작게, 휠, 아주 크게 확대했을 때의 그림, 절반 크기로 연 RAW.
const assert = require('node:assert/strict'), path = require('node:path');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const calm = page => page.waitForTimeout(300), text = (page, s) => page.$eval(s, e => e.selectedOptions[0].textContent), lit = page => page.$$eval('#applied .zoomBar button', l => l.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent).join());
// 화면에 그린 자리를 엔진에서 엿본다. out: 연 사진의 크기, w: 화면에서의 크기
const spy = page => page.evaluate(() => { const o = PhotoEngine.prototype, f = o.draw; if (self.drawn) return; self.drawn = {}; o.draw = function (P, b, full, show) { if (b.fit) self.drawn = { k: b.k, fit: b.fit, w: b.w, out: this.outSize(P).w }; return f.call(this, P, b, full, show); }; });
const state = page => page.evaluate(() => self.drawn), toFit = async page => { if (await page.textContent('#zoom') === '화면 맞춤') await page.evaluate(() => document.getElementById('zoom').click()); await calm(page); };
const pick = async (page, s, label) => { await page.selectOption(s, { label }); await calm(page); };

// real: 연 사진의 점 하나가 원본의 몇 점인지
async function steps(page, s, real = 1) {
  await spy(page); await pick(page, s, '66%'); await pick(page, s, '맞춤'); const fit = await state(page), p = fit.w / fit.out / real * 100;
  assert.ok(Math.abs(parseFloat(await text(page, s)) - p) < .6, `맞춤에서도 숫자가 나온다 ${await text(page, s)} ${p}`);
  for (const n of [100, 33, 6, 200, 1600, 66]) { await pick(page, s, n + '%'); const v = await state(page); assert.equal(await text(page, s), n + '%'); assert.ok(Math.abs(v.w / (v.out * real) - n / 100) < .01 * n / 100 + 1 / v.out, n + ' ' + JSON.stringify(v)); }
  assert.equal(await page.evaluate(() => document.activeElement.matches('select')), false, '고른 뒤에 글쇠가 다시 듣는다');
  await pick(page, s, '맞춤'); assert.equal((await state(page)).w, fit.w); return fit;
}
// 그릴 수 있는 크기를 넘으면 보이는 부분만 그린다. 그림은 통째로 그린 것과 같아야 한다
async function part(page) {
  const d = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 500; c.height = 400; const E = new PhotoEngine(c), gl = E.gl; E.setImage(await createImageBitmap(await (await fetch('sample.jpg')).blob()));
    const p = { crop: { x: .1, y: .1, w: .8, h: .8 }, masks: [], erase: [], eyes: [], pts: [], rot: 0, flip: 0, lens: 0, ca: 0, angle: 0, pv: 0, ph: 0, pf: 0, exp: .5, vig: -60 }, o = E.outSize(p), b = { x: -900, y: -500, w: 5000, h: Math.round(5000 * o.h / o.w) };
    const take = n => { E.span = n; E.draw(p, b, false, -1); const a = new Uint8Array(500 * 400 * 4); gl.readPixels(0, 0, 500, 400, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }, a = take(1e9), q = take(100);
    let m = 0, lo = 255, hi = 0; for (let i = 0; i < a.length; i++) { m = Math.max(m, Math.abs(a[i] - q[i])); if (i % 4 < 3) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } } gl.getExtension('WEBGL_lose_context')?.loseContext(); return { m, lo, hi }; });
  assert.ok(d.m <= 2 && d.hi - d.lo > 40, JSON.stringify(d)); await calm(page);
}

async function pc(page) {
  const wide = await page.evaluate(() => innerWidth >= 1100 && document.getElementById('applied').offsetWidth > 0), s = wide ? '#applied .zoomNow' : '#zoomChip .zoomNow';
  assert.equal(await page.isVisible('#zoomChip'), !wide, '한 곳에만 나온다'); const fit = await steps(page, s); await part(page);
  if (wide) { const y = await page.evaluate(() => [document.querySelector('#applied .zoomBar'), document.getElementById('appliedTitle')].map(e => e.getBoundingClientRect().bottom)); assert.ok(y[0] < y[1], '적용한 보정 위에 있다');
    for (const t of ['200%', '100%', '맞춤']) { await page.click(`#applied .zoomBar button:text-is("${t}")`); await calm(page); assert.equal(await lit(page), t); } }
  // 휠: 목록에 없는 비율도 숫자로 나오고, 맞춤보다 작게 한 뒤에는 거기서부터 커진다
  const b = await page.locator('#view').boundingBox(), at = [b.x + b.width / 2, b.y + b.height / 3]; await page.mouse.move(...at); await page.mouse.wheel(0, -300); await calm(page);
  const z = await state(page); assert.ok(z.k > fit.fit); assert.equal(await text(page, s), Math.round(z.k * 100) + '%'); await shot(page, '74-확대 비율');
  await page.mouse.wheel(0, 9000); await calm(page); assert.equal((await state(page)).w, fit.w, '휠로는 맞춤까지만 작아진다');
  await pick(page, s, '6%'); await page.mouse.move(...at); await page.mouse.wheel(0, -100); await calm(page); const up = await state(page); assert.ok(up.k > .06 && up.k < fit.fit, '작은 데서 이어서 커진다'); await toFit(page);
  // 자르는 동안에는 바꿀 수 없다
  await page.click('#tabs [data-t=crop]'); await calm(page); assert.equal(await page.isDisabled('#applied .zoomNow'), true); await page.click('#tabs [data-t=edit]'); await calm(page); assert.equal(await page.isDisabled('#applied .zoomNow'), false);
}

async function phone(page) {
  assert.ok(await page.isVisible('#zoomChip')); await steps(page, '#zoomChip .zoomNow'); await shot(page, '75-확대 비율 휴대폰');
  const r = await page.evaluate(() => ['zoomChip', 'appliedBtn', 'stage'].map(i => document.getElementById(i).getBoundingClientRect().toJSON())); assert.ok(r[0].bottom <= r[1].top && r[0].left >= r[2].left && r[0].height >= 40, '적용한 보정 단추 위 ' + JSON.stringify(r));
  await toFit(page);
}
// 안드로이드에서는 RAW를 절반 크기로 연다. 그때도 원본 크기를 기준으로 센다. file: 시험할 RAW(없으면 만든 DNG)
async function half(browser, host, dng, file = { name: '절반.dng', mimeType: 'image/x-adobe-dng', buffer: dng(3000, 2000, 1) }) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile' }); await host.attach(page); await page.goto(host.url);
  await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent, null, { timeout: 60000 }); await page.setInputFiles('#file', file); await page.waitForFunction(() => /절반 크기로/.test(document.getElementById('msg').textContent), null, { timeout: 60000 });
  if (await page.evaluate(() => document.body.classList.contains('treeOn'))) await page.click('#treeBtn'); await calm(page);
  const s = '#zoomChip .zoomNow'; await steps(page, s, 2); await page.tap('#zoom'); await calm(page); assert.equal(await text(page, s), '100%'); await shot(page, '76-절반 RAW 100% 휴대폰'); await toFit(page); await shot(page, '77-확대 비율 맞춤 휴대폰'); await page.close();
}
module.exports = { pc, phone, half };

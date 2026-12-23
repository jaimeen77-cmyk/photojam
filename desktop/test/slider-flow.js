// 조절 막대 확인. phone: 손가락으로 선을 누르거나 넘겨도 값이 그대로이고, 손잡이만 움직이며, 두 번 누르면 초기화되고, 위아래 단추로 넘어간다. pc: 마우스로 두 번 누르기.
const assert = require('node:assert/strict'), path = require('node:path'), fold = require('./fold.js');
const value = (page, k) => page.inputValue(`#${k}N`), top = page => page.evaluate(() => document.getElementById('panel').scrollTop);
// 막대 위의 자리. f를 주지 않으면 손잡이의 가운데
const spot = (page, k, f) => page.evaluate(([k, f]) => { const r = document.getElementById(k), b = r.getBoundingClientRect(); return [b.x + 10 + (b.width - 20) * (f ?? (r.value - r.min) / (r.max - r.min)), b.y + b.height / 2]; }, [k, f]);
const same = (page, k, v, what) => page.waitForFunction(([k, v]) => document.getElementById(k + 'N').value === v, [k, v], { timeout: 5000 }).catch(async () => assert.equal(await value(page, k), v, what));
const set = async (page, k, v) => { await page.fill(`#${k}N`, String(v)); await page.press(`#${k}N`, 'Tab'); };

async function pc(page) {
  assert.equal(await page.isVisible('#pager'), false, '마우스로 쓰는 화면에는 넘기기 단추가 없다');
  for (const [k, v, def] of [['exp', 2, '0'], ['sdet', 80, '25']]) { await set(page, k, v); await page.locator('#' + k).scrollIntoViewIfNeeded(); await page.mouse.dblclick(...await spot(page, k)); assert.equal(await value(page, k), def, k + ' 두 번 누르기'); }
  await page.locator('#con').scrollIntoViewIfNeeded(); const [x, y] = await spot(page, 'con'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y, { steps: 4 }); await page.mouse.up(); assert.ok(+await value(page, 'con') > 20, '마우스로 끌기'); await page.click('#resetAll');
}

async function phone(page) {
  const cdp = await page.context().newCDPSession(page), send = (type, p, timestamp) => cdp.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  const swipe = async (a, b, n = 10) => { await send('touchStart', a); for (let i = 1; i <= n; i++) { await send('touchMove', [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); await page.waitForTimeout(16); } await send('touchEnd'); await page.waitForTimeout(300); };
  const touch = async p => { await send('touchStart', p); await send('touchEnd'); }, all = () => page.evaluate(() => [...document.querySelectorAll('.s input[type=range]')].map(i => i.id + i.value).join());
  // 두 번 누르기. 느린 기계에서도 누른 간격이 같도록 누른 시각을 정해서 보낸다
  const twice = async p => { await page.waitForTimeout(250); const t = Date.now() / 1000 - .2; for (const [k, at] of [['touchStart', 0], ['touchEnd', .04], ['touchStart', .13], ['touchEnd', .17]]) await send(k, k === 'touchStart' && p, t + at); };
  await fold.only(page, 'basic'); const before = await all(); await page.evaluate(() => document.getElementById('con').scrollIntoView({ block: 'center' }));
  // 선 누르기, 선과 손잡이에서 시작해 위로 넘기기, 선에서 옆으로 끌기
  await touch(await spot(page, 'con', .9)); await page.waitForTimeout(400); assert.equal(await all(), before, '선을 눌러도 그대로');
  for (const f of [.9, .5]) { await page.evaluate(() => { document.getElementById('con').scrollIntoView({ block: 'center' }); }); const from = await top(page), p = await spot(page, 'con', f); await swipe(p, [p[0] + 12, p[1] - 110]); assert.equal(await all(), before, '넘겨도 그대로'); assert.ok(await top(page) > from + 40, '넘어간다 ' + await top(page)); }
  await page.evaluate(() => { document.getElementById('con').scrollIntoView({ block: 'center' }); }); { const p = await spot(page, 'con', .9); await swipe(p, [p[0] - 100, p[1]]); assert.equal(await all(), before, '선에서 옆으로 끌어도 그대로'); }
  // 손잡이 끌기와 되돌리기, 두 번 누르기
  { const p = await spot(page, 'con'); await swipe(p, [p[0] + 70, p[1] + 3]); const v = +await value(page, 'con'); assert.ok(v > 30 && v < 70, '손잡이 끌기 ' + v); await page.tap('#undo'); assert.equal(await value(page, 'con'), '0'); await page.tap('#redo'); assert.equal(+await value(page, 'con'), v); }
  { const p = await spot(page, 'con'); await touch(p); await page.waitForTimeout(600); assert.notEqual(await value(page, 'con'), '0', '한 번은 그대로'); await twice(p); await same(page, 'con', '0', '두 번 누르면 초기화'); }
  await fold.only(page, 'detail'); await set(page, 'sdet', 70); await page.locator('#sdet').scrollIntoViewIfNeeded(); { const p = await spot(page, 'sdet'); await twice(p); await same(page, 'sdet', '25', '항목의 기본값으로'); }
  // 넘기기 단추
  const [up, down] = await page.locator('#pager button').all(); await fold.only(page, 'basic'); await page.waitForTimeout(100); assert.ok(await up.isDisabled() && await down.isEnabled());
  await down.tap(); await page.waitForTimeout(700); const one = await top(page); assert.ok(one > 60, '아래로 ' + one); if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '막대.png') });
  for (let i = 0; i < 12 && await down.isEnabled(); i++) { await down.tap(); await page.waitForTimeout(500); } assert.ok(await down.isDisabled(), '끝까지 내려간다'); assert.ok(await page.evaluate(() => { const a = document.querySelector('.acc[data-s=calib]').getBoundingClientRect(), b = document.getElementById('panel').getBoundingClientRect(); return a.bottom <= b.bottom + 1; }));
  await up.tap(); await page.waitForTimeout(600); assert.ok(await down.isEnabled()); await page.tap('#tabs [data-t=erase]'); await page.waitForTimeout(150); assert.equal(await page.isVisible('#pager'), false, '넘길 것이 없으면 숨는다');
  await page.tap('#tabs [data-t=edit]'); await fold.only(page, 'basic'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않는다'); await cdp.detach();
}
module.exports = { pc, phone };

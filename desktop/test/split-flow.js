// 휴대폰에서 사진과 아래 칸의 경계(split.js) 확인: 끌어서 키우고 줄이기, 아주 작게 끌거나 눌러서 접기, 다시 펴기, 크기 기억
const assert = require('node:assert/strict'), path = require('node:path'), fold = require('./fold.js');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const high = (page, s) => page.evaluate(s => document.querySelector(s).getBoundingClientRect().height, s);
async function finger(page) {
  const cdp = await page.context().newCDPSession(page), send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  const at = () => page.evaluate(() => { const b = document.getElementById('split').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }), rest = () => page.waitForTimeout(250);
  return { at, rest, off: () => cdp.detach(), tap: async () => { await send('touchStart', await at()); await send('touchEnd'); await rest(); },
    drag: async (dy, end = 'touchEnd') => { const [x, y] = await at(); await send('touchStart', [x, y]); for (let i = 1; i <= 8; i++) { await send('touchMove', [x, y + dy * i / 8]); await page.waitForTimeout(16); } await send(end); await rest(); } };
}

// 보정 화면
async function edit(page) {
  const f = await finger(page), stage = () => high(page, '#stage'), panel = () => high(page, 'aside'), shut = async () => !await page.isVisible('#panelBox'), all = () => page.evaluate(() => [...document.querySelectorAll('[data-p=edit] .s input[type=range]')].map(i => i.id + i.value).join());
  await fold.only(page, 'basic'); await f.rest(); const s0 = await stage(), p0 = await panel(), was = await all(); await shot(page, '70-경계 처음');
  await f.drag(70); assert.ok(Math.abs(await stage() - s0 - 70) < 3, '끈 만큼 사진 칸이 커진다 ' + [s0, await stage()]); assert.ok(Math.abs(p0 - await panel() - 70) < 3); const s1 = await stage(); await shot(page, '71-사진 크게');
  assert.ok(await page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), v = document.getElementById('view'); return Math.abs(v.height / Math.min(3, devicePixelRatio) - s.height) < 2; }), '사진도 다시 그린다');
  await f.drag(600); assert.ok(await shut(), '끝까지 내리면 접힌다'); assert.ok(await page.isVisible('#tabs [data-t=edit]'), '탭은 남는다'); const s2 = await stage(); assert.ok(s2 > s1 + 80); await shot(page, '72-보정 칸 접기');
  await page.reload(); await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent && !document.body.matches('.wait'), null, { timeout: 60000 }); await f.rest(); assert.ok(await shut(), '다시 켜도 그대로');
  await page.tap('#tabs [data-t=crop]'); await f.rest(); assert.ok(!await shut(), '탭을 누르면 펴진다'); assert.ok(Math.abs(await stage() - s1) < 3, '접기 전의 크기로 ' + [s1, await stage()]); await page.tap('#tabs [data-t=edit]');
  await f.tap(); assert.ok(await shut(), '누르면 접힌다'); await f.tap(); assert.ok(!await shut() && Math.abs(await stage() - s1) < 3, '다시 누르면 펴진다');
  await f.drag(-600); assert.ok(await stage() >= 138 && await stage() < 160, '사진 칸은 조금 남는다 ' + await stage()); assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)); await shot(page, '73-보정 칸 크게');
  const big = await stage(); await f.drag(100, 'touchCancel'); assert.ok(Math.abs(await stage() - big) < 2, '끌다가 끊기면 되돌린다'); assert.equal(await all(), was, '보정값은 그대로');
  // 크기를 바꾼 뒤에도 적용한 보정 목록이 경계 아래를 꼭 맞게 덮는다
  await page.tap('#appliedBtn'); await f.rest(); assert.ok(await page.evaluate(() => { const a = document.getElementById('applied').getBoundingClientRect(), b = document.querySelector('aside').getBoundingClientRect(); return Math.abs(a.top - b.top) < 3; }), '목록이 보정 칸을 덮는다'); await page.click('#appliedClose');
  await page.focus('#split'); await page.keyboard.press('Enter'); await f.rest(); assert.ok(await shut()); await page.keyboard.press('ArrowUp'); await f.rest(); assert.ok(!await shut(), '글쇠로도 된다');
  await page.evaluate(() => { document.activeElement.blur(); localStorage.removeItem('photojam-split'); }); await page.reload(); await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent && !document.body.matches('.wait'), null, { timeout: 60000 }); await f.rest(); assert.ok(Math.abs(await stage() - s0) < 2, '처음 크기'); await f.off();
}

// 사진 목록. 사진을 한 장 고른 상태에서 부른다
async function list(page) {
  const f = await finger(page), grid = () => high(page, '#grid'), info = () => high(page, '#info'), seen = () => page.evaluate(() => { const g = document.getElementById('grid').getBoundingClientRect(), b = document.querySelector('#grid .cur').getBoundingClientRect(); return [b.top - g.top, g.bottom - b.bottom, b.height]; });
  await page.click('#gridSize [data-v=fit]'); await f.rest(); const g0 = await grid(), [, , h0] = await seen(); await shot(page, '74-목록 경계 처음');
  await f.drag(90); assert.ok(Math.abs(await grid() - g0 - 90) < 3, '끈 만큼 사진 칸이 커진다 ' + [g0, await grid()]); { const [a, b, h] = await seen(); assert.ok(a > -3 && b > -3 && h > h0 + 80, '고른 사진이 커진 칸에 꽉 찬다 ' + [a, b, h, h0]); } await shot(page, '75-목록 사진 크게');
  const g1 = await grid(); await f.drag(600); assert.ok(await page.isVisible('#infoName') && !await page.isVisible('#infoFacts'), '이름만 남는다'); assert.ok(await page.isVisible('#infoClose')); assert.ok(await info() < 60); { const [a, b] = await seen(); assert.ok(a > -3 && b > -3, '고른 사진이 그대로 보인다 ' + [a, b]); } await shot(page, '76-정보 접기');
  await f.tap(); assert.ok(Math.abs(await grid() - g1) < 3 && await page.isVisible('#infoFacts'), '누르면 펴진다'); await f.drag(-600); assert.ok(await grid() >= 88, '사진 칸은 조금 남는다 ' + await grid()); await shot(page, '77-정보 크게');
  await page.click('#infoClose'); assert.equal(await page.isVisible('#split'), false, '정보를 닫으면 경계도 없다'); await page.locator('#grid .cur').click(); await f.rest(); assert.ok(await page.isVisible('#split'));
  await page.evaluate(() => localStorage.removeItem('photojam-split')); await page.click('#gridSize [data-v=mid]'); await f.off();
}
module.exports = { edit, list };

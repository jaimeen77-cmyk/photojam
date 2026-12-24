// 자르기의 구도 안내선(compose.js) 확인: 고르기, 돌리기와 뒤집기, 상자 크기 따라가기, 기억하기. 사진과 자르기 값은 바뀌지 않아야 한다
const assert = require('node:assert/strict'), path = require('node:path');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const line = page => page.getAttribute('#cropBox path', 'd'), nums = d => d.match(/-?[\d.]+/g).map(Number);
const size = page => page.evaluate(() => document.querySelector('#cropBox svg').getAttribute('viewBox').split(' ').slice(2).map(Number)), undo = page => page.isDisabled('#undo');

async function flow(page, press) {
  const pick = k => press(`#compose [data-c=${k}]`), was = await undo(page); await press('#tabs [data-t=crop]'); await page.waitForTimeout(200);
  await pick('thirds'); const [w, h] = await size(page), t = nums(await line(page)); assert.ok(Math.abs(t[0] - w / 3) < .1 && Math.abs(t[5] - h / 3) < .1, '3분할 ' + t);
  assert.equal(await page.isVisible('#composeTurn'), false, '돌려도 같은 구도에는 돌리기가 없다');
  const seen = new Set(); for (const k of ['thirds', 'golden', 'spiral', 'triangle', 'diagonal', 'center', 'grid']) { await pick(k); const d = await line(page); assert.ok(d && !/NaN/.test(d), k); assert.ok(nums(d).every((v, i) => v >= -.1 && v <= (i % 2 ? h : w) + .1), k + ' 상자 안에 있다'); seen.add(d); await shot(page, `80-구도 ${k}`); } assert.equal(seen.size, 7);
  await pick('none'); assert.equal(await line(page), '', '끄기');
  // 피보나치: 네 번 돌리면 제자리, 두 번 뒤집어도 제자리, 여덟 방향이 모두 다르다. 곡선은 끊기지 않는다
  await pick('spiral'); const d0 = await line(page), all = new Set(), arcs = d => d.match(/M[^MC]+C[^M]+/g).map(nums), [spin, flip] = ['#composeTurn button:nth-child(1)', '#composeTurn button:nth-child(2)'];
  const a = arcs(d0); assert.equal(a.length, 9); for (let i = 1; i < a.length; i++) assert.ok(Math.hypot(a[i][0] - a[i - 1][6], a[i][1] - a[i - 1][7]) < .2, '나선이 이어진다');
  for (let f = 0; f < 2; f++) { for (let i = 0; i < 4; i++) { all.add(await line(page)); await press(spin); } await press(flip); } assert.equal(all.size, 8, '여덟 방향'); assert.equal(await line(page), d0, '제자리');
  await press(spin); const r = arcs(await line(page))[0]; assert.ok(Math.abs(r[0]) < .1 && Math.abs(r[1]) < .1, '왼쪽 아래에서 시작하던 나선이 왼쪽 위에서 시작한다 ' + r); await shot(page, '81-피보나치 돌리기');
  const x = r[6]; await press(flip); const m = arcs(await line(page))[0]; assert.ok(Math.abs(m[0] - w) < .1 && Math.abs(m[6] - (w - x)) < .2, '보이는 모습 그대로 좌우로 뒤집힌다 ' + m); await press(flip);
  await pick('triangle'); assert.equal(await page.isVisible(flip), false); const n = nums(await line(page)); assert.ok(Math.abs((n[2] - n[0]) * (n[6] - n[4]) + (n[3] - n[1]) * (n[7] - n[5])) < w * h * .005, '직각으로 만난다'); const t0 = await line(page); await press(spin); assert.notEqual(await line(page), t0); await press(spin); assert.equal(await line(page), t0);
  assert.equal(await undo(page), was, '구도는 보정으로 치지 않는다');
  // 비율을 바꾸면 안내선도 상자를 따라간다
  await pick('spiral'); await press('#ratios button:text-is("1:1")'); await page.waitForTimeout(200); const [w1, h1] = await size(page); assert.ok(Math.abs(w1 - h1) < 1.5 && nums(await line(page)).every(v => v <= w1 + 1.5), '상자를 따라간다 ' + [w1, h1]); await shot(page, '82-피보나치 정사각형');
  await press('[data-reset=crop]'); await page.waitForTimeout(200);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('photojam-compose'))), { kind: 'spiral', turn: 3, flip: 0 }, '고른 구도를 기억한다');
}
async function pc(page) {
  await flow(page, s => page.click(s)); const kind = () => page.getAttribute('#compose .on', 'data-c');
  await page.evaluate(() => document.activeElement.blur()); const d = await line(page); await page.keyboard.press('Shift+O'); assert.notEqual(await line(page), d); await page.keyboard.press('o'); assert.equal(await kind(), 'triangle', '글쇠로 다음 구도');
  await page.click('#compose [data-c=thirds]'); await page.click('#tabs [data-t=edit]');
}
async function phone(page) { await flow(page, s => page.tap(s)); await page.tap('#compose [data-c=thirds]'); await page.tap('#tabs [data-t=edit]'); }
module.exports = { pc, phone };

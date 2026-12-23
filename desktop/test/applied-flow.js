// 적용한 보정 목록 확인. pc, phone: 쌓이는 순서, 고른 것만 지우기, 실행 취소, 돌리기와 자르기, 지우개 자국 하나만 지우기.
const assert = require('node:assert/strict'), path = require('node:path'), fold = require('./fold.js');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const names = page => page.$$eval('#appliedList .nm', l => l.map(n => n.textContent)), row = (page, n) => page.locator('#appliedList li', { has: page.locator('.nm', { hasText: new RegExp('^' + n + '$') }) });
const drop = (page, n) => row(page, n).locator('.rm').click(), set = async (page, k, v) => { await page.fill(`#${k}N`, String(v)); await page.press(`#${k}N`, 'Tab'); };
const calm = page => page.waitForFunction(() => !document.getElementById('eraseInfo').textContent, null, { timeout: 90000 });
// 사진 가운데(도구와 겹치지 않는 곳)의 화면
const pixels = async page => { const b = await page.locator('#view').boundingBox(); await page.mouse.move(b.x + b.width - 3, 5); await page.waitForTimeout(250); const png = await page.screenshot({ clip: { x: b.x + b.width * .3, y: b.y + b.height * .3, width: b.width * .4, height: b.height * .25 } });
  return page.evaluate(async s => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))])), c = document.createElement('canvas'); c.width = 160; c.height = 120; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 160, 120); return [...x.getImageData(0, 0, 160, 120).data]; }, png.toString('base64')); };

// 떨어진 두 곳을 칠해서 지운다. 지우기 단추가 있으면 누른다
async function strokes(page) {
  const b = await page.locator('#view').boundingBox(); for (const x of [.4, .6]) { await page.mouse.move(b.x + b.width * x, b.y + b.height * .42); await page.mouse.down(); await page.mouse.move(b.x + b.width * x + 18, b.y + b.height * .42 + 6, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150); }
  const go = page.locator('#eraseGo'); if (await go.count()) await go.click(); await page.waitForTimeout(100); await calm(page);
}

// 맨 왼쪽의 작업 단추. 넓은 창에서는 폴더창 자리에 통째로, 좁은 창에서는 사진 위에 나오고, 다시 누르면 닫힌다
async function workButton(page, w) {
  const b = page.locator('#rail [data-r=work]'); if (!await b.isVisible()) return; const lit = () => b.getAttribute('aria-pressed'), was = await page.evaluate(() => document.body.dataset.side);
  if (w < 1100) { assert.equal(await lit(), 'true'); await b.click(); assert.equal(await page.isVisible('#applied'), false); assert.equal(await lit(), 'false'); await b.click(); assert.ok(await page.isVisible('#applied')); assert.equal(await lit(), 'true'); return; }
  await b.click(); assert.equal(await lit(), 'true'); assert.equal(await page.isVisible('#lib'), false); await page.waitForTimeout(150); await shot(page, '62-작업');
  const [a, r] = await page.evaluate(() => ['applied', 'rail'].map(i => document.getElementById(i).getBoundingClientRect().toJSON())); assert.ok(Math.abs(a.height - r.height) < 2 && Math.abs(a.left - r.right) < 2 && a.width === 250, '폴더창 자리에 크게 ' + JSON.stringify([a, r]));
  await drop(page, '노출'); assert.deepEqual(await names(page), ['비네팅', '대비']); await page.keyboard.press('Control+z'); assert.deepEqual(await names(page), ['비네팅', '노출', '대비']); await page.keyboard.press('Control+Shift+z'); assert.deepEqual(await names(page), ['비네팅', '대비']); await page.keyboard.press('Control+z');
  await b.click(); assert.equal(await page.isVisible('#applied'), false, '다시 누르면 접힌다'); assert.equal(await lit(), 'false'); if (was) await page.click(`#rail [data-r=${was}]`); assert.equal(await page.isVisible('#lib'), !!was);
}

async function pc(page) {
  const wide = await page.evaluate(() => [innerWidth, innerHeight]); await page.click('#tabs [data-t=edit]'); await fold.all(page); await page.click('#resetAll');
  const float = await page.isVisible('#appliedBtn'); if (float) { assert.equal(await page.isVisible('#applied'), false); await page.click('#appliedBtn'); } // 좁은 창에서는 단추로 연다
  assert.deepEqual(await names(page), []); assert.ok(await page.isVisible('#appliedNone'), '아무것도 적용하지 않았을 때의 안내');
  if (wide[0] >= 1100 && await page.isVisible('#lib')) { const [a, m, l] = await page.evaluate(() => ['applied', 'lib', 'rail'].map(i => document.getElementById(i).getBoundingClientRect().toJSON())); const h = a.height + m.height; assert.ok(Math.abs(a.height / h - 1 / 3) < .01 && Math.abs(a.bottom - l.bottom) < 2 && Math.abs(a.left - m.left) < 2, '왼쪽 아래 3분의 1 ' + JSON.stringify([a, m])); }
  // 적용한 차례로 위에 쌓이고, 값을 고쳐도 자리는 그대로다
  await set(page, 'con', 20); await set(page, 'exp', 1); await set(page, 'vmid', 30); await set(page, 'vig', -40); await set(page, 'con', 35); assert.deepEqual(await names(page), ['비네팅', '노출', '대비']); assert.equal(await row(page, '대비').locator('.v').textContent(), '+35');
  // 가운데 것만 지운다. 딸린 막대는 함께 돌아간다
  await drop(page, '노출'); assert.deepEqual(await names(page), ['비네팅', '대비']); assert.equal(await page.inputValue('#expN'), '0'); assert.equal(await page.inputValue('#conN'), '35'); await drop(page, '비네팅'); assert.equal(await page.inputValue('#vmidN'), '50');
  await page.click('#undo'); await page.click('#undo'); assert.deepEqual(await names(page), ['비네팅', '노출', '대비'], '실행 취소하면 순서까지 돌아온다'); assert.equal(await page.inputValue('#vmidN'), '30');
  // 실행 취소와 다시 실행이 목록과 함께 움직인다
  await page.click('#redo'); assert.deepEqual(await names(page), ['비네팅', '대비'], '다시 실행하면 지운 줄이 다시 없어진다'); assert.equal(await page.inputValue('#expN'), '0'); await page.click('#redo'); assert.deepEqual(await names(page), ['대비']); assert.equal(await page.isDisabled('#redo'), true); await page.click('#undo'); await page.click('#undo'); assert.deepEqual(await names(page), ['비네팅', '노출', '대비']); assert.equal(await page.inputValue('#expN'), '1');
  await page.evaluate(() => document.activeElement.blur()); await workButton(page, wide[0]);
  await drop(page, '노출'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); assert.deepEqual(await names(page), [], '글쇠로 이어서 지운다');
  // 막대가 아닌 값(흑백, 포인트 색상, 해의 자리)도 한 줄씩 나오고, 고른 색만 지운다
  await page.click('#bw'); for (const [x, y] of [[.3, .3], [.7, .7]]) { await page.click('#ptPick'); const b = await page.locator('#view').boundingBox(); await page.mouse.click(b.x + b.width * x, b.y + b.height * y); } await set(page, 'atb', 80); await page.selectOption('#att', '1'); await set(page, 'atm', 40);
  assert.deepEqual(await names(page), ['대기 (안개)', '포인트 색상 2', '포인트 색상 1', '흑백']); const color = i => page.$eval(`#ptList button:nth-child(${i})`, b => b.style.background), kept = await color(2);
  await drop(page, '포인트 색상 1'); assert.deepEqual(await names(page), ['대기 (안개)', '포인트 색상 1', '흑백']); assert.equal(await color(1), kept, '나중에 고른 색이 남는다'); await drop(page, '대기 \\(안개\\)'); assert.deepEqual([await page.inputValue('#att'), await page.inputValue('#atbN')], ['0', '60']);
  await drop(page, '흑백'); assert.equal(await page.getAttribute('#bw', 'aria-pressed'), 'false'); await drop(page, '포인트 색상 1'); assert.deepEqual(await names(page), []);
  // 돌린 뒤에 자르고, 돌린 것만 없앤다
  await page.click('#tabs [data-t=crop]'); await page.click('#rotR'); await page.click('#flip'); await page.click('#ratios button:nth-child(3)'); assert.deepEqual(await names(page), ['자르기', '좌우 반전', '회전']); await drop(page, '회전'); assert.deepEqual(await names(page), ['자르기', '좌우 반전']); await drop(page, '좌우 반전'); await drop(page, '자르기'); assert.deepEqual(await names(page), []); await page.click('#cropDone');
  // 지우개로 두 곳을 지우고 먼저 지운 곳만 되돌린다
  const plain = await pixels(page); await page.click('#tabs [data-t=erase]'); if (await page.getAttribute('#eraseBtn', 'aria-pressed') !== 'true') await page.click('#eraseBtn'); await strokes(page); assert.deepEqual(await names(page), ['지우개 2', '지우개 1']);
  const both = await pixels(page); await row(page, '지우개 1').hover(); assert.ok(await page.isVisible('#spotLayer path'), '고른 자국의 자리가 보인다'); await shot(page, '60-적용한 보정'); await drop(page, '지우개 1'); await calm(page); assert.deepEqual(await names(page), ['지우개 1']); assert.equal(await page.isVisible('#spotLayer'), false);
  const one = await pixels(page), far = (a, b, x0, x1) => { let m = 0; for (let y = 0; y < 120; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(a[(y * 160 + x) * 4 + c] - b[(y * 160 + x) * 4 + c])); return m; };
  assert.ok(far(plain, both, 0, 80) > 3 && far(plain, both, 80, 160) > 3, '두 곳이 지워졌다'); assert.ok(far(plain, one, 0, 80) <= 2, '지우개 1은 원래대로'); assert.ok(far(both, one, 80, 160) <= 2, '지우개 2는 그대로'); await drop(page, '지우개 1'); await calm(page); await page.keyboard.press('Escape');
  // 마스크도 목록에 있다
  await page.click('#tabs [data-t=mask]'); if (await page.isVisible('#maskNew')) await page.click('#maskNew'); await page.click('#maskKinds button:text-is("밝기 범위")'); assert.deepEqual(await names(page), ['마스크 1']); await drop(page, '마스크 1'); assert.equal(await page.locator('#maskList .mk').count(), 0); await page.click('#tabs [data-t=edit]'); if (float) { await page.click('#appliedClose'); assert.equal(await page.isVisible('#applied'), false); }
}

async function phone(page) {
  await fold.only(page, 'basic'); await set(page, 'exp', 1); await set(page, 'con', 30); const old = await names(page); assert.ok(old.includes('노출') && old.includes('대비'));
  assert.equal(await page.isVisible('#applied'), false); await page.tap('#appliedBtn'); await page.waitForTimeout(100); await shot(page, '61-적용한 보정 휴대폰');
  assert.ok(await page.evaluate(() => { const a = document.getElementById('applied').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return a.top >= s.bottom - 2 && a.left === 0 && a.right === innerWidth && a.bottom <= innerHeight; }), '사진을 가리지 않는다');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('#appliedList .rm')].every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44)), '손가락으로 누를 크기'); await row(page, '노출').locator('.rm').tap(); assert.equal((await names(page)).includes('노출'), false); assert.equal(await page.inputValue('#expN'), '0'); assert.equal(await page.inputValue('#conN'), '30');
  await page.evaluate(() => listeners['App.backButton']()); assert.equal(await page.isVisible('#applied'), false, '뒤로 가기로 닫는다'); await set(page, 'con', 0);
  assert.ok(await page.evaluate(() => { const t = document.getElementById('tools'); return t.scrollWidth <= t.clientWidth && document.documentElement.scrollWidth <= innerWidth; }), '단추가 화면을 넘지 않는다');
}
// 사진 목록에서 작업 단추를 누르면 고른 사진의 보정 화면에서 목록이 보인다. 목록으로 돌아오면 그 자리에 폴더가 있다. name: 고를 사진
async function fromGrid(page, name) {
  const wide = await page.evaluate(() => innerWidth >= 1100); await page.locator('#grid button', { has: page.locator('b', { hasText: name }) }).first().click(); await page.click('#rail [data-r=work]'); await page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn'), name, { timeout: 60000 }); assert.ok(await page.isVisible('#applied'));
  await page.click('#libBtn'); await page.waitForSelector('#grid', { state: 'visible' }); assert.equal(await page.isVisible('#applied'), false); if (wide) { assert.ok(await page.isVisible('#lib')); await page.click('#rail [data-r=folder]'); await page.click('#rail [data-r=folder]'); assert.ok(await page.isVisible('#lib')); } else await page.evaluate(() => document.getElementById('appliedClose').click());
}
module.exports = { pc, phone, fromGrid };

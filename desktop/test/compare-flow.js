// 보정 전후 비교 확인. pc, phone: 비교선의 왼쪽은 원본이고 오른쪽은 보정한 사진, 선 끌기, 나란히 보기, 확대와 옮기기, 지운 곳, 자르기와 닫기.
const assert = require('node:assert/strict'), path = require('node:path'), fold = require('./fold.js');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const set = async (page, k, v) => { await page.fill(`#${k}N`, String(v)); await page.press(`#${k}N`, 'Tab'); }, mode = page => page.getAttribute('#stage', 'data-cmp');
const rect = (page, s) => page.evaluate(s => document.querySelector(s).getBoundingClientRect().toJSON(), s), calm = page => page.waitForTimeout(350);
// 화면에서 네모 안의 평균 색
const mean = async (page, x, y, w = 40, h = 40) => { const png = await page.screenshot({ clip: { x, y, width: w, height: h } });
  return page.evaluate(async s => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))])), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, o = [0, 0, 0]; for (let k = 0; k < d.length; k++) if (k % 4 < 3) o[k % 4] += d[k] / d.length * 4; return o; }, png.toString('base64')); };
const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), hold = async (page, on) => { await page.evaluate(() => document.activeElement.blur()); await page.keyboard[on ? 'down' : 'up']('\\'); await calm(page); };
const press = (page, s) => page.evaluate(() => matchMedia('(pointer:coarse)').matches).then(t => t ? page.tap(s) : page.click(s));

async function line(page) {
  await press(page, '#cmpLineBtn'); await calm(page); assert.equal(await mode(page), 'line'); assert.equal(await page.getAttribute('#cmpLineBtn', 'aria-pressed'), 'true');
  const s = await rect(page, '#stage'), l = await rect(page, '#cmpLine'), x = l.x + l.width / 2, y = l.y + l.height * .3; assert.ok(Math.abs(x - s.x - s.width / 2) < 2, '선은 가운데에서 시작한다');
  const at = [[x - 90, y], [x + 50, y]], now = []; for (const p of at) now.push(await mean(page, ...p)); await shot(page, '70-비교선' + (s.width < 500 ? ' 휴대폰' : ''));
  await press(page, '#cmpLineBtn'); await calm(page); const after = []; for (const p of at) after.push(await mean(page, ...p)); await hold(page, true); const org = []; for (const p of at) org.push(await mean(page, ...p)); await hold(page, false);
  assert.ok(gap(now[0], org[0]) < 1.5 && gap(now[0], after[0]) > 15, '왼쪽은 보정 전'); assert.ok(gap(now[1], after[1]) < 1.5 && gap(now[1], org[1]) > 15, '오른쪽은 보정 후');
  // 선을 오른쪽으로 끌면 오른쪽에 있던 자리도 보정 전이 된다
  await press(page, '#cmpLineBtn'); await calm(page); await page.mouse.move(x, y + 30); await page.mouse.down(); await page.mouse.move(x + 60, y + 30, { steps: 3 }); await page.mouse.move(x + 110, y + 30, { steps: 3 }); await page.mouse.up(); await calm(page);
  const m = await rect(page, '#cmpLine'); assert.ok(Math.abs(m.x - l.x - 110) < 2, '선이 손을 따라온다'); assert.ok(gap(await mean(page, ...at[1]), org[1]) < 1.5);
  await page.focus('#cmpLine'); await page.keyboard.press('Home'); assert.equal(await page.getAttribute('#cmpLine', 'aria-valuenow'), '0'); await page.keyboard.press('ArrowRight'); assert.equal(await page.getAttribute('#cmpLine', 'aria-valuenow'), '2'); await page.dblclick('#cmpLine i'); assert.equal(await page.getAttribute('#cmpLine', 'aria-valuenow'), '50', '두 번 누르면 가운데로');
  return { org };
}

async function pair(page) {
  await press(page, '#cmpPairBtn'); await calm(page); assert.equal(await mode(page), 'pair'); assert.equal(await page.getAttribute('#cmpLineBtn', 'aria-pressed'), 'false', '한 번에 하나만'); assert.equal(await page.isVisible('#cmpLine'), false);
  const s = await rect(page, '#stage'), w = await rect(page, '#was'), up = w.height < s.height - 2, dx = up ? 0 : w.width, dy = up ? w.height : 0, cx = w.x + w.width / 2 - 20, cy = w.y + (up ? w.height : s.height - 60) / 2 - 20;
  if (s.width >= 560) assert.ok(!up, '넓은 화면에서는 좌우로 나눈다'); if (!up) assert.ok(Math.abs(w.width - s.width / 2) < 2, '반씩 나눈다'); await shot(page, '71-나란히' + (s.width < 500 ? ' 휴대폰' : ''));
  const a = await mean(page, cx, cy), b = await mean(page, cx + dx, cy + dy); assert.ok(gap(a, b) > 15, '두 사진이 다르다'); await hold(page, true); assert.ok(gap(a, await mean(page, cx + dx, cy + dy)) < 3, '같은 자리의 원본이다'); await hold(page, false);
  return { cx, cy, dx, dy };
}

async function pc(page) {
  await page.click('#tabs [data-t=edit]'); await fold.all(page); await page.click('#resetAll'); await set(page, 'exp', 1.5); await calm(page); await line(page);
  const { cx, cy, dx, dy } = await pair(page);
  // 막대를 움직여도 보정 전은 그대로
  const was = await mean(page, cx, cy); await set(page, 'exp', -1); await calm(page); assert.ok(gap(was, await mean(page, cx, cy)) < 1); await set(page, 'exp', 1.5);
  // 보정 전 칸에서 확대하고 끌면 두 사진이 함께 움직인다
  await page.mouse.dblclick(cx + 20, cy + 20); await calm(page); await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 50, cy + 30, { steps: 4 }); await page.mouse.up(); await page.mouse.move(5, 5); await calm(page); await shot(page, '72-나란히 확대');
  const a = await mean(page, cx, cy), b = await mean(page, cx + dx, cy + dy); assert.ok(gap(a, was) > .5, '움직였다'); await hold(page, true); assert.ok(gap(a, await mean(page, cx + dx, cy + dy)) < 2, '확대해도 같은 자리'); await hold(page, false); assert.ok(gap(a, b) > 10); await page.click('#zoom'); await calm(page);
  // 자르는 동안에는 숨고, 끝나면 자른 모양 그대로 돌아온다
  await page.click('#tabs [data-t=crop]'); await calm(page); assert.equal(await mode(page), ''); await page.click('#ratios button:nth-child(3)'); await page.click('#cropDone'); await calm(page); assert.equal(await mode(page), 'pair'); await page.click('#undo');
  // 지우개로 지운 곳은 보정 후에서만 지워진다
  await page.click('#resetAll'); await calm(page); const p = [await mean(page, cx, cy), await mean(page, cx + dx, cy + dy)]; assert.ok(gap(...p) < 1.5, '보정이 없으면 같다');
  await page.click('#tabs [data-t=erase]'); if (await page.getAttribute('#eraseBtn', 'aria-pressed') !== 'true') await page.click('#eraseBtn'); const stroke = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 20, y + 8, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150); };
  await stroke(cx + 10, cy + 10); assert.equal(await page.isDisabled('#eraseGo'), true, '보정 전에는 칠해지지 않는다'); await stroke(cx + dx + 10, cy + dy + 10); await page.click('#eraseGo'); await page.waitForTimeout(100); await page.waitForFunction(() => !document.getElementById('eraseInfo').textContent, null, { timeout: 90000 }); await page.mouse.move(5, 5);
  await page.keyboard.press('Escape'); await page.click('#cmpPairBtn'); await page.click('#cmpPairBtn'); await calm(page); assert.ok(gap(p[0], await mean(page, cx, cy)) < 1, '보정 전은 지우기 전 그대로'); const on = await page.evaluate(() => document.querySelectorAll('#appliedList li').length); assert.equal(on, 1);
  // 글쇠
  await page.click('#resetAll'); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Escape'); await calm(page); assert.equal(await mode(page), ''); await page.keyboard.press('y'); await calm(page); assert.equal(await mode(page), 'pair'); await page.keyboard.press('Shift+Y'); await calm(page); assert.equal(await mode(page), 'line'); await page.keyboard.press('Shift+Y'); await calm(page); assert.equal(await mode(page), '');
}

async function phone(page) {
  await fold.only(page, 'basic'); await set(page, 'exp', 1.5); await calm(page);
  await page.evaluate(() => { document.getElementById('appliedMark').textContent = '12'; }); await page.tap('#zoom'); await calm(page); assert.equal(await page.textContent('#zoom'), '화면 맞춤'); await shot(page, '73-단추 휴대폰');
  assert.ok(await page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(); return [...document.querySelectorAll('#tools button')].filter(b => b.offsetWidth).every(b => { const r = b.getBoundingClientRect(); return r.left >= s.left && r.right <= s.right && r.width >= 40; }); }), '단추가 화면을 넘지 않는다'); await page.tap('#zoom'); await calm(page);
  await line(page); await pair(page);
  await page.setViewportSize({ width: 360, height: 1000 }); await calm(page); await press(page, '#cmpPairBtn'); const p = await pair(page); assert.ok(p.dy > 0 && !p.dx, '좁고 긴 화면에서는 위아래로 나눈다'); await page.setViewportSize({ width: 360, height: 740 }); await calm(page); await page.evaluate(() => listeners['App.backButton']()); await calm(page); assert.equal(await mode(page), '', '뒤로 가기로 닫는다'); await set(page, 'exp', 0);
}
module.exports = { pc, phone };

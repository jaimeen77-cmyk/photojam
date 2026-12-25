// 사진 목록의 크기(작게 보기, 보통 크기, 크게 보기, 좀 더 크게, 화면 맞춤)와, 칸에 맞게 선명한 그림을 받는지
const assert = require('node:assert/strict');

// 화면 맞춤에서 아래에 나오는 사진 띠: 큰 사진을 따라오고, 누르면 그 사진이 크게 나온다
const low = page => page.evaluate(() => { const f = document.getElementById('gridFilm').getBoundingClientRect(), g = document.getElementById('grid').getBoundingClientRect(), l = [...document.querySelectorAll('#gridFilm .see')], r = l[0]?.getBoundingClientRect(); return { see: l.map(b => b.title).join(), inside: !!r && r.left >= f.left - 1 && r.right <= f.right + 1, below: f.height > 40 && f.top >= g.bottom - 1 && f.bottom <= innerHeight + 1 && f.right <= innerWidth + 1 }; });

// 목록에 사진이 여러 장 보이는 상태에서 시작하고, 보통 크기로 돌려놓는다. s: 가짜 시놀로지의 상태
async function views(page, shot, s) {
  const set = async v => { await page.click(`#gridSize [data-v=${v}]`); await page.waitForTimeout(400); }, ratio = n => page.evaluate(n => { Object.defineProperty(window, 'devicePixelRatio', { value: n, configurable: true }); }, n);
  const see = () => page.evaluate(() => { const g = document.getElementById('grid'), r = g.getBoundingClientRect(), l = [...g.querySelectorAll('button')].map(b => ({ b, q: b.getBoundingClientRect() })).filter(x => x.q.bottom > r.top + 20 && x.q.top < r.bottom - 20).sort((a, b) => a.q.top - b.q.top || a.q.left - b.q.left);
    return { w: l[0].q.width, h: l[0].q.height, H: g.clientHeight, n: l.length, first: l[0].b.title, top: l[0].q.top - r.top, wide: document.documentElement.scrollWidth <= innerWidth }; });
  const sharp = px => page.waitForFunction(px => { const i = document.querySelectorAll('#grid img'); return i.length && [...i].every(i => Math.max(i.naturalWidth, i.naturalHeight) >= px); }, px, { timeout: 30000 });
  const was = await page.evaluate(() => devicePixelRatio), mid = await see(); assert.ok(mid.wide, '단추가 화면을 넘지 않는다');
  await set('small'); const small = await see(); assert.ok(small.w < mid.w * .75 && small.n > mid.n, '작게 보기는 더 작게 더 많이'); await shot('60-작게 보기');
  // 해상도가 높은 화면에서는 큰 그림을 받는다. 진짜 시놀로지처럼 작은 그림과 중간 그림은 작게 준다. 중간 그림도 모자라면 큰 그림을 받는다
  s.sizes = {}; for (const [k, n] of [['small', 240], ['medium', 320]]) s.sizes[k] = Buffer.from(await page.evaluate(async n => { const b = await createImageBitmap(await (await fetch('sample.jpg')).blob()), c = document.createElement('canvas'); c.width = n; c.height = Math.round(n * b.height / b.width); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg').split(',')[1]; }, n), 'base64');
  s.thumbs.length = 0; await ratio(3); await set('mid'); await sharp(600); assert.ok(s.thumbs.includes('large'), s.thumbs.join()); await shot('61-보통 크기');
  await set('fit'); await sharp(1000); let one = await see(); assert.equal(one.n, 1, '한 장씩'); assert.ok(one.h > one.H - 25 && one.h <= one.H, JSON.stringify(one)); await page.waitForFunction(() => [...document.querySelectorAll('#gridFilm .see img')].some(i => i.naturalWidth)); assert.deepEqual(await low(page), { see: one.first, inside: true, below: true }); await shot('62-화면 맞춤');
  // 넘기면 다음 사진이 자리에 맞게 서고, 다른 크기로 바꿔도 그 사진이 보인다
  const box = await page.locator('#grid').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); if (await page.evaluate(() => matchMedia('(max-width:699px)').matches)) await page.evaluate(() => { const g = document.getElementById('grid'); g.scrollBy({ top: g.clientHeight * .7, behavior: 'smooth' }); }); else await page.mouse.wheel(0, 100); // 마우스 휠은 한 칸에 한 장
  await page.waitForFunction(() => { const y = document.getElementById('grid').scrollTop, was = self.lastY; self.lastY = y; return y > 0 && y === was; }, null, { polling: 300, timeout: 20000 }); // 느린 기계에서는 화면이 늦게 그려진다
  const next = await see(); assert.equal(next.n, 1); assert.notEqual(next.first, one.first); assert.ok(Math.abs(next.top - one.top) < 2, `${next.top} ${one.top}`);
  assert.deepEqual(await low(page), { see: next.first, inside: true, below: true }, '넘기면 사진 띠도 따라온다');
  const to = await page.evaluate(() => { const f = document.getElementById('gridFilm').getBoundingClientRect(); return [...document.querySelectorAll('#gridFilm button:not(.see)')].map(b => ({ t: b.title, r: b.getBoundingClientRect() })).filter(x => x.r.left >= f.left && x.r.right <= f.right).map(x => ({ t: x.t, x: x.r.left + x.r.width / 2, y: x.r.top + x.r.height / 2 })).pop(); });
  await page.mouse.click(to.x, to.y); await page.waitForTimeout(400); assert.equal((await see()).first, to.t, '작은 사진을 누르면 크게 나온다'); assert.deepEqual(await low(page), { see: to.t, inside: true, below: true }); assert.equal(await page.locator('#gridFilm .cur').getAttribute('title'), to.t); await shot('63-사진 띠로 고르기'); next.first = to.t;
  await set('small'); assert.ok(!await page.isVisible('#gridFilm'), '작게 보기에는 사진 띠가 없다'); assert.ok(await page.locator('#grid button').evaluateAll((l, t) => l.some(b => b.title === t), next.first)); await set('fit'); assert.equal((await see()).n, 1);
  // 크게 보기와 좀 더 크게. 큰 그림을 받아 두면 위의 선명도 시험이 받은 그림을 그대로 쓰므로 맨 뒤에 본다
  let less = mid; for (const v of ['big', 'huge']) { await set(v); await page.evaluate(() => { document.getElementById('grid').scrollTop = 0; }); await page.waitForTimeout(200); const m = await see(); assert.ok(m.w > less.w * 1.3 && m.n <= less.n && m.wide, `${v} ${JSON.stringify([less, m])}`); assert.ok(await page.evaluate(() => { const r = document.getElementById('gridBar').getBoundingClientRect(); return [...document.querySelectorAll('#gridBar button')].every(b => { const q = b.getBoundingClientRect(); return !q.width || q.left >= r.left && q.right <= r.right + 1 && b.scrollWidth <= b.clientWidth; }); }), '단추가 잘리지 않는다'); less = m; await shot('60-' + v); }
  s.sizes = null; await ratio(was); await set('mid'); assert.equal((await see()).w, mid.w); await page.evaluate(() => { document.getElementById('grid').scrollTop = 0; }); await page.waitForTimeout(200); console.log('사진 크기 확인 완료');
}
module.exports = { views };

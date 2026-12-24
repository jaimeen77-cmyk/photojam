// 사진 목록의 크기(작게 보기, 보통 크기, 화면 맞춤)와, 칸에 맞게 선명한 그림을 받는지
const assert = require('node:assert/strict');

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
  await set('fit'); await sharp(1000); let one = await see(); assert.equal(one.n, 1, '한 장씩'); assert.ok(one.h > one.H - 25 && one.h <= one.H, JSON.stringify(one)); await shot('62-화면 맞춤');
  // 넘기면 다음 사진이 자리에 맞게 서고, 다른 크기로 바꿔도 그 사진이 보인다
  const box = await page.locator('#grid').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); if (await page.evaluate(() => matchMedia('(max-width:699px)').matches)) await page.evaluate(() => { const g = document.getElementById('grid'); g.scrollBy({ top: g.clientHeight * .7, behavior: 'smooth' }); }); else await page.mouse.wheel(0, 100); // 마우스 휠은 한 칸에 한 장
  await page.waitForFunction(() => { const y = document.getElementById('grid').scrollTop, was = self.lastY; self.lastY = y; return y > 0 && y === was; }, null, { polling: 300, timeout: 20000 }); // 느린 기계에서는 화면이 늦게 그려진다
  const next = await see(); assert.equal(next.n, 1); assert.notEqual(next.first, one.first); assert.ok(Math.abs(next.top - one.top) < 2, `${next.top} ${one.top}`);
  await set('small'); assert.ok(await page.locator('#grid button').evaluateAll((l, t) => l.some(b => b.title === t), next.first)); await set('fit'); assert.equal((await see()).n, 1);
  s.sizes = null; await ratio(was); await set('mid'); assert.equal((await see()).w, mid.w); await page.evaluate(() => { document.getElementById('grid').scrollTop = 0; }); await page.waitForTimeout(200); console.log('사진 크기 확인 완료');
}
module.exports = { views };

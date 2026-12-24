// 사진 목록: 왼쪽 단추, 폴더 켜고 끄기, 별점, 상세 정보, 위치, 검색 조건
const { fromGrid } = require('./applied-flow.js'), { sync } = require('./sync-flow.js');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { jpeg } = require('./exif-make.js');
const photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), A1 = { make: 'SONY', cam: 'ILCE-1M2', lens: 'FE 100mm F2.8 Macro GM OSS', sec: [1, 250], f: [28, 10], mm: [100, 1], mm35: 100, ev: [7, 10], meter: 5, wb: 0, flash: 16, iso: 3200 };
const LUMIX = { make: 'Panasonic', cam: 'DMC-GX85', maker: 'LUMIX G 25/F1.7', sec: [1, 60], f: [17, 10], mm: [25, 1], ev: [0, 10], meter: 3, wb: 0, flash: 9, iso: 200 };
const SET = { '봄/도마뱀.jpg': jpeg({ ...A1, day: '2026:03:02 10:00:00', lat: [37, 33, 4.32], lon: [126, 59, 17.52], alt: 243 }, { photo }), '봄/꽃.jpg': jpeg({ ...A1, day: '2026:03:01 09:00:00', iso: 100 }, { photo, stars: 2 }), '겨울/눈.jpg': jpeg({ ...LUMIX, day: '2025:12:24 20:30:00' }, { photo }), '겨울/옛날.jpg': photo };
const text = (page, id, t) => page.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t], { timeout: 30000 }).catch(async e => { throw new Error(`#${id}: "${t}" 대신 "${await page.textContent('#' + id)}"\n` + e.message); });
const narrow = page => page.evaluate(() => matchMedia('(max-width:699px)').matches), k = (page, v) => page.locator(`#find [data-k="${v}"]`), box = (page, n) => page.locator(`#tree input[aria-label="${n} 폴더의 사진 보이기"]`);
const names = page => page.evaluate(() => [...document.querySelectorAll('#grid button')].sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.top - y.top || x.left - y.left; }).map(b => b.querySelector('b').textContent));
// 칸은 다음 화면을 그릴 때 바뀌므로 될 때까지 기다린다
const shows = async (page, want, sorted) => { let l; for (let i = 0; i < 50; i++) { l = await names(page); if (sorted) l.sort(); if (l.join() === want.join()) return; await page.waitForTimeout(100); } assert.deepEqual(l, want); };
const facts = async page => Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('#infoFacts dt')].map(d => [d.textContent, d.nextSibling.textContent])));

// 여러 장 고르기: Ctrl은 하나씩, Shift는 범위, 손가락은 길게 누르기. 별점은 고른 사진 모두에 매겨진다. 끝나면 별점을 되돌린다
async function many(page, small, tile, shot) {
  const picked = async want => { let l; for (let i = 0; i < 50; i++) { l = await page.evaluate(() => [...document.querySelectorAll('#grid .pick b')].map(b => b.textContent).sort()); if (l.join() === [...want].sort().join()) return; await page.waitForTimeout(100); } assert.deepEqual(l, want); }, stars = n => page.waitForFunction(n => [...document.querySelectorAll('#grid button')].map(b => b.dataset.n).sort().join('') === n, n);
  await text(page, 'gridInfo', '4장'); await page.waitForFunction(() => document.querySelectorAll('#grid button').length === 4); await page.waitForTimeout(300); const all = await names(page), at = i => tile(all[i].replace('.jpg', '')); await stars('0025');
  if (small) {
    const cdp = await page.context().newCDPSession(page), b = await at(1).boundingBox(), p = [{ x: b.x + b.width / 2, y: b.y + 20 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }); await page.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await picked([all[1]]);
    // 안드로이드 앱의 화면에서는 Playwright의 tap이 안 되므로 손가락 신호를 직접 보낸다
    const tap = async l => { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await tap(at(2)); await picked([all[1], all[2]]); assert.ok(!await page.isVisible('#info'), '고르는 동안 상세 정보가 목록을 가리지 않는다'); await tap(at(1)); await picked([all[2]]); await tap(page.locator('#pickAll')); await picked(all); await text(page, 'pickInfo', '4장'); await shot('54-여러 장'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(() => self.listeners?.['App.backButton']?.()); if (await page.isVisible('#gridPick')) await tap(page.locator('#pickNone')); await picked([]); assert.ok(await page.isVisible('#grid')); await tap(at(0)); await page.waitForSelector('#infoName', { state: 'visible' }); await page.click('#infoClose'); await cdp.detach(); return;
  }
  const ctrl = { modifiers: ['Control'] }, shift = { modifiers: ['Shift'] };
  await at(0).click(); await picked([]); await at(2).click(ctrl); await picked([all[0], all[2]]); await text(page, 'infoName', all[2]); await text(page, 'infoMany', '2장'); await at(2).click(ctrl); await picked([]); await text(page, 'infoName', all[0]);
  await at(1).click(); await at(3).click(shift); await picked(all.slice(1)); await at(0).click(shift); await picked(all.slice(0, 2)); await at(3).click({ modifiers: ['Control', 'Shift'] }); await picked(all); await at(2).click(ctrl); await picked([all[0], all[1], all[3]]); await shot('54-여러 장'); assert.ok(await page.isVisible('#grid'), '목록에 머문다');
  await at(0).click(); await picked([]); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); await picked(all.slice(0, 3)); await page.keyboard.press('Escape'); await picked([]); await page.keyboard.press('Control+a'); await picked(all);
  await page.keyboard.press('3'); await stars('3333'); await page.click('#pickStars [data-v="3"]'); await stars('0000'); await page.click('#pickNone'); await picked([]);
  await tile('도마뱀').click(); await page.keyboard.press('5'); await tile('꽃').click(); await page.keyboard.press('2'); await stars('0025');
}

// 목록에 '봄'과 '겨울'이 든 작업 폴더 하나만 보일 때 시작한다. root: 그 폴더 이름
async function search(page, root, shot, nasPhotos) {
  const small = await narrow(page), tile = n => page.locator('#grid button', { has: page.locator('b', { hasText: n }) }), folder = async () => { if (small) { await page.click('#rail [data-r=folder]'); await page.waitForTimeout(250); } }, back = async () => { if (small) await page.click('#rail [data-r=folder]'); };
  await text(page, 'gridInfo', '4장');
  // 폴더를 켜고 끈다. 위 폴더를 끄면 모두 사라지고, 하나만 다시 켤 수 있다
  await folder(); await shot('50-폴더 켜고 끄기'); if (!await box(page, '봄').count()) await page.click(`button[aria-label="${root} 폴더 펼치기"]`);
  await box(page, '겨울').uncheck(); await text(page, 'gridInfo', '2장'); assert.ok(await box(page, root).evaluate(b => b.indeterminate)); await box(page, root).uncheck(); await text(page, 'gridTitle', '켜 둔 폴더가 없어요'); await box(page, '겨울').check(); await text(page, 'gridInfo', '2장'); await text(page, 'gridTitle', '겨울'); await box(page, '봄').check(); await text(page, 'gridTitle', '폴더 2개'); await box(page, root).check(); await text(page, 'gridInfo', '4장'); await back();
  // 사진을 누르면 정보가 나온다. 앱이 바뀌지 않고 목록에 머문다
  await tile('도마뱀').click(); await text(page, 'infoFacts', 'ILCE-1M2'); assert.ok(await page.isVisible('#grid')); const f = await facts(page);
  assert.deepEqual(['촬영 날짜', '렌즈', '조리개', '셔터', 'ISO', '초점 거리', '35mm 환산', '노출 보정', '측광', '화이트 밸런스', '플래시', '해상도', '파일 형식'].map(x => f[x]), ['2026. 3. 2. 오전 10:00:00', A1.lens, 'f/2.8', '1/250초', '3200', '100 mm', '100 mm', '+0.7 EV', '다분할', '자동', '사용 안 함', '1024 × 768', 'JPG']); assert.match(f.용량, /KB/);
  // 별점. 같은 별을 다시 누르면 지워진다
  await page.click('#infoStars [data-v="5"]'); await page.waitForFunction(() => [...document.querySelectorAll('#grid [data-n="5"]')].length === 1); await shot('51-상세 정보');
  if (!small) { await tile('눈').hover(); await tile('눈').locator('s[data-v="3"]').click(); await text(page, 'infoName', '눈'); assert.equal(await page.locator('#infoStars .on').count(), 3); await page.keyboard.press('4'); await page.waitForFunction(() => document.querySelectorAll('#infoStars .on').length === 4); await page.keyboard.press('0'); await page.waitForFunction(() => !document.querySelector('#infoStars .on')); }
  else { await tile('눈').click(); await text(page, 'infoName', '눈'); } await text(page, 'infoFacts', 'LUMIX G 25/F1.7'); assert.equal((await facts(page))['35mm 환산'], '50 mm'); assert.equal((await facts(page)).플래시, '사용함');
  // 위치
  await tile('도마뱀').click(); await page.click('#rail [data-r=place]'); await text(page, 'placeFacts', '37.551200'); await text(page, 'placeFacts', '126.988200'); await text(page, 'placeFacts', '243 m'); await page.waitForTimeout(250); await shot('52-위치');
  if (small) await page.click('#rail [data-r=grid]'); await tile('꽃').click(); await page.waitForFunction(() => document.getElementById('placeNote').textContent.includes('GPS 정보가 없어요') && document.getElementById('placeGo').hidden); assert.equal(await page.locator('#infoStars .on').count(), 2, '카메라나 다른 프로그램이 준 별점'); if (!small) await page.click('#rail [data-r=folder]'); else await page.click('#infoClose');
  // 검색. 조건끼리는 "그리고", 한 조건 안에서는 "또는"
  await page.click('#findBtn'); await text(page, 'gridRead', ''); await page.waitForFunction(() => !document.getElementById('gridRead').textContent);
  await k(page, 'f:cam').click(); assert.deepEqual((await page.locator('#findOpts button').allTextContents()).sort(), ['DMC-GX851', 'ILCE-1M22', '정보 없음1']); await k(page, 'o:ILCE-1M2').click(); await text(page, 'gridInfo', '찾은 사진 2장'); await shows(page, ['도마뱀.jpg', '꽃.jpg']); await k(page, 'o:DMC-GX85').click(); await text(page, 'gridInfo', '찾은 사진 3장'); await shot('53-검색');
  await k(page, 'f:iso').click(); await k(page, 'o:3200–6399').click(); await text(page, 'gridInfo', '찾은 사진 1장'); await k(page, 'o:3200–6399').click(); await k(page, 'iso#1').fill('250'); await k(page, 'iso#1').press('Tab'); await text(page, 'gridInfo', '찾은 사진 2장'); await shows(page, ['꽃.jpg', '눈.jpg'], true);
  await k(page, 'f:flash').click(); await k(page, 'o:사용함').click(); await text(page, 'gridInfo', '찾은 사진 1장'); await shows(page, ['눈.jpg']); await page.click('#findClear'); await text(page, 'gridInfo', '4장');
  await k(page, 'f:mm').click(); await k(page, 'o:50–84mm').click(); await shows(page, ['눈.jpg']); await page.click('#findClear');
  await k(page, 'f:lens').click(); await k(page, 'o:' + A1.lens).click(); await text(page, 'gridInfo', '찾은 사진 2장'); await page.click('#findClear');
  await k(page, 'f:date').click(); await k(page, 'o:2025년 12월').click(); await text(page, 'gridInfo', '찾은 사진 1장'); await k(page, 'date#0').fill('2026-03-02'); await k(page, 'date#1').fill('2026-03-02'); await k(page, 'date#1').press('Tab'); await page.waitForFunction(() => document.querySelectorAll('#grid button').length === 1 && document.querySelector('#grid b').textContent === '도마뱀.jpg'); await page.click('#findClear');
  await k(page, 'f:ext').click(); await k(page, 'o:JPG').click(); await text(page, 'gridInfo', '찾은 사진 4장'); await page.click('#findClear'); await k(page, 's:5').click(); await text(page, 'gridInfo', '찾은 사진 1장'); await page.click('#findClear'); await page.fill('#findText', 'macro 꽃'); await text(page, 'gridInfo', '찾은 사진 1장'); await page.click('#findClear'); await page.click('#findBtn'); await text(page, 'gridInfo', '4장');
  await page.selectOption('#gridSort', 'star'); { let l; for (let i = 0; i < 50 && (l = (await names(page)).slice(0, 2)).join() !== '도마뱀.jpg,꽃.jpg'; i++) await page.waitForTimeout(100); assert.deepEqual(l, ['도마뱀.jpg', '꽃.jpg']); } await page.selectOption('#gridSort', 'new');
  await many(page, small, tile, shot); if (small || !nasPhotos) await sync(page, ['도마뱀.jpg', '꽃.jpg', '눈.jpg', '옛날.jpg'], shot);
  // 두 번 누르면 보정한다
  if (!small) { await tile('도마뱀').dblclick(); await page.waitForFunction(() => document.getElementById('fileName').textContent === '도마뱀.jpg' && !document.body.matches('.wait,.gridOn')); await page.click('#rail [data-r=grid]'); await page.waitForSelector('#grid', { state: 'visible' }); }
  await fromGrid(page, '꽃.jpg');
  console.log('목록, 정보, 검색 확인 완료');
}
// NAS의 사진: 앞부분만 받고, 휴대폰에서는 검색 창을 열기 전에는 고른 사진만 읽는다
async function nas(page, s, shot, go) {
  const d = '/photo/검색'; for (const x of [d, d + '/봄', d + '/겨울']) s.dirs.add(x); for (const [n, b] of Object.entries(SET)) s.files.set(d + '/' + n, b); const small = await narrow(page);
  await page.click('#gridAgain'); await page.waitForTimeout(800); s.log.length = 0; await go('검색'); await page.waitForTimeout(500); if (small) assert.equal(s.log.filter(l => /Download/.test(l)).length, 0, '휴대폰에서는 미리 읽지 않는다');
  await search(page, '검색', shot, true); assert.ok(s.sent <= 65536); for (const f of [...s.files.keys()]) if (f.startsWith(d + '/')) s.files.delete(f); for (const x of [d, d + '/봄', d + '/겨울']) s.dirs.delete(x); await page.click('#gridAgain'); }
// PC 폴더: 다시 켜도 별점과 켜 둔 폴더가 남고, 지도는 눌렀을 때만 브라우저로 연다
async function pc(page, app, tmp, shot) {
  const root = path.join(tmp, '검색'); for (const [n, b] of Object.entries(SET)) { const f = path.join(root, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
  await app.evaluate(({ dialog, shell }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); global.opened = []; shell.openExternal = async u => { global.opened.push(u); }; }, root);
  await page.click('#addPc'); await text(page, 'gridTitle', '검색'); await search(page, '검색', shot);
  await page.locator('#grid button', { hasText: '도마뱀' }).click(); await page.click('#rail [data-r=place]'); await text(page, 'placeFacts', '37.55'); assert.deepEqual(await app.evaluate(() => global.opened), []); await page.click('[data-map=google]'); await page.waitForTimeout(200); assert.match((await app.evaluate(() => global.opened))[0], /google\.com.*query=37\.5512,126\.9882$/); await page.click('#rail [data-r=folder]');
  await box(page, '겨울').uncheck(); await text(page, 'gridInfo', '2장'); await page.waitForTimeout(1200); await page.reload(); await text(page, 'gridInfo', '2장'); await page.waitForSelector('#grid [data-n="5"]'); assert.ok(!await box(page, '겨울').isChecked()); for (const [n, b] of Object.entries(SET)) assert.deepEqual(fs.readFileSync(path.join(root, n)), b, '원본은 그대로'); await page.waitForTimeout(1500);
  await page.click('button[aria-label="검색 폴더를 목록에서 빼기"]'); await page.click('#libDrop'); await page.waitForFunction(() => document.getElementById('gridTitle').textContent !== '검색'); }
module.exports = { nas, pc };

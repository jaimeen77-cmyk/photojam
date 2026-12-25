// 실행 취소 기록이 사진마다 남는지: 다른 사진에 갔다 와도, 앱을 다시 켜도, 초기화한 뒤에도, 여러 장에 붙여넣은 뒤에도 되돌릴 수 있다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), fold = require('./fold.js');

async function pc(page, app, tmp) {
  const dir = path.join(tmp, '기록 사진'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')); fs.mkdirSync(dir); for (const n of ['H1', 'H2', 'H3']) fs.writeFileSync(path.join(dir, n + '.jpg'), photo);
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.setViewportSize({ width: 1400, height: 900 });
  if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); const tile = n => page.locator(`#grid button[title*="기록 사진/${n}.jpg"]`), strip = n => page.locator(`#film button[title*="기록 사진/${n}.jpg"]`);
  const opened = n => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn'), n + '.jpg', { timeout: 60000 }), go = async n => { await strip(n).click(); await opened(n); await page.waitForTimeout(300); };
  const set = async (id, v) => { await page.fill('#' + id + 'N', v); await page.press('#' + id + 'N', 'Tab'); }, now = () => page.evaluate(() => ['expN', 'conN'].map(i => +document.getElementById(i).value)), can = async () => [await page.isEnabled('#undo'), await page.isEnabled('#redo')], is = async (v, c, why) => { assert.deepEqual(await now(), v, why); assert.deepEqual(await can(), c, why); };
  await tile('H1').dblclick(); await opened('H1'); await fold.only(page, 'basic'); await set('exp', '1'); await set('con', '30'); await page.click('#undo'); await is([1, 0], [true, true]);
  // 바로 다른 사진에 갔다 온다
  await go('H2'); await is([0, 0], [false, false], '다른 사진의 기록이 섞이지 않는다'); await set('exp', '2'); await go('H1'); await is([1, 0], [true, true], '되돌리기와 다시 실행이 남는다'); await page.click('#redo'); await is([1, 30], [true, false]);
  // 초기화하고 다른 사진에 갔다 와도 되찾는다
  await page.click('#resetAll'); await is([0, 0], [true, false]); await go('H2'); await is([2, 0], [true, false]); await go('H1'); await is([0, 0], [true, false], '초기화한 뒤'); await page.click('#undo'); await is([1, 30], [true, true], '초기화하기 전으로'); await page.click('#redo'); await is([0, 0], [true, false]);
  // 앱을 다시 켜도 남는다
  await page.waitForTimeout(300); await page.reload(); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'H1.jpg' && !document.body.classList.contains('wait') && !/여는 중/.test(document.getElementById('msg').textContent), null, { timeout: 60000 }); await page.waitForTimeout(500);
  if (await page.isVisible('#grid')) await page.click('#libBtn'); await fold.only(page, 'basic'); await is([0, 0], [true, false], '다시 켠 뒤'); await page.click('#undo'); await is([1, 30], [true, true]);
  // 이미 고친 사진에 다른 사진의 보정을 붙여넣어도, 붙여넣기 전과 그 앞의 기록까지 돌아간다
  await go('H2'); await go('H1'); await page.click('#stripBtn'); await strip('H2').click(); await page.click('#stripSync'); await page.waitForSelector('#syncBox[open]'); for (const b of await page.$$('#syncList input')) if (await b.isEnabled()) await b.setChecked(await b.getAttribute('id') === 'sync_light'); await page.click('#syncGo'); await page.waitForFunction(() => /1장에 보정을/.test(document.getElementById('syncDoneText').textContent)); await page.click('#stripBtn');
  await go('H2'); await is([1, 30], [true, false], '붙여넣은 값'); await page.click('#undo'); await is([2, 0], [true, true], '붙여넣기 전'); await page.click('#undo'); await is([0, 0], [false, true], '처음'); await go('H3'); await go('H2'); await is([0, 0], [false, true]);
  // 처음으로 되돌린 사진은 보정한 것으로 치지 않는다
  assert.equal(await strip('H2').evaluate(b => b.classList.contains('ed')), false); console.log('사진마다 남는 실행 취소 기록 확인 완료');
}
module.exports = { pc };

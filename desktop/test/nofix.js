// 안드로이드 앱과 시놀로지에는 AI 노이즈 제거와 AI 선명 효과가 없다. 전에 켜 둔 사진도 계산하지 않고 그대로 열린다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), fold = require('./fold.js'), { NOISE } = require('./preset-flow.js');
module.exports = async (page, www) => {
  assert.equal(fs.existsSync(path.join(www, 'vendor/models/denoise.onnx')), false, '모델이 들어 있지 않다'); assert.ok(fs.existsSync(path.join(www, 'vendor/models/super.onnx')), '슈퍼 해상도의 모델은 있다');
  const name = '전에 AI를 켠 사진.jpg', open = async () => { await page.setInputFiles('#file', { name, mimeType: 'image/jpeg', buffer: Buffer.concat([fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), Buffer.from('nofix')]) }); await page.waitForFunction(() => !document.body.classList.contains('wait') && /이어서 열었어요/.test(document.getElementById('msg').textContent) || !document.getElementById('msg').textContent, null, { timeout: 30000 }); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name); };
  if (await page.evaluate(() => isSecureContext)) { // http에서는 파일을 내용이 아니라 이름과 날짜로 알아보아서, 시험이 다시 넣은 파일을 다른 파일로 본다
  await open(); await page.click('#tabs [data-t=edit]'); await fold.only(page, 'basic'); await page.fill('#expN', '0.5'); await page.press('#expN', 'Tab'); await page.waitForTimeout(1200);
  // 이 버전 전에 두 기능을 켜 둔 것처럼 바꾼다
  const n = await page.evaluate(async () => { self.fixRuns = []; const run = photoAI.run; photoAI.run = function (k, ...a) { self.fixRuns.push(k); return run.call(this, k, ...a); }; self.fixBack = () => { photoAI.run = run; };
    const db = await new Promise(ok => { const q = indexedDB.open('photojam' + (self.photojamNS || '')); q.onsuccess = () => ok(q.result); }), s = db.transaction('s', 'readwrite').objectStore('s'), ask = q => new Promise(ok => { q.onsuccess = () => ok(q.result); }); let n = 0;
    for (const k of await ask(s.getAllKeys())) { if (!/^edit:/.test(k)) continue; const e = await ask(s.get(k)); if (e?.p?.exp !== .5) continue; e.p.ai = e.p.ais = 60; await ask(s.put(e, k)); await ask(s.delete('hist:' + k.slice(5))); n++; } db.close(); return n; });
  assert.equal(n, 1);
  await page.setInputFiles('#file', path.join(__dirname, '../../web/sample.jpg')); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'sample.jpg'); await page.evaluate(async () => { const db = await new Promise(ok => { const q = indexedDB.open('photojam' + (self.photojamNS || '')); q.onsuccess = () => ok(q.result); }), s = db.transaction('s', 'readwrite').objectStore('s'); for (const k of await new Promise(ok => { const q = s.getAllKeys(); q.onsuccess = () => ok(q.result); })) if (/^hist:/.test(k)) s.delete(k); db.close(); });
  await open(); await page.waitForTimeout(1000); assert.equal(await page.inputValue('#expN'), '0.5', '다른 보정은 그대로다'); assert.deepEqual(await page.evaluate(() => { self.fixBack(); return self.fixRuns; }), [], 'AI를 돌리지 않는다'); assert.equal(await page.textContent('#appliedCount'), '1', '적용한 목록에도 없다');
  }
  await page.click('#tabs [data-t=edit]'); await fold.only(page, 'detail'); for (const k of ['sharpGo', 'sharpInfo', 'sharpBar', 'sharpStop', 'aiGo', 'aiInfo', 'aiBar', 'aiStop']) assert.equal(await page.isVisible('#' + k), false, k); for (const k of ['shp', 'nl', 'nc', 'sr']) assert.ok(await page.isVisible('#' + k), k);
  assert.deepEqual(await page.evaluate(() => ['ai', 'ais', 'part_ai', 'sync_ai'].filter(k => document.getElementById(k))), []); assert.doesNotMatch(await page.textContent('#partList'), /AI/);
  if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'AI 뺀 세부 사항 ' + page.viewportSize().width + '.png') });
  // 노이즈 제거가 든 라이트룸 사전 설정: 값을 넣지 않고 알려 준다
  const p = await page.evaluate(t => PhotoXmp(t, 'a.xmp').then(p => p, e => e.message), NOISE); assert.equal(p, 'empty', '노이즈 제거만 든 것은 불러오지 않는다');
  const q = await page.evaluate(t => PhotoXmp(t, 'a.xmp'), NOISE.replace('crs:AllowFilters', 'crs:Exposure2012="+0.50" crs:AllowFilters')); assert.equal(q.v.ai, undefined); assert.equal(q.v.exp, .5); assert.ok(q.note.some(t => /AI 노이즈 제거/.test(t)));
  await page.evaluate(() => document.getElementById('resetAll').click()); await fold.only(page, 'basic'); console.log('AI 노이즈 제거와 AI 선명 효과가 빠진 것 확인 완료');
};

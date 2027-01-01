// 우클릭으로 보정 복사와 동기화(app.js의 copyFrom, sync.js의 quick과 early): 열지 않은 사진에서 복사하고, 여러 장에 바로 붙여넣고, AI 설정을 지금 한 번에 계산할지 사진을 열 때마다 할지 고른다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { dng } = require('./raw-flow.js'), { draw: figure } = require('./person-flow.js');
const tile = (page, n) => page.locator('#grid button', { has: page.locator('b', { hasText: n }) }), strip = (page, n) => page.locator('#film button', { has: page.locator('b', { hasText: n }) });

async function pc(page, app, tmp, shot = async () => {}) {
  const dir = path.join(tmp, '복사할 사진'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), [a, b, c, d] = ['C1.jpg', 'C2.jpg', 'C3.dng', 'C4.jpg'], all = [a, b, c, d]; fs.mkdirSync(dir);
  for (const n of all) fs.writeFileSync(path.join(dir, n), n.endsWith('dng') ? dng(1200, 800, 3) : photo);
  if (!await page.isVisible('#grid')) await page.click('#libBtn'); await page.setViewportSize({ width: 1400, height: 900 }); if (!await page.isVisible('#addPc')) await page.click('#rail [data-r=folder]');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.click('#addPc'); await page.waitForFunction(() => document.querySelectorAll('#grid button').length === 4 && document.querySelector('#grid').textContent.includes('C1.jpg'));
  const value = k => page.inputValue('#' + k + 'N'), set = (k, v) => page.evaluate(([k, v]) => { const e = document.getElementById(k + 'N'); e.value = v; e.dispatchEvent(new Event('change')); }, [k, v]);
  const told = () => page.textContent('#syncDoneText'), said = t => page.waitForFunction(t => !document.getElementById('syncDone').hidden && document.getElementById('syncDoneText').textContent.includes(t), t, { timeout: 60000 }).catch(async e => { throw new Error(`알림에 "${t}" 대신 "${await told()}"\n` + e.message); });
  const item = t => page.locator('#ctx button', { hasText: t }), right = l => l.click({ button: 'right' }), grid = async () => { await page.click('#libBtn'); await page.waitForSelector('#grid', { state: 'visible' }); };
  const open = async n => { if (await page.isVisible('#grid')) { await tile(page, n).click(); await page.click('#infoOpen'); } else await strip(page, n).click(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn'), n, { timeout: 60000 }); await page.waitForTimeout(200); };
  const pick = async l => { await tile(page, l[0]).click(); for (const n of l.slice(1)) await tile(page, n).click({ modifiers: ['Control'] }); await page.waitForFunction(n => document.querySelectorAll('#grid .pick').length === n, l.length); };
  const quiet = () => page.waitForFunction(() => document.getElementById('aiStop').hidden && document.getElementById('sharpStop').hidden, null, { timeout: 60000 }), undo = async n => { await page.click('#syncBack'); await said(n + '장을 전으로 되돌렸어요'); };
  // 모델은 느려서 계산만 흉내 낸다
  await page.evaluate(() => { const D = PhotoDenoise, S = PhotoSharpen, was = [D.run, S.run]; self.ran = []; self.slow = 0; self.unstub = () => { [D.run, S.run] = was; }; const wait = async o => { for (let t = 0; t < self.slow; t += 20) { await new Promise(r => setTimeout(r, 20)); o.signal?.throwIfAborted(); } };
    D.run = async (E, read, o) => { self.ran.push('ai'); E.startRes(D.SCALE); await wait(o); }; S.run = async (E, o) => { self.ran.push('ais'); E.startSharp(); await wait(o); }; });
  const ran = () => page.evaluate(() => self.ran.splice(0).sort().join());
  await open(a); await set('exp', '1'); await set('sat', '30'); await set('ai', '60'); await set('ais', '40'); await quiet(); await page.waitForTimeout(1200); await open(d); await grid(); await ran();

  // 열지 않은 사진에서 복사한다. 보정하지 않은 사진은 복사할 것이 없다고 알린다
  await right(tile(page, b)); await item('보정 복사').click(); await said('복사할 보정이 없어요'); assert.ok(!await page.isVisible('#partBox'));
  await right(tile(page, a)); await page.waitForTimeout(200); await shot('우클릭 보정 복사'); assert.equal(await page.locator('#ctx button').first().textContent(), '보정 복사'); await item('보정 복사').click(); await page.waitForSelector('#partBox[open]'); assert.equal(await page.textContent('#partTitle'), `보정 복사 (${a})`);
  for (const k of ['light', 'ai', 'ais']) await page.check('#part_' + k); await page.uncheck('#part_color'); await shot('복사할 설정'); await page.click('#partGo'); await said(`‘${a}’의 보정을 복사했어요`);

  // 묻는 창에서 취소하면 아무것도 바뀌지 않는다
  await pick([a, b, c]); await right(tile(page, b)); await page.waitForTimeout(200); await shot('우클릭 동기화'); await item('보정 동기화').click(); await page.waitForSelector('#whenBox[open]'); assert.ok(!await page.isVisible('#syncBox'), '복사할 때 골랐으니 다시 고르지 않는다');
  assert.match(await page.textContent('#whenWhat'), /AI 노이즈 제거, AI 선명 설정/); assert.match(await page.textContent('#whenNow'), /2장/, '복사한 사진은 빠진다'); await shot('AI 설정 묻기'); await page.click('#whenNo'); await page.waitForTimeout(300); assert.equal(await page.locator('#grid .ed').count(), 1); assert.equal(await ran(), '');
  // 지금 한 번에: 열지 않은 사진과 RAW까지 계산해 두고, 열 때 다시 계산하지 않는다
  await right(tile(page, b)); await item('보정 동기화').click(); await page.click('#whenNow'); await said('AI 설정은 2장 모두 계산해'); assert.match(await told(), /‘C1.jpg’의 보정을 2장에/); assert.ok(!await page.isVisible('#autoBox')); assert.equal(await ran(), 'ai,ai,ais,ais'); await shot('모두 계산한 뒤');
  for (const n of [b, c]) { await open(n); await quiet(); await page.waitForTimeout(500); assert.deepEqual([await value('exp'), await value('sat'), await value('ai'), await value('ais')], ['1', '0', '60', '40'], n); assert.equal(await ran(), '', n + ': 기억해 둔 결과를 쓴다');
    await page.click('#undo'); assert.deepEqual([await value('exp'), await value('ai')], ['0', '0'], n + ': 실행 취소'); await page.click('#redo'); await quiet(); await page.waitForTimeout(900); }
  await open(d); await undo(2); await ran();
  // 사진을 열 때마다: 바로 끝나고, 연 사진만 계산한다
  await grid(); await pick([b, d]); await right(tile(page, b)); await item('보정 동기화').click(); await page.click('#whenOpen'); await said('AI 노이즈 제거와 AI 선명은 사진마다'); await page.waitForTimeout(500); await quiet(); assert.equal(await ran(), 'ai,ais', '보정 화면에 열려 있는 사진만'); await undo(2);
  // 계산하다 멈추면 붙여넣은 값은 모두 남고, 나머지는 열 때 계산한다. 계산해 둔 적 없는 새 사진으로 본다
  const fresh = ['C5.jpg', 'C6.jpg']; fresh.forEach((n, i) => fs.writeFileSync(path.join(dir, n), Buffer.concat([photo, Buffer.from('다른 사진' + i)]))); await page.click('#gridAgain'); await page.waitForFunction(() => document.querySelectorAll('#grid button').length === 6);
  await page.evaluate(() => { self.slow = 3000; }); await pick(fresh); await right(tile(page, fresh[0])); await item('보정 동기화').click(); await page.click('#whenNow'); await page.waitForSelector('#autoBox[open]'); assert.equal(await page.textContent('#autoTitle'), 'AI 설정 계산'); await page.waitForFunction(() => self.ran.length > 0); await shot('AI 계산하는 중'); await page.click('#autoStop'); await said('나머지 2장은 사진을 열 때 계산해요'); assert.match(await told(), /2장에 붙여넣었어요/);
  await page.evaluate(() => { self.slow = 0; }); await ran(); await open(fresh[0]); await quiet(); assert.deepEqual([await value('exp'), await value('ai'), await value('ais')], ['1', '60', '40']); assert.equal(await ran(), 'ai,ais');
  // AI 설정을 빼고 복사하면 묻지 않는다. 사진 띠에서도 똑같이 된다
  await right(strip(page, a)); await item('보정 복사').click(); await page.uncheck('#part_ai'); await page.uncheck('#part_ais'); await page.click('#partGo'); await said('복사했어요'); await page.click('#stripBtn'); await strip(page, b).click(); await strip(page, d).click(); await right(strip(page, d)); await shot('사진 띠 동기화'); await item('보정 동기화').click(); await said('2장에 붙여넣었어요'); assert.ok(!await page.isVisible('#whenBox')); await undo(2); await page.click('#stripBtn');
  await page.click('#syncHide');
  await again(page, app, tmp, { dir, photo, open, set, quiet, ran, grid });
  await page.evaluate(() => self.unstub()); console.log('우클릭 보정 복사와 동기화 확인 완료');
}
// 내보낼 때 AI 결과를 다시 계산하지 않는지. 결과를 저장하는 동안 사진을 넘겨도, 선명하게 한 뒤에 더 지워도, 두 번 내보내도
async function again(page, app, tmp, { dir, photo, open, set, quiet, ran, grid }) {
  const out = path.join(tmp, '다시 계산하지 않기'), names = ['R1.jpg', 'R2.jpg'], count = await page.locator('#grid button').count(); fs.mkdirSync(out); names.forEach((n, i) => fs.writeFileSync(path.join(dir, n), Buffer.concat([photo, Buffer.from('또 다른 사진' + i)])));
  if (!await page.isVisible('#grid')) await grid(); await page.click('#gridAgain'); await page.waitForFunction(n => document.querySelectorAll('#grid button').length === n, count + 2);
  // 흉내 낸 결과에 눈에 띄는 무늬를 넣고, 큰 사진처럼 저장이 오래 걸리게 한다
  await page.evaluate(() => { const D = PhotoDenoise, S = PhotoSharpen, was = [D.run, S.run, self.CompressionStream], fill = (n, f) => Uint8Array.from({ length: n }, (_, i) => f(i)); self.slowly = 120; self.unpattern = () => { [D.run, S.run, self.CompressionStream] = was; };
    D.run = async E => { self.ran.push('ai'); E.startRes(D.SCALE); E.writeRes(0, 0, E.w, E.h, fill(E.w * E.h * 4, i => 118 + (i >> 9) % 20)); }; S.run = async E => { self.ran.push('ais'); E.startSharp(); E.pokeSharp(0, 0, E.w, E.h, fill(E.w * E.h, i => 100 + (i >> 5) % 56)); };
    self.CompressionStream = function (k) { const z = new was[2](k), t = new TransformStream({ async transform(c, o) { await new Promise(r => setTimeout(r, self.slowly)); o.enqueue(c); } }); t.readable.pipeTo(z.writable); return { readable: z.readable, writable: t.writable }; }; });
  const save = async (n, name, here) => { if (!here) { if (!await page.isVisible('#grid')) await grid(); await tile(page, n).click(); await page.click('#infoSave'); } else await page.click('#save'); await page.selectOption('#target', 'pc'); await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, out); await page.click('#dirPick'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, out);
    await page.selectOption('#size', '0'); await page.fill('#saveName', name); await page.click('#saveGo'); await page.waitForFunction(() => document.getElementById('saveInfo').textContent.includes('내보냈어요'), null, { timeout: 60000 }); await page.click('#saveCancel'); return fs.readFileSync(path.join(out, name + '.jpg')); };
  const [x, y] = names; await open(y); await open(x); await ran(); await set('ai', '60'); await set('ais', '40'); await quiet(); await open(y); assert.equal(await ran(), 'ai,ais');
  const a = await save(x, '넘긴 뒤'); assert.equal(await ran(), '', '저장하는 동안 사진을 넘겨도 그 결과를 쓴다'); await page.evaluate(() => { self.slowly = 0; });
  await open(x); await quiet(); const b = await save(x, '연 채로', true); assert.equal(await ran(), ''); assert.ok(a.equals(b), '보던 것과 같은 사진이 나온다');
  // 선명하게 한 뒤에 지운다
  await page.click('#tabs [data-t=erase]'); const r = await page.locator('#stage').boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + r.width / 2 + 20, r.y + r.height / 2 + 5, { steps: 3 }); await page.mouse.up(); await page.click('#eraseGo'); await page.waitForFunction(() => !document.getElementById('eraseInfo').textContent && !document.getElementById('eraseUndo').disabled, null, { timeout: 60000 }); await page.click('#tabs [data-t=edit]');
  const c = await save(x, '지우고 연 채로', true); assert.ok(!c.equals(b)); await page.waitForTimeout(900); await open(y); const d = await save(x, '지우고 넘긴 뒤'); assert.equal(await ran(), '', '그 뒤에 지워도 다시 계산하지 않는다'); assert.ok(c.equals(d), '지운 자리까지 같다');
  // 계산해 둔 것이 없으면 내보내면서 계산하고, 다음에는 그것을 쓴다
  await page.evaluate(() => { self.keepPut = PhotoDenoise.tag; PhotoDenoise.tag = s => self.keepPut(s) + '새'; }); await save(x, '처음'); assert.equal(await ran(), 'ai'); await save(x, '다시'); assert.equal(await ran(), '', '내보내며 계산한 결과를 기억한다'); await page.evaluate(() => { PhotoDenoise.tag = self.keepPut; self.unpattern(); });
  // 얼굴과 AI 마스크의 자리도 한 번만 찾는다. 인물 탭을 켜 두면 새로 연 사진의 얼굴도 찾으므로 탭을 옮겨 두고 연다. 모델은 진짜로 돌리고 몇 번 찾는지 센다
  const faces = ['F1.png', 'F2.png', 'F3.png'], more = count + 2, png = Buffer.from((await page.evaluate(d => (0, eval)('(' + d + ')')().toDataURL('image/png'), figure.toString())).split(',')[1], 'base64'); faces.forEach((n, i) => fs.writeFileSync(path.join(dir, n), Buffer.concat([png, Buffer.from('사람' + i)])));
  if (!await page.isVisible('#grid')) await grid(); await page.click('#gridAgain'); await page.waitForFunction(n => document.querySelectorAll('#grid button').length === n, more + 3);
  await page.evaluate(() => { const A = PhotojamPerson, B = PhotojamAiMask, was = [A.find, B.find]; self.sought = []; self.unseek = () => { [A.find, B.find] = was; }; A.find = function (...a) { self.sought.push('face'); return was[0].apply(this, a); }; B.find = function (...a) { self.sought.push('mask'); return was[1].apply(this, a); }; });
  const sought = () => page.evaluate(() => self.sought.splice(0).sort().join()), seen = () => page.waitForFunction(() => document.getElementById('personInfo').textContent.includes('찾았어요'), null, { timeout: 60000 }), [f, g, h] = faces;
  await open(f); await page.click('#tabs [data-t=person]'); await seen(); await page.click('label[for=personSet_glow]'); await page.waitForTimeout(1200); assert.equal(await sought(), 'face'); const p = await save(f, '얼굴 연 채로', true); await page.click('#tabs [data-t=erase]'); await open(y); const q = await save(f, '얼굴 넘긴 뒤'); assert.equal(await sought(), '', '찾아 둔 얼굴을 쓴다'); assert.ok(p.equals(q), '인물수정이 보던 것과 같다');
  const bare = await save(g, '얼굴 보정 없이'); assert.ok(!bare.equals(q)); assert.equal(await sought(), '');
  // 붙여넣고 열지 않은 사진은 처음 내보낼 때 한 번만 찾는다
  await open(f); await page.click('#tabs [data-t=mask]'); await page.click('#maskKinds button:text-is("피사체")'); await page.waitForFunction(() => document.querySelectorAll('#maskList .mk').length > 0, null, { timeout: 60000 }); await page.waitForTimeout(1200); await sought();
  await page.evaluate(async ([from, to]) => { const d = await new Promise(r => { const q = indexedDB.open('photojam' + self.photojamNS, 1); q.onsuccess = () => r(q.result); }), t = d.transaction('s', 'readwrite'), s = t.objectStore('s'); s.getAllKeys().onsuccess = e => { const k = e.target.result.find(k => String(k).startsWith('edit:') && String(k).endsWith(from)); s.get(k).onsuccess = v => { const { masks, ...p } = v.target.result.p; self.hadMask = masks.length; for (const n of to) s.put({ p: { ...p, masks: [] }, find: masks, size: v.target.result.size }, k.replace(from, n)); }; }; await new Promise(r => { t.oncomplete = r; }); }, [f, [g, h]]);
  assert.equal(await page.evaluate(() => self.hadMask), 1); await page.click('#tabs [data-t=erase]'); await open(y); await save(h, '마스크 처음'); assert.equal(await sought(), 'face,mask'); await save(h, '마스크 다시'); assert.equal(await sought(), '', '두 번째는 찾지 않는다'); await open(h); await page.click('#tabs [data-t=person]'); await seen(); await page.waitForTimeout(1500); assert.equal(await sought(), '', '열 때도 찾지 않는다'); await page.evaluate(() => self.unseek());
  console.log('내보낼 때 AI 결과를 다시 쓰는지 확인 완료');
}
module.exports = { pc };

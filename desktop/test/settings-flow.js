// 설정 창: 캐시 크기와 디스크 캐시, RAW 기본 프리셋(모든 카메라, 카메라별, 불러오기), 사진 넘기는 속도, 그래픽 프로세서
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { dng } = require('./raw-flow.js'), { dcp } = require('./profile.test.js'), { FULL, MASK, files } = require('./preset-flow.js');

const shown = (page, name) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), name, { timeout: 60000 });
const open = async page => { await page.evaluate(() => [...document.querySelectorAll('.setOpen')].find(b => b.offsetParent).click()); await page.waitForSelector('#setBox[open]'); await page.waitForFunction(() => document.getElementById('diskUsed').textContent); };
const close = page => page.click('#setClose'), saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('photojam-settings')));
const put = (page, v) => page.evaluate(v => { const k = 'photojam-settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...v })); PhotojamSettings.set(v); }, v);

// 정한 크기를 넘으면 오래된 것부터 버린다. AI 결과는 RAW에 밀려나지 않고, 온전하지 않은 파일은 쓰지 않는다
async function disk(page) {
  const r = await page.evaluate(async () => {
    const box = new Map([['aiList', [{ k: '옛것', n: 100 }]], ['ai:옛것', 1]]), was = self.photojamNS; self.photojamNS = '-시험'; let max = 10000; const d = PhotojamDisk({ get: async k => box.get(k), put: async (k, v) => { box.set(k, v); }, del: async k => { box.delete(k); }, limit: () => max }); self.photojamNS = was;
    const raw = (n, v) => ({ px: new Uint16Array(n / 2).fill(v), w: 7, h: 5, lens: { a: new Float32Array([1.5]) }, camera: 'Test' }), out = {};
    out.old = await d.used(); await d.keep('a1', false, raw(3000, 1)); const a = await d.raw('a1', false); out.one = [a.px.length, a.px[9], a.w, a.lens.a[0], a.camera]; out.half = await d.raw('a1', true);
    await d.keep('b2', false, raw(3000, 2)); box.set('ai:새것', 1); await d.kept('ai:새것', 1000); await d.keep('c3', false, raw(4000, 3)); out.after = [!!await d.raw('a1', false), !!await d.raw('b2', false), !!await d.raw('c3', false), box.has('ai:옛것'), box.has('ai:새것')]; out.sum = await d.used();
    await d.keep('big', false, raw(6000, 1)); out.big = await d.raw('big', false); max = 4500; await d.fit(); out.fit = await d.used();
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('photojam-raw-시험'); await d.clear(); await d.keep('d4', false, raw(1000, 4)); const names = async () => { const l = []; for await (const n of dir.keys()) l.push(n); return l; }; const f = await names(); out.files = f.length; const w = await (await dir.getFileHandle(f[0])).createWritable(); await w.write(new Uint8Array(10)); await w.close();
    const warn = console.warn; console.warn = () => {}; out.broken = await d.raw('d4', false); console.warn = warn; out.left = await names(); out.end = await d.used(); await (await navigator.storage.getDirectory()).removeEntry('photojam-raw-시험', { recursive: true }); return out; });
  assert.deepEqual(r.old, { bytes: 100, raws: 0, ais: 1 }, '예전 목록을 이어받는다'); assert.deepEqual(r.one, [1500, 1, 7, 1.5, 'Test']); assert.equal(r.half, null);
  assert.deepEqual(r.after, [false, true, true, true, true]); assert.ok(r.sum.bytes <= 10000); assert.equal(r.big, null); assert.ok(r.fit.bytes <= 4500, JSON.stringify(r.fit)); assert.equal(r.fit.ais, 2);
  assert.equal(r.files, 1); assert.equal(r.broken, null); assert.deepEqual(r.left, []); assert.equal(r.end.bytes, 0);
}
// 화살표를 누르고 있을 때만 속도를 따른다
async function pace(page) {
  const go = v => page.evaluate(v => { PhotojamSettings.set({ pace: v }); let n = 0; for (let t = 0; t <= 2100; t += 30) if (PhotojamSettings.pass({ repeat: t > 0, timeStamp: 1e6 + t })) n++; return n; }, v), was = await page.evaluate(() => PhotojamSettings.pace);
  const [a, b, c] = [await go('fast'), await go('mid'), await go('slow')]; assert.ok(a > b && b > c, [a, b, c].join()); assert.equal(c, 3); assert.equal(await page.evaluate(() => [1, 2, 3].filter(t => PhotojamSettings.pass({ repeat: false, timeStamp: 2e6 + t })).length), 3, '한 번씩 누르면 늘 넘긴다'); await go(was);
}
async function box(page, shot) {
  await open(page); assert.ok(await page.evaluate(() => { const b = document.getElementById('setBox'); return b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().right <= innerWidth; }), '창이 화면을 넘지 않는다'); if (shot) { await page.waitForTimeout(500); await page.screenshot({ path: shot }); }
  await page.fill('#setDiskN', '99'); await page.press('#setDiskN', 'Tab'); assert.equal(await page.inputValue('#setDisk'), '50'); assert.equal((await saved(page)).disk, 50); await page.fill('#setDiskN', '0'); await page.press('#setDiskN', 'Tab'); assert.equal(await page.inputValue('#setDiskN'), '1');
  await page.click('#setPace [data-v=slow]'); assert.equal((await saved(page)).pace, 'slow'); await page.click('#setPace [data-v=mid]');
  assert.equal(await page.getAttribute('#setMeta [data-v=keep]', 'aria-pressed'), 'true', '촬영 정보는 처음에 유지다'); await page.click('#setMeta [data-v=drop]'); assert.equal((await saved(page)).meta, 'drop'); await page.click('#setMeta [data-v=keep]'); assert.equal(await page.evaluate(() => PhotojamSettings.meta), 'keep');
  assert.ok(await page.isHidden('#gpuAgain')); await page.click('#setGpu [data-v=low]'); assert.ok(await page.isVisible('#gpuAgain')); await page.click('#setGpu [data-v=auto]'); assert.ok(await page.isHidden('#gpuAgain')); await close(page);
}
const model = 'Photojam Test 7', dcps = () => ['Camera ST', 'Camera SH v2', 'Camera SH'].map((name, i) => dcp({ name, model, curve: [0, 0, .2, .4, 1, 1], look: () => [i * 20, 1.2, 1] }));

// PC: 처음 여는 RAW는 고른 프리셋을 적용한 상태로 시작하고, 이미 보정한 사진은 그대로다. 디스크 캐시로 다시 현상하지 않고, 그래픽 프로세서는 설정 파일에 남는다
const BASIC = '기본|선명한 풍경', load = (page, text) => page.setInputFiles('#setXmpFile', files([['기본.xmp', text]]));
async function pc(page, app, tmp) {
  await disk(page); await pace(page); await box(page);
  const shot = process.env.PHOTOJAM_SHOTS, cams = path.join(tmp, '프로그램 7', 'Adobe', 'CameraRaw', 'CameraProfiles', 'Camera', model); fs.mkdirSync(cams, { recursive: true }); dcps().forEach((b, i) => fs.writeFileSync(path.join(cams, i + '.dcp'), b)); await app.evaluate((_, d) => { process.env.ProgramData = d; }, path.join(tmp, '프로그램 7'));
  const dir = path.join(tmp, '설정 폴더'), out = path.join(tmp, '설정 내보내기'); fs.mkdirSync(dir); fs.mkdirSync(out); for (const [i, n] of ['가', '나', '다', '라', '마', '바'].entries()) fs.writeFileSync(path.join(dir, n + '.dng'), dng(640 + i * 16, 426, 7));
  const choose = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d); await choose(dir); await page.setViewportSize({ width: 1400, height: 900 });
  if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('6장')); const sort = await page.inputValue('#gridSort'); await page.selectOption('#gridSort', 'name');
  let n = 0; const count = w => { if (/raw-worker\.js/.test(w.url())) n++; }; page.on('worker', count); const film = async f => { await page.click(`#film button[title*="/${f}.dng"]`); await shown(page, f + '.dng'); await page.waitForTimeout(300); }, ed = f => page.evaluate(f => [...document.querySelectorAll('#film button')].find(b => b.title.includes('/' + f + '.dng')).classList.contains('ed'), f);
  const look = (...k) => page.evaluate(k => k.map(k => +document.getElementById(k + 'N').value), k), put1 = (k, v) => page.evaluate(([k, v]) => { const r = document.getElementById(k); r.value = v; r.oninput(); r.onchange(); }, [k, v]), cam = v => page.selectOption('#setCam_photojamtest7', v), done = t => page.waitForFunction(t => document.getElementById('syncDoneText').textContent.includes(t), t, { timeout: 60000 });
  const cut = async (names, act) => { await page.evaluate(() => document.getElementById('stripBtn').click()); for (const f of names) await page.click(`#film button[title*="/${f}.dng"]`); await act(); await page.evaluate(() => document.getElementById('stripBtn').click()); };
  // '가'는 정하기 전에 보정해 둔다
  await page.dblclick('#grid button[title*="/가.dng"]'); await shown(page, '가.dng'); await put1('exp', 1); await page.waitForTimeout(300); await film('나'); assert.deepEqual(await look('exp', 'con'), [0, 0]);
  // 설정에서 라이트룸 프리셋을 불러오면 바로 골라지고, 열려 있는 보정하지 않은 사진에도 바로 적용된다
  await open(page); await page.waitForSelector('#setCam_photojamtest7'); assert.deepEqual(await page.$$eval('#setCams label', l => l.map(x => x.textContent).filter(x => x.endsWith('Test 7'))), [model], '한 카메라가 두 번 나오지 않는다'); assert.equal(await page.inputValue('#setAll'), ''); await load(page, FULL); await page.waitForFunction(() => /‘바다’/.test(document.getElementById('setXmpSay').textContent));
  const sea = await page.inputValue('#setAll'); assert.equal(await page.$eval('#setAll', s => s.selectedOptions[0].text), '바다'); assert.deepEqual(await page.$$eval('#setCam_photojamtest7 option', o => o.slice(0, 3).map(x => x.value)), ['*', '', BASIC]); if (shot) await page.screenshot({ path: path.join(shot, '90-설정.png') }); await close(page);
  assert.deepEqual(await look('exp', 'temp', 'tex'), [.3, -12, 20], '열려 있는 사진'); assert.ok(await page.isDisabled('#undo')); assert.equal(await ed('나'), false); if (shot) await page.screenshot({ path: path.join(shot, '92-기본 프리셋.png') });
  await film('다'); assert.deepEqual(await look('exp', 'temp', 'tex', 'presetAmt'), [.3, -12, 20, 100]); assert.equal(await page.textContent('#presetAmtOf'), '바다'); assert.equal(await ed('다'), false, '보정한 것으로 치지 않는다'); assert.ok(await page.isDisabled('#undo'));
  // 카메라별로 정한 것이 먼저다. 이미 보정한 사진은 그대로다
  await open(page); await cam(BASIC); await close(page); await page.waitForFunction(() => document.getElementById('conN').value === '14'); assert.deepEqual(await look('exp', 'vib'), [0, 38]);
  await film('가'); assert.deepEqual(await look('exp', 'con'), [1, 0], '이미 보정한 사진은 그대로다'); await film('나'); assert.deepEqual(await look('exp', 'con'), [0, 14]);
  // 프리셋을 뺀 것도 기억하고, 초기화하면 프리셋을 적용한 상태로 돌아간다
  await page.evaluate(() => document.querySelector('#presets button').click()); assert.deepEqual(await look('con'), [0]); await film('다'); await film('나'); assert.deepEqual(await look('con'), [0]); await put1('sat', 20); await page.evaluate(() => document.getElementById('resetAll').click()); assert.deepEqual(await look('con', 'sat'), [14, 0]); await page.waitForTimeout(1200); assert.equal(await ed('나'), false);
  // 연 적 없는 사진에 보정을 붙여넣으면 프리셋 위에 얹힌다. 붙여넣은 값은 0이라도 이긴다
  const paste = f => cut([f], async () => { await page.click('#stripSync'); await page.waitForSelector('#syncBox[open]'); for (const b of await page.$$('#syncList input')) await b.setChecked(await b.getAttribute('id') === 'sync_light'); await page.click('#syncGo'); await done('1장에 보정을'); });
  await film('가'); await paste('라'); await film('라'); assert.deepEqual(await look('exp', 'con', 'vib'), [1, 0, 38]); await page.click('#undo'); assert.deepEqual(await look('exp', 'con', 'vib'), [0, 14, 38]); await page.click('#redo'); await page.click('#syncBack'); await done('1장을 전으로 되돌렸어요'); assert.deepEqual(await look('exp', 'con', 'vib'), [0, 14, 38]); assert.equal(await ed('라'), false);
  // 연 적 없는 사진을 자동 보정하거나 내보내도 프리셋에서 시작한다
  await cut(['마'], async () => { await page.click('#film button[title*="/마.dng"]', { button: 'right' }); await page.locator('#ctx button', { hasText: '자동 보정' }).click(); await done('자동 보정했어요'); }); await film('마'); assert.deepEqual(await look('cla', 'shp'), [28, 30]); await page.click('#undo'); assert.deepEqual(await look('con', 'cla'), [14, 28]);
  await open(page); await cam('기본|흑백'); await close(page); await page.click('#film button[title*="/바.dng"]', { button: 'right' }); await page.locator('#ctx button', { hasText: '내보내기' }).click(); await page.selectOption('#target', 'pc'); await choose(out); await page.click('#dirPick'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, out); await page.click('#saveGo'); await page.waitForFunction(() => /내보냈어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 60000 }); await page.click('#saveCancel');
  const gray = await page.evaluate(async b => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))])), c = new OffscreenCanvas(40, 30), g = c.getContext('2d'); g.drawImage(i, 0, 0, 40, 30); const d = g.getImageData(0, 0, 40, 30).data; let m = 0; for (let k = 0; k < d.length; k += 4) m = Math.max(m, Math.abs(d[k] - d[k + 1]), Math.abs(d[k] - d[k + 2])); return m; }, fs.readFileSync(path.join(out, fs.readdirSync(out)[0])).toString('base64')); assert.ok(gray <= 6, '흑백으로 내보낸다 ' + gray);
  // 프리셋에 든 AI 마스크는 열 때 찾는다. 보정한 것으로 치지 않고, 초기화해도 남는다. 찾는 일은 흉내만 낸다
  await page.evaluate(() => { const f = PhotojamAiMask.find; self.realFind = f; PhotojamAiMask.find = async () => PhotoEngine.pack(new Uint8Array(64 * 64).fill(255), 64, 64); }); const names = /얼굴|피사체 밝게/g, masks = async () => ((await page.textContent('#appliedList')).match(names) || []).length, found = k => page.waitForFunction(k => (document.getElementById('appliedList').textContent.match(/얼굴|피사체 밝게/g) || []).length === k, k, { timeout: 60000 });
  await open(page); await load(page, MASK); await page.waitForFunction(() => /골라 주세요/.test(document.getElementById('setXmpSay').textContent)); assert.equal(await page.inputValue('#setAll'), sea, '이미 정한 것이 있으면 바꾸지 않는다'); await cam({ label: '마스크' }); await close(page);
  await film('바'); await found(2); await page.waitForTimeout(900); assert.equal(await ed('바'), false); assert.ok(await page.isDisabled('#undo')); await put1('exp', 1); await page.click('#undo'); assert.equal(await masks(), 2); assert.equal(await ed('바'), false); await put1('exp', 1); await page.waitForTimeout(900); await film('가'); assert.equal(await masks(), 0); await film('바'); assert.equal(await masks(), 2); assert.deepEqual(await look('exp'), [1]); 
  // 다른 사진에 갔다 와도 프리셋을 적용한 처음 모습까지 되돌아가고, 그때도 보정한 것으로 치지 않는다
  await page.click('#undo'); await found(2); assert.deepEqual(await look('exp'), [0]); await page.waitForTimeout(1300); assert.equal(await ed('바'), false); await film('가'); await film('바'); await found(2); await page.waitForTimeout(300); assert.deepEqual(await look('exp'), [0]); assert.ok(await page.isDisabled('#undo')); assert.equal(await ed('바'), false); await page.click('#redo'); assert.deepEqual(await look('exp'), [1]); assert.equal(await masks(), 2);
  await page.evaluate(() => document.getElementById('resetAll').click()); await found(2); assert.deepEqual(await look('exp'), [0]); await page.waitForTimeout(300); assert.equal(await ed('바'), false); await page.evaluate(() => { PhotojamAiMask.find = realFind; });
  // 고른 프리셋을 지우면 포토잼 기본으로 연다
  await page.click('#tabs [data-t=preset]'); for (const t of ['마스크', '바다']) { await page.evaluate(t => document.querySelector(`#mine button[title="${t}"]`).click(), t); await page.waitForFunction(t => document.getElementById('presetName').textContent === t, t, { timeout: 60000 }); await page.click('#presetDel'); await page.click('#presetDel'); }
  await film('다'); assert.deepEqual(await look('exp', 'con'), [0, 0]); assert.equal(await masks(), 0); await open(page); assert.match(await page.$eval('#setAll', s => s.selectedOptions[0].text), /지운 프리셋/); await page.selectOption('#setAll', ''); await cam(BASIC); await close(page); await page.waitForFunction(() => document.getElementById('conN').value === '14');
  // 머문 사진은 디스크에 남아서, 앱을 다시 켜도 현상하지 않는다. 보정하지 않은 사진은 다시 켜도 프리셋을 적용한 그대로다
  await page.waitForTimeout(5000); await page.reload(); await shown(page, '다.dng'); await page.evaluate(() => { if (document.body.classList.contains('gridOn')) document.getElementById('libBtn').click(); }); assert.deepEqual(await look('con'), [14]); assert.equal(await ed('다'), false); const was = n;
  await page.reload(); await shown(page, '다.dng'); assert.equal(n, was, '다시 켜도 현상하지 않는다');
  await open(page); assert.match(await page.textContent('#diskUsed'), /RAW \d+장/); await page.click('#diskClear'); await page.waitForFunction(() => /비어 있어요/.test(document.getElementById('diskUsed').textContent));
  await page.click('#setGpu [data-v=high]'); const file = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'settings.json'); await page.waitForTimeout(300); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).gpu, 'high'); await page.click('#setGpu [data-v=auto]'); await close(page);
  await put(page, { raw: '', raws: {}, disk: 5 }); page.off('worker', count); if (!await page.isVisible('#grid')) await page.click('#libBtn'); await page.selectOption('#gridSort', sort); console.log('PC에서 설정 확인 완료');
}
// 휴대폰: "열기"로 처음 연 RAW에도 들어가고, 보정한 것은 다시 열어도 남는다
async function phone(page) {
  await disk(page); await pace(page); await box(page, process.env.PHOTOJAM_SHOTS && path.join(process.env.PHOTOJAM_SHOTS, '91-설정.png'));
  const f = n => ({ name: n + '.dng', mimeType: 'image/x-adobe-dng', buffer: dng(656 + n.length * 16, 426, 7) }), pick = async n => { await page.setInputFiles('#file', f(n)); await shown(page, n + '.dng'); }, exp = () => page.inputValue('#expN'); await pick('처음');
  await open(page); await load(page, FULL); await page.waitForFunction(() => /‘바다’/.test(document.getElementById('setXmpSay').textContent)); await close(page); assert.equal(await exp(), '0.3'); await pick('그다음'); assert.equal(await exp(), '0.3'); await page.evaluate(() => { const r = document.getElementById('exp'); r.value = 1; r.oninput(); r.onchange(); }); await pick('처음'); assert.equal(await exp(), '0.3'); await pick('그다음'); assert.equal(await exp(), '1');
  await put(page, { raw: '', raws: {}, disk: 1 }); await page.evaluate(() => { document.getElementById('resetAll').click(); document.querySelector('#presets button').click(); }); await page.tap('#tabs [data-t=preset]'); await page.locator('#mine button[title="바다"]').tap(); await page.tap('#presetDel'); await page.tap('#presetDel'); await page.tap('#tabs [data-t=edit]'); console.log('휴대폰에서 설정 확인 완료');
}
module.exports = { pc, phone };

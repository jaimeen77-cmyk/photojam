// 설정 창: 캐시 크기와 디스크 캐시, RAW 기본 프로필(모든 카메라, 카메라별), 사진 넘기는 속도, 그래픽 프로세서
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { dng } = require('./raw-flow.js'), { dcp } = require('./profile.test.js');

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

// PC: 작업 폴더의 RAW에 기본 프로필이 들어가고, 이미 보정한 사진은 그대로다. 디스크 캐시로 다시 현상하지 않고, 그래픽 프로세서는 설정 파일에 남는다
async function pc(page, app, tmp) {
  await disk(page); await pace(page); await box(page);
  const shot = process.env.PHOTOJAM_SHOTS, cams = path.join(tmp, '프로그램 7', 'Adobe', 'CameraRaw', 'CameraProfiles', 'Camera', model); fs.mkdirSync(cams, { recursive: true }); dcps().forEach((b, i) => fs.writeFileSync(path.join(cams, i + '.dcp'), b)); await app.evaluate((_, d) => { process.env.ProgramData = d; }, path.join(tmp, '프로그램 7'));
  const dir = path.join(tmp, '설정 폴더'); fs.mkdirSync(dir); for (const [i, n] of ['가', '나', '다', '라'].entries()) fs.writeFileSync(path.join(dir, n + '.dng'), dng(640 + i * 16, 426, 7));
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.setViewportSize({ width: 1400, height: 900 });
  if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('4장')); const sort = await page.inputValue('#gridSort'); await page.selectOption('#gridSort', 'name');
  let n = 0; const count = w => { if (/raw-worker\.js/.test(w.url())) n++; }; page.on('worker', count); const cam = () => page.inputValue('#cam'), film = async f => { await page.click(`#film button[title*="/${f}.dng"]`); await shown(page, f + '.dng'); await page.waitForTimeout(300); }, ed = f => page.evaluate(f => [...document.querySelectorAll('#film button')].find(b => b.title.includes('/' + f + '.dng')).classList.contains('ed'), f);
  // '가'는 정하기 전에 보정해 둔다
  await page.dblclick('#grid button[title*="/가.dng"]'); await shown(page, '가.dng'); assert.equal(await cam(), ''); await page.evaluate(() => { const r = document.getElementById('exp'); r.value = 1; r.oninput(); r.onchange(); }); await page.waitForTimeout(300);
  await open(page); await page.waitForSelector('#setCam_photojamtest7'); assert.deepEqual(await page.$$eval('#setCams label', l => l.map(x => x.textContent).filter(x => x.endsWith('Test 7'))), [model], '한 카메라가 두 번 나오지 않는다'); await page.selectOption('#setAll', 'Camera Standard'); assert.deepEqual(await page.$$eval(`#setCam_photojamtest7 option`, o => o.map(x => x.value)), ['*', '', 'Camera ST', 'Camera SH v2']); if (shot) await page.screenshot({ path: path.join(shot, '90-설정.png') }); await close(page);
  await film('나'); assert.equal(await cam(), 'Camera ST', '이름이 다른 기종은 짝이 되는 프로필을 쓴다'); assert.equal(await ed('나'), false, '보정한 것으로 치지 않는다'); assert.ok(await page.isDisabled('#undo'));
  await open(page); await page.selectOption('#setCam_photojamtest7', 'Camera SH v2'); await close(page);
  await film('가'); assert.equal(await cam(), '', '이미 보정한 사진은 그대로다'); assert.equal(await page.inputValue('#expN'), '1'); await film('다'); assert.equal(await cam(), 'Camera SH v2', '카메라별로 정한 것이 먼저다');
  // 직접 포토잼 기본으로 바꾼 것은 기억하고, 초기화하면 정해 둔 프로필로 돌아간다
  await page.evaluate(() => { const c = document.getElementById('cam'); c.value = ''; c.onchange({ target: c }); }); await film('나'); assert.equal(await cam(), 'Camera SH v2'); await film('다'); assert.equal(await cam(), ''); await page.evaluate(() => document.getElementById('resetAll').click()); assert.equal(await cam(), 'Camera SH v2'); await page.waitForTimeout(300); assert.equal(await ed('다'), false);
  // 열어 본 적 없는 사진에 보정을 붙여넣어도 기본 프로필이 들어간다
  await film('가'); await page.evaluate(() => document.getElementById('stripBtn').click()); await page.click('#film button[title*="/라.dng"]'); await page.click('#stripSync'); await page.waitForSelector('#syncBox[open]'); for (const b of await page.$$('#syncList input')) await b.setChecked(await b.getAttribute('id') === 'sync_light'); await page.click('#syncGo'); await page.waitForFunction(() => /1장에 보정을/.test(document.getElementById('syncDoneText').textContent)); await page.evaluate(() => document.getElementById('stripBtn').click());
  await film('라'); assert.equal(await cam(), 'Camera SH v2'); assert.equal(await page.inputValue('#expN'), '1'); await page.click('#undo'); assert.equal(await page.inputValue('#expN'), '0'); assert.equal(await cam(), 'Camera SH v2');
  // 머문 사진은 디스크에 남아서, 앱을 다시 켜도 현상하지 않는다
  await page.waitForTimeout(5000); await page.reload(); await shown(page, '라.dng'); await page.evaluate(() => { if (document.body.classList.contains('gridOn')) document.getElementById('libBtn').click(); }); assert.equal(await cam(), 'Camera SH v2'); const was = n;
  await page.reload(); await shown(page, '라.dng'); assert.equal(n, was, '다시 켜도 현상하지 않는다');
  await open(page); assert.match(await page.textContent('#diskUsed'), /RAW \d+장/); await page.click('#diskClear'); await page.waitForFunction(() => /비어 있어요/.test(document.getElementById('diskUsed').textContent));
  await page.click('#setGpu [data-v=high]'); const file = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'settings.json'); await page.waitForTimeout(300); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).gpu, 'high'); await page.click('#setGpu [data-v=auto]'); await close(page);
  await put(page, { all: '', cams: {}, disk: 5 }); page.off('worker', count); if (!await page.isVisible('#grid')) await page.click('#libBtn'); await page.selectOption('#gridSort', sort); console.log('PC에서 설정 확인 완료');
}
// 휴대폰: 넣어 둔 프로필이 처음 연 RAW에 들어간다
async function phone(page) {
  await disk(page); await pace(page); await box(page, process.env.PHOTOJAM_SHOTS && path.join(process.env.PHOTOJAM_SHOTS, '91-설정.png'));
  const f = n => ({ name: n + '.dng', mimeType: 'image/x-adobe-dng', buffer: dng(656, 426, 7) }); await page.setInputFiles('#file', f('처음')); await shown(page, '처음.dng'); await page.setInputFiles('#camFile', dcps().map((buffer, i) => ({ name: i + '.dcp', mimeType: 'application/octet-stream', buffer }))); await page.waitForFunction(() => /프로필 3개를 넣었어요/.test(document.getElementById('msg').textContent));
  await open(page); await page.selectOption('#setCam_photojamtest7', 'Camera SH v2'); await close(page); await page.setInputFiles('#file', f('다음')); await shown(page, '다음.dng'); assert.equal(await page.inputValue('#cam'), 'Camera SH v2'); await put(page, { cams: {}, disk: 1 }); console.log('휴대폰에서 설정 확인 완료');
}
module.exports = { pc, phone };

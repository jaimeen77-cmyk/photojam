// RAW를 오갈 때 다시 현상하지 않는지 확인한다. 사진 작업자(raw-worker.js)가 몇 번 떴는지 센다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { dcp, sony } = require('./profile.test.js'), fold = require('./fold.js');

// LibRaw가 읽을 수 있는 가장 작은 DNG: 압축하지 않은 16비트 RGGB. shot: {day, iso}를 주면 촬영 값도 적는다
function dng(w, h, seed, shot) {
  const s16 = 3, u32 = 4, tags = [], tail = []; let at = 0;
  const px = Buffer.alloc(w * h * 2); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 2) px.writeUInt16LE(Math.round(4000 + 30000 * ((x * (seed + 1) / w + y / h) % 1) * (y % 2 === x % 2 && y % 2 ? .6 : 1)), i);
  const add = (tag, type, vals) => tags.push([tag, type, vals]);
  const rat = v => Buffer.concat(v.map(n => { const b = Buffer.alloc(8); b.writeInt32LE(Math.round(n * 10000), 0); b.writeInt32LE(10000, 4); return b; })), str = s => Buffer.from(s + '\0');
  add(254, u32, [0]); add(256, u32, [w]); add(257, u32, [h]); add(258, s16, [16]); add(259, s16, [1]); add(262, s16, [32803]); add(271, 2, str('Photojam')); add(272, 2, str('Test ' + seed)); add(273, u32, ['px']); add(274, s16, [1]); add(277, s16, [1]); add(278, u32, [h]); add(279, u32, [px.length]);
  add(33421, s16, [2, 2]); add(33422, 1, Buffer.from([0, 1, 1, 2])); if (shot) add(34665, u32, ['shot']); add(50706, 1, Buffer.from([1, 4, 0, 0])); add(50708, 2, str('Photojam Test')); add(50717, u32, [65535]); add(50721, 10, rat([1, 0, 0, 0, 1, 0, 0, 0, 1])); add(50728, 5, rat([1, 1, 1])); add(50778, s16, [21]);
  const base = 8 + 2 + tags.length * 12 + 4, ifd = Buffer.alloc(base - 8); ifd.writeUInt16LE(tags.length, 0); let extra = 0;
  const bytes = ([, t, v]) => Buffer.isBuffer(v) ? v : Buffer.concat(v.map(n => { const b = Buffer.alloc(t === s16 ? 2 : 4); t === s16 ? b.writeUInt16LE(n) : b.writeUInt32LE(n); return b; }));
  for (const t of tags) if (Buffer.isBuffer(t[2]) && t[2].length > 4) extra += t[2].length + t[2].length % 2;
  for (const [i, t] of tags.entries()) { if (t[2][0] === 'px') t[2] = [base + extra]; if (t[2][0] === 'shot') t[2] = [base + extra + px.length]; const b = bytes(t), o = 2 + i * 12, n = b.length / { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 }[t[1]]; ifd.writeUInt16LE(t[0], o); ifd.writeUInt16LE(t[1], o + 2); ifd.writeUInt32LE(n, o + 4);
    if (b.length <= 4) b.copy(ifd, o + 8); else { ifd.writeUInt32LE(base + at, o + 8); tail.push(b, Buffer.alloc(b.length % 2)); at += b.length + b.length % 2; } }
  const ex = Buffer.alloc(shot ? 50 : 0); if (shot) { ex.writeUInt16LE(2, 0); [[0x8827, s16, 1, shot.iso], [0x9003, 2, 20, base + extra + px.length + 30]].forEach(([k, t, n, v], i) => { const o = 2 + i * 12; ex.writeUInt16LE(k, o); ex.writeUInt16LE(t, o + 2); ex.writeUInt32LE(n, o + 4); ex.writeUInt32LE(v, o + 8); }); ex.write(shot.day + '\0', 30, 'latin1'); }
  return Buffer.concat([Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0]), ifd, ...tail, px, ex]);
}

// 용량을 넘으면 오래 안 본 것부터 버린다
async function cache(page) {
  const r = await page.evaluate(async () => {
    const c = PhotoRawCache(1000), f = n => new File([new Uint8Array(100).fill(n)], n + '.arw'), d = n => ({ px: new Uint8Array(n) }), out = {};
    c.put('a', f(1), d(300)); c.put('b', f(2), d(300)); out.two = c.size; c.get('a'); c.put('c', f(3), d(300)); out.old = [!!c.get('a'), !!c.get('b'), !!c.get('c')];
    c.link('a', '폴더/1'); out.link = c.get('폴더/1')?.file.name; c.put('a', f(1), d(200)); out.again = !!c.get('폴더/1'); c.link('c', '폴더/1'); out.moved = c.get('폴더/1')?.file.name;
    c.put('큰 것', f(4), d(2000)); out.big = c.size; const x = await c.id(f(1)), y = await c.id(new File([f(1)], '다른 이름.arw')), z = await c.id(f(2)); out.same = x === y; out.diff = x !== z; return out;
  });
  assert.deepEqual(r, { two: 2, old: [true, false, true], link: '1.arw', again: true, moved: '3.arw', big: 0, same: true, diff: true });
}
// 현상한 횟수를 센다
const counter = page => { let n = 0; const f = w => { if (/raw-worker\.js/.test(w.url())) n++; }; page.on('worker', f); return { get n() { return n; }, stop: () => page.off('worker', f) }; };
const shown = (page, name) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), name, { timeout: 60000 });
const exp = async (page, v) => { await fold.only(page, 'basic'); await page.fill('#expN', v); await page.press('#expN', 'Tab'); };
const still = async page => { for (let a = '', n = 0; n < 40; n++) { const b = await colors(page); if (a === b) return b; a = b; await page.waitForTimeout(400); } }; // 다시 그리기가 끝나 막대그래프가 멈출 때까지 기다린다
const colors = page => page.evaluate(() => { const c = document.createElement('canvas'), x = c.getContext('2d'), h = document.getElementById('hist'); c.width = h.width; c.height = h.height; x.drawImage(h, 0, 0); return c.toDataURL(); });

// 카메라 프로필: 고르면 색이 바뀌고, 없는 이름은 알려 준다. want: 목록에 있어야 할 이름
// 화면의 캔버스를 직접 읽으면 크롬이 그리는 방식을 바꿔 선이 조금 달라지므로, 옮겨 그려서 읽는다
const mean = page => page.evaluate(() => { const h = document.getElementById('hist'), c = document.createElement('canvas'); c.width = h.width; c.height = h.height; const x = c.getContext('2d'); x.drawImage(h, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) if (d[i + k] > 100) s[k]++; return s; });
async function profile(page, want) {
  await page.click('#tabs [data-t=profile]'); const names = () => page.$$eval('#cam option', o => o.map(x => x.value)), pick = async v => { await page.selectOption('#cam', v); await page.waitForTimeout(500); };
  assert.deepEqual(await names(), ['', 'Photojam Camera', ...want]); const a = await colors(page); await pick('Camera SH v2'); const b = await colors(page); assert.notEqual(a, b, '프로필을 고르면 색이 바뀐다');
  await pick('Camera BW'); const [r, g, bl] = await mean(page); assert.ok(Math.abs(r - g) < 40 && Math.abs(g - bl) < 40, '흑백 프로필은 회색이다: ' + [r, g, bl]);
  await page.click('#undo'); await page.waitForTimeout(500); assert.equal(await page.inputValue('#cam'), 'Camera SH v2'); assert.equal(await colors(page), b); await pick(''); assert.equal(await page.inputValue('#cam'), ''); assert.equal(await colors(page), a, '되돌리면 처음과 같다'); await page.click('#tabs [data-t=edit]');
}
const dcps = model => [dcp({ name: 'Camera SH v2', model, ev: -.2, curve: [0, 0, .2, .4, 1, 1], look: () => [25, 1.2, 1] }), dcp({ name: 'Camera SH', model, look: () => [25, 1.2, 1] }), dcp({ name: 'Camera BW', model, curve: [0, 0, 1, 1], look: () => [0, 0, 1] })];

// JPEG: 소니 카메라가 적은 색 설정을 읽어 그 색을 풀고 고른 프로필을 입힌다
async function jpeg(page, look, shot) {
  const js = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 600; c.height = 400; for (let i = 0; i < 60; i++) { x.fillStyle = `hsl(${i * 6} ${30 + i}% ${20 + i}%)`; x.fillRect(i * 10, 0, 10, 400); } return c.toDataURL('image/jpeg', .95).split(',')[1]; }), 'base64');
  await page.setInputFiles('#file', { name: 'jpg-' + look + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([js.subarray(0, 2), sony(look), js.subarray(2)]) }); await shown(page, 'jpg-' + look + '.jpg'); await page.click('#tabs [data-t=profile]'); 
  const pick = async v => { await page.selectOption('#cam', v); await page.waitForTimeout(500); return still(page); }, info = () => page.textContent('#camInfo');
  assert.deepEqual(await page.$$eval('#cam option', o => o.map(x => x.value)), ['', 'Camera BW', 'Camera SH v2', 'Camera ST']); const a = await still(page), b = await pick('Camera SH v2'); assert.notEqual(a, b, 'JPEG에도 프로필이 적용된다');
  if (look === 'BW') assert.match(await info(), /흑백으로 찍은/); else assert.match(await info(), /"카메라 ST"로 찍은 사진/); if (shot) await page.screenshot({ path: shot });
  await pick('Camera BW'); const [r, g, bl] = await mean(page); assert.ok(Math.max(r, g, bl) - Math.min(r, g, bl) < r * .02, '흑백 프로필은 회색이다: ' + [r, g, bl]); assert.equal(await pick(''), a); await page.click('#tabs [data-t=edit]');
}
const a1 = [...dcps('Sony ILCE-1M2'), dcp({ name: 'Camera ST', model: 'Sony ILCE-1M2', curve: [0, 0, .2, .4, 1, 1], look: () => [0, 1, 1] })];

// 작업 폴더의 RAW 두 장을 오간다
async function pc(page, app, tmp) {
  const cams = path.join(tmp, '프로그램', 'Adobe', 'CameraRaw', 'CameraProfiles', 'Camera', 'Photojam Test 1'); fs.mkdirSync(cams, { recursive: true }); dcps('Photojam Test 1').forEach((b, i) => fs.writeFileSync(path.join(cams, i + '.dcp'), b)); const one = path.join(cams, '..', 'Sony ILCE-1M2'); fs.mkdirSync(one); a1.forEach((b, i) => fs.writeFileSync(path.join(one, i + '.dcp'), b)); await app.evaluate((_, d) => { process.env.ProgramData = d; }, path.join(tmp, '프로그램'));
  await cache(page); const dir = path.join(tmp, 'RAW 폴더'), u = p => p.split(path.sep).join('/'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, '하나.dng'), dng(640, 426, 1)); fs.writeFileSync(path.join(dir, '둘.dng'), dng(640, 426, 2));
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir);
  await page.setViewportSize({ width: 1400, height: 900 }); if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('2장'));
  const n = counter(page), film = f => page.click(`#film button[title^="${u(dir)}/${f}"]`);
  await page.dblclick(`#grid button[title^="${u(dir)}/하나.dng"]`); await shown(page, '하나.dng'); await page.waitForTimeout(300); await profile(page, ['Camera BW', 'Camera SH v2']); await exp(page, '1'); await page.waitForTimeout(1000); const first = await still(page);
  await film('둘.dng'); await shown(page, '둘.dng'); assert.equal(await page.inputValue('#expN'), '0'); assert.equal(n.n, 2, '처음 열 때는 한 번씩 현상한다');
  for (const f of ['하나.dng', '둘.dng']) fs.renameSync(path.join(dir, f), path.join(dir, f + '.bak')); // 파일도 다시 읽지 않는다
  for (const f of ['하나.dng', '둘.dng', '하나.dng']) { await film(f); await shown(page, f); }
  await page.waitForTimeout(400); assert.equal(n.n, 2, '오갈 때는 다시 현상하지 않는다'); assert.equal(await page.inputValue('#expN'), '1', '보정값은 사진마다 남는다'); await page.waitForTimeout(600); assert.equal(await still(page), first, '같은 모습으로 돌아온다');
  // RAW 세부 정보: 다시 현상해도 보정과 실행 취소 기록이 남는다. 슈퍼 해상도: 두 배 크기로 저장한다
  await page.evaluate(() => document.querySelector('[data-s=detail] .fold').click()); await page.click('#rd'); await page.waitForFunction(() => document.getElementById('rd').checked && !document.body.classList.contains('wait') && !document.getElementById('msg').textContent, null, { timeout: 60000 }); await page.waitForTimeout(500);
  assert.equal(n.n, 3, '한 번 다시 현상한다'); assert.equal(await page.inputValue('#expN'), '1'); await page.click('#undo'); await page.waitForTimeout(1000); assert.equal(await page.isChecked('#rd'), false); assert.equal(await page.inputValue('#expN'), '1', '기록이 남는다'); assert.equal(await colors(page), first, '되돌리면 처음과 같다');
  // 슈퍼 해상도를 켜면 RAW 세부 정보도 함께 켜지고, 끄면 함께 꺼진다. 직접 켠 것은 남는다
  const fine = v => page.waitForFunction(v => document.getElementById('rd').checked === v && !document.getElementById('msg').textContent, v, { timeout: 60000 }); await page.check('#sr'); assert.equal(await page.isChecked('#rd'), true, '슈퍼 해상도와 함께 켜진다'); await fine(true);
  await page.uncheck('#sr'); assert.equal(await page.isChecked('#rd'), false, '함께 켜진 것은 함께 꺼진다'); await fine(false); assert.equal(await colors(page), first);
  await page.check('#rd'); await fine(true); await page.check('#sr'); await page.uncheck('#sr'); assert.equal(await page.isChecked('#rd'), true, '직접 켠 것은 남는다'); await page.uncheck('#rd'); await fine(false);
  await page.check('#sr'); await page.uncheck('#rd'); assert.deepEqual([await page.isChecked('#sr'), await page.isChecked('#rd')], [true, false], '세부 정보만 따로 끌 수 있다'); await fine(false); await page.uncheck('#sr');
  // 다시 현상하는 동안 실행 취소하거나 고친 것을 잃지 않는다
  await page.check('#sr'); await page.click('#undo'); await fine(false); await page.waitForTimeout(500); assert.deepEqual([await page.isChecked('#sr'), await page.isChecked('#rd')], [false, false], '현상하는 동안 되돌린 것이 남는다');
  await page.check('#sr'); await page.click('#save'); await page.click('#saveGo'); await page.waitForFunction(() => /내보냈어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 }); assert.match(await page.textContent('#saveInfo'), /1280×852/); await page.click('#saveCancel');
  await film('둘.dng'); await shown(page, '둘.dng'); await twoAi(page);
  const shot = process.env.PHOTOJAM_SHOTS; await jpeg(page, 'Standard', shot && path.join(shot, 'jpg-프로필-pc.png')); await jpeg(page, 'BW');
  n.stop(); console.log('PC에서 RAW 오가기 확인 완료');
}
// RAW 세부 정보를 켠 것과 끈 것의 AI 결과를 따로 기억한다. 한 번씩 계산한 뒤에는 켜고 꺼도, 다른 사진에 갔다 와도 다시 계산하지 않는다
async function twoAi(page) {
  // 모델 대신 바로 끝나는 계산을 넣고 몇 번 불렀는지 센다
  await page.evaluate(() => { self.asked = { denoise: 0, super: 0 }; self.realRun = photoAI.run; photoAI.run = async (name, { inp: { data, dims: [, , h, w] } }) => { self.asked[name]++; if (name === 'denoise') return { out: { data: data.map(v => v * .8) } };
    const o = new Float32Array(w * h * 12); for (let c = 0; c < 3; c++) for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) o[(c * h * 2 + y) * w * 2 + x] = data[(c * h + (y >> 1)) * w + (x >> 1)] * (x & 1 ? 1.1 : .9); return { out: { data: o } }; }; });
  const asked = () => page.evaluate(() => ({ ...self.asked })), calm = v => page.waitForFunction(v => document.getElementById('rd').checked === v && !document.body.classList.contains('wait') && !document.getElementById('msg').textContent && ['aiInfo', 'sharpInfo'].every(i => /세기를 바꿀 수/.test(document.getElementById(i).textContent)), v, { timeout: 60000 });
  const turn = async v => { await page.click('#rd'); await calm(v); return still(page); };
  await fold.only(page, 'detail'); await page.click('#aiGo'); assert.equal(await page.isChecked('#rd'), true, '노이즈 축소를 누르면 RAW 세부 정보도 바로 켜진다'); await page.waitForFunction(() => /세기를 바꿀 수/.test(document.getElementById('aiInfo').textContent), null, { timeout: 60000 }); const alone = (await asked()).denoise;
  await page.click('#sharpGo'); await calm(true); const on = await still(page), one = await asked(); assert.ok(one.denoise > 0 && one.super > 0); assert.equal(one.denoise, alone);
  const off = await turn(false), two = await asked(); assert.deepEqual(two, { denoise: one.denoise * 2, super: one.super * 2 }, '픽셀이 달라져서 한 번은 새로 계산한다');
  assert.equal(await turn(true), on, '켠 결과로 돌아온다'); assert.equal(await turn(false), off, '끈 결과로 돌아온다'); assert.deepEqual(await asked(), two, '켜고 꺼도 다시 계산하지 않는다');
  await page.click('#film button[title*="/하나.dng"]'); await shown(page, '하나.dng'); await page.click('#film button[title*="/둘.dng"]'); await shown(page, '둘.dng'); await calm(false); await turn(true); assert.deepEqual(await asked(), two, '다른 사진에 갔다 와도 둘 다 남아 있다');
  // 앞에서 세부 정보만 껐다 켰으니 직접 켠 것이라 노이즈 축소를 꺼도 남는다. 처음부터 다시 켠 것은 막대를 0으로 내려도 함께 꺼진다
  await page.click('#aiGo'); assert.equal(await page.isChecked('#rd'), true); await page.click('#rd'); await page.waitForTimeout(1500); await page.fill('#aiN', '30'); await page.press('#aiN', 'Tab'); assert.equal(await page.isChecked('#rd'), true, '막대로 켜도 함께 켜진다'); await calm(true); await page.fill('#aiN', '0'); await page.press('#aiN', 'Tab'); assert.equal(await page.isChecked('#rd'), false); await page.waitForTimeout(1500);
  // 계산이 끝나자마자 켜도 끝까지 저장한 뒤에 다시 현상한다
  await page.click('#resetAll'); await page.waitForTimeout(500); await page.evaluate(async () => { const db = await new Promise(ok => { const q = indexedDB.open('photojam'); q.onsuccess = () => ok(q.result); }), t = db.transaction('s', 'readwrite'), s = t.objectStore('s'); for (const k of await new Promise(ok => { const q = s.getAllKeys(); q.onsuccess = () => ok(q.result); })) if (/^ais?:/.test(k)) s.delete(k); await new Promise(ok => { t.oncomplete = ok; }); db.close();
    const pack = PhotoDenoise.pack; self.packs = []; PhotoDenoise.pack = async (...a) => { self.packs.push('시작'); await new Promise(r => setTimeout(r, 1500)); try { return await pack(...a); } finally { self.packs.push('끝'); } }; self.unslow = () => { PhotoDenoise.pack = pack; }; });
  await film0(page); const start = await asked(); await page.click('#aiGo'); await page.waitForFunction(() => self.packs.length === 1, null, { timeout: 60000 }); await page.click('#rd'); await page.waitForFunction(() => /저장하고 있어요/.test(document.getElementById('msg').textContent));
  const ready = v => page.waitForFunction(v => document.getElementById('rd').checked === v && !document.body.classList.contains('wait') && !document.getElementById('msg').textContent && /세기를 바꿀 수/.test(document.getElementById('aiInfo').textContent) && self.packs.length % 2 === 0, v, { timeout: 60000 });
  await ready(false); await page.click('#rd'); await ready(true); assert.equal((await asked()).denoise - start.denoise, one.denoise * 2, '저장이 끝나기 전에 켜도 결과를 잃지 않는다');
  // 저장을 기다리는 동안 다른 사진을 고르면 그 사진이 열린다
  await page.click('#resetAll'); await page.waitForTimeout(500); await page.evaluate(async () => { self.packs = []; const q = indexedDB.open('photojam'), db = await new Promise(ok => { q.onsuccess = () => ok(q.result); }), t = db.transaction('s', 'readwrite'), s = t.objectStore('s'); for (const k of await new Promise(ok => { const r = s.getAllKeys(); r.onsuccess = () => ok(r.result); })) if (/^ai:/.test(k)) s.delete(k); await new Promise(ok => { t.oncomplete = ok; }); db.close(); });
  await film0(page); await page.click('#aiGo'); await page.waitForFunction(() => self.packs.length === 1, null, { timeout: 60000 }); await page.click('#rd'); await page.click('#film button[title*="/하나.dng"]'); await shown(page, '하나.dng'); await page.waitForTimeout(2500); assert.equal(await page.textContent('#fileName'), '하나.dng');
  // 저장이 막 끝나는 순간에 골라도 그 사진이 열린다. 저장을 마치며 다시 현상하기 시작하면 고른 것이 무시된 적이 있다
  // 앞에서 켠 AI 결과가 사진을 열 때 다시 계산되어 저장 중일 수 있다. 그 저장이 끝난 뒤에 세기 시작해야 새로 시작한 저장과 섞이지 않는다. 저장하다가 사진이 바뀌어 그만둔 것도 끝난 것으로 센다
  const saved = () => page.waitForFunction(() => self.packs.length % 2 === 0, null, { timeout: 60000 });
  for (const wait of [0, 5, 15, 30]) {
    await page.click('#film button[title*="/둘.dng"]'); await shown(page, '둘.dng'); await page.click('#resetAll'); await page.waitForTimeout(300); await saved(); await page.evaluate(async wait => { self.packs = []; const q = indexedDB.open('photojam'), db = await new Promise(ok => { q.onsuccess = () => ok(q.result); }), t = db.transaction('s', 'readwrite'), s = t.objectStore('s'); for (const k of await new Promise(ok => { const r = s.getAllKeys(); r.onsuccess = () => ok(r.result); })) if (/^ai:/.test(k)) s.delete(k); await new Promise(ok => { t.oncomplete = ok; }); db.close();
      const pack = PhotoDenoise.pack; PhotoDenoise.pack = async (...a) => { const b = await pack(...a); PhotoDenoise.pack = pack; setTimeout(() => document.querySelector('#film button[title*="/하나.dng"]').click(), wait); return b; }; }, wait);
    await film0(page); await page.click('#aiGo'); await page.waitForFunction(() => self.packs.length === 1, null, { timeout: 60000 }); await page.click('#rd'); await shown(page, '하나.dng'); await page.waitForTimeout(500); assert.equal(await page.textContent('#fileName'), '하나.dng');
  }
  await page.evaluate(() => { photoAI.run = self.realRun; self.unslow(); });
}
// 보정을 모두 지운 뒤 다른 사진에 갔다 와서, 계산하지 않은 상태로 만든다
async function film0(page) { await page.click('#film button[title*="/하나.dng"]'); await shown(page, '하나.dng'); await page.click('#film button[title*="/둘.dng"]'); await shown(page, '둘.dng'); await fold.only(page, 'detail'); }
// 파일로 연 RAW를 오간다. 현상하는 중에 다른 사진으로 갔다 와도 한 번만 현상한다
async function phone(page) {
  await cache(page); const f = (n, w = 640) => ({ name: n + '.dng', mimeType: 'image/x-adobe-dng', buffer: dng(w, w * 2 / 3 & ~1, +n) }), n = counter(page), open = x => page.setInputFiles('#file', x);
  for (const i of ['1', '2', '1', '2']) { await open(f(i)); await shown(page, i + '.dng'); } assert.equal(n.n, 2);
  // 파일로 넣은 프로필은 기억한다. 다른 카메라의 것과 프로필이 아닌 파일은 섞이지 않는다
  await open(f('1')); await shown(page, '1.dng'); assert.deepEqual(await page.$$eval('#cam option', o => o.map(x => x.value)), ['', 'Photojam Camera']); assert.equal(await page.inputValue('#cam'), '', '견줄 카메라 JPG가 없는 RAW는 포토잼 기본으로 시작한다'); const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });
  await page.setInputFiles('#camFile', [...dcps('Photojam Test 1').map((b, i) => file(i + '.dcp', b)), file('다른 카메라.dcp', dcps('Photojam Test 2')[0]), file('사진.dcp', Buffer.from('아님'))]); await page.waitForFunction(() => /프로필 4개를 넣었어요.*1개는 뺐어요/.test(document.getElementById('msg').textContent)); await page.waitForTimeout(300);
  await profile(page, ['Camera BW', 'Camera SH v2']); await open(f('2')); await shown(page, '2.dng'); assert.deepEqual(await page.$$eval('#cam option', o => o.map(x => x.value)), ['', 'Photojam Camera', 'Camera SH v2']); assert.equal(n.n, 2);
  const slow = f('3', 3000); await open(slow); await page.waitForFunction(() => /현상/.test(document.getElementById('msg').textContent)); await open(f('1')); await shown(page, '1.dng'); await open(slow); await shown(page, '3.dng'); assert.equal(n.n, 3);
  await page.setInputFiles('#camFile', a1.map((b, i) => file(i + '.dcp', b))); await page.waitForFunction(() => /프로필 4개를 넣었어요/.test(document.getElementById('msg').textContent)); const shot = process.env.PHOTOJAM_SHOTS; await jpeg(page, 'Standard', shot && path.join(shot, 'jpg-프로필-폰.png'));
  n.stop(); console.log('휴대폰에서 RAW 오가기 확인 완료');
}
// 다음 사진 미리 열기: 원본을 치워도 다음 두 장이 열리면 메모리에 있던 것이다
async function ahead(page, app, tmp) {
  const dir = path.join(tmp, '미리 열기'), jpg = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), names = ['1.jpg', '2.jpg', '3.dng', '4.dng', '5.jpg', '6.jpg']; fs.mkdirSync(dir);
  for (const f of names) fs.writeFileSync(path.join(dir, f), f.endsWith('dng') ? dng(640, 426, +f[0]) : jpg);
  const hide = (...l) => l.forEach(f => fs.renameSync(path.join(dir, f), path.join(dir, f + '.bak'))), back = (...l) => l.forEach(f => fs.renameSync(path.join(dir, f + '.bak'), path.join(dir, f)));
  await page.evaluate(() => { const f = self.createImageBitmap; self.made = 0; self.createImageBitmap = async (...a) => { const b = await f(...a); if (a.length === 1) self.made++; return b; }; self.plain = f; }); // 작은 그림은 크기를 함께 넘기므로 세지 않는다
  const made = async v => { await page.waitForFunction(v => self.made >= v, v, { timeout: 60000 }); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => self.made), v, 'JPEG를 푼 횟수'); };
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir);
  if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('6장')); const sort = await page.inputValue('#gridSort'); await page.selectOption('#gridSort', 'name');
  const n = counter(page), key = async (k, f) => { await page.keyboard.press(k); await shown(page, f); }, until = async v => { for (let i = 0; n.n < v && i < 300; i++) await page.waitForTimeout(100); await page.waitForTimeout(1500); assert.equal(n.n, v, '현상한 횟수'); };
  await page.dblclick(`#grid button[title*="/1.jpg"]`); await shown(page, '1.jpg'); await page.click('#fileName'); await until(1); await made(2); // 2.jpg와 3.dng를 열어 둔다
  hide('2.jpg', '3.dng'); await key('ArrowRight', '2.jpg'); await until(2); await made(2); await key('ArrowRight', '3.dng'); assert.equal(n.n, 2, '미리 현상한 것을 쓴다'); await made(3); back('2.jpg', '3.dng');
  await key('ArrowRight', '4.dng'); await made(4); // 5.jpg, 6.jpg
  // 앞으로 돌아가면 앞쪽 사진을 연다. 멀리 있는 사진을 골라도 그 사진이 열린다
  await key('ArrowLeft', '3.dng'); await made(6); hide('1.jpg', '2.jpg'); await key('ArrowLeft', '2.jpg'); await key('ArrowLeft', '1.jpg'); await made(6); back('1.jpg', '2.jpg');
  await page.click('#film button[title*="/6.jpg"]'); await shown(page, '6.jpg'); await made(7); assert.equal(n.n, 2);
  await page.evaluate(() => { self.createImageBitmap = self.plain; }); await page.click('#libBtn'); await page.selectOption('#gridSort', sort); n.stop(); console.log('다음 사진 미리 열기 확인 완료');
}
// 여러 장 자동 보정: 줄여서 여러 장을 함께 현상하고, 원본 크기로 열어 잰 것과 값이 같다. 멈추면 하던 현상도 바로 그만둔다
async function auto(page, app, tmp) {
  const dir = path.join(tmp, 'RAW 자동 보정'), names = ['1', '2', '3', '4', '5']; fs.mkdirSync(dir); names.forEach((n, i) => fs.writeFileSync(path.join(dir, n + '.dng'), i ? dng(2400, 1600, i) : dng(1200, 800, 7)));
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); const tile = f => page.locator(`#grid button[title*="RAW 자동 보정/${f}.dng"]`), said = t => page.waitForFunction(t => !document.getElementById('syncDone').hidden && document.getElementById('syncDoneText').textContent.includes(t), t, { timeout: 90000 });
  if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await tile(5).waitFor(); const ks = ['exp', 'con', 'hi', 'sh', 'wh', 'bl', 'vib', 'sat'];
  // 작업자가 받은 일과 돌려준 크기, 한꺼번에 몇이 돌았는지 적는다
  await page.evaluate(() => { const W = self.Worker, log = self.rawLog = { sizes: [], now: 0, most: 0, slow: 0 }; self.plainWorker = W; self.Worker = class extends W { constructor(u, o) { super(u, o); if (!/raw-worker/.test(u)) return; this.raw = true; log.most = Math.max(log.most, ++log.now); this.addEventListener('message', e => log.sizes.push(Math.max(e.data.w, e.data.h))); }
    postMessage(m, t) { if (this.raw && log.slow) setTimeout(() => super.postMessage(m, t), log.slow); else super.postMessage(m, t); } terminate() { if (this.raw) { this.raw = false; log.now--; } super.terminate(); } }; });
  const log = () => page.evaluate(() => ({ ...self.rawLog })), pickAll = async () => { if (await page.isVisible('#pickNone')) await page.click('#pickNone'); await tile(1).click(); for (const f of names.slice(1)) await tile(f).click({ modifiers: ['Control'] }); await tile(1).click({ button: 'right' }); await page.locator('#ctx button', { hasText: '자동 보정' }).click(); };
  await page.evaluate(() => { self.rawLog.slow = 60000; }); await pickAll(); await page.waitForFunction(() => /현상하는 중/.test(document.getElementById('autoInfo').textContent)); const t = Date.now(); await page.click('#autoStop'); await said('5장은 하지 않았어요'); assert.ok(Date.now() - t < 5000, '기다리지 않고 멈춘다'); assert.equal((await log()).now, 0, '남은 작업자가 없다');
  await page.evaluate(() => { Object.assign(self.rawLog, { slow: 0, most: 0, sizes: [] }); }); await pickAll(); await said('5장을 자동 보정했어요'); const r = await log(), many = await page.evaluate(() => (navigator.deviceMemory || 8) <= 4 ? 1 : Math.max(1, Math.min(3, navigator.hardwareConcurrency >> 1)));
  assert.deepEqual(r.sizes.sort(), [1200, 1200, 1200, 1200, 1200], '큰 것은 절반으로, 작은 것은 그대로 현상한다'); assert.equal(r.most, many, '함께 현상한 장수'); assert.equal(r.now, 0);
  const values = () => page.evaluate(ks => ks.map(k => +document.getElementById(k + 'N').value), ks);
  await page.evaluate(() => { self.rawLog.sizes = []; }); await tile(3).dblclick(); await shown(page, '3.dng'); assert.ok((await log()).sizes.includes(2400), '열 때는 원본 크기로 현상한다'); const quick = await values(); await fold.only(page, 'basic'); await page.click('#auto'); await page.waitForTimeout(300); const full = await values(); assert.ok(quick.some(v => v) && quick.every((v, i) => Math.abs(v - full[i]) <= (i ? 1 : .05) + 1e-9), `원본 크기로 잰 값과 같다: ${quick} / ${full}`);
  await page.evaluate(() => { self.Worker = self.plainWorker; }); await page.click('#libBtn'); console.log('RAW 여러 장 자동 보정 확인 완료');
}
// 한 번 현상한 RAW는 내보내기에서도 다시 현상하지 않는다. 앱을 다시 켜서 메모리에 둔 것을 비운 뒤에도 디스크 캐시의 것을 쓴다
async function exported(page, app, tmp) {
  const dir = path.join(tmp, 'RAW 내보내기'), out = path.join(tmp, 'RAW 내보낸 곳'), names = ['1', '2', '3', '4']; fs.mkdirSync(dir); fs.mkdirSync(out); names.forEach((n, i) => fs.writeFileSync(path.join(dir, n + '.dng'), dng(640 + i * 32, 440, 5)));
  const pick = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d), tile = f => page.locator(`#grid button[title*="RAW 내보내기/${f}.dng"]`), grid = async () => { if (!await page.isVisible('#grid')) await page.click('#libBtn'); await tile(1).waitFor(); };
  await pick(dir); if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await tile(4).waitFor(); const n = counter(page);
  // 모두 골라 내보내고, 그동안 나온 글을 돌려준다
  const run = async () => { await grid(); if (await page.isVisible('#pickNone')) await page.click('#pickNone'); await tile(1).click(); for (const f of names.slice(1)) await tile(f).click({ modifiers: ['Control'] }); await page.click('#pickSave'); await page.selectOption('#target', 'pc'); await pick(out); await page.click('#dirPick'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, out);
    await page.evaluate(() => { self.said = []; const i = document.getElementById('saveInfo'); new MutationObserver(() => self.said.push(i.textContent)).observe(i, { childList: true }); }); await page.click('#saveGo'); await page.waitForFunction(() => /^4장을.*내보냈어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 }); await page.click('#saveCancel'); return page.evaluate(() => self.said.some(t => /현상/.test(t))); };
  // 1과 2는 잠깐씩만 보고 지나간다. 3은 미리 열어 둔 것이다
  await tile(1).dblclick(); await shown(page, '1.dng'); await page.click('#film button[title*="RAW 내보내기/2.dng"]'); await shown(page, '2.dng'); await page.waitForTimeout(6000); const seen = n.n; assert.ok(seen >= 2 && seen <= 4, '본 사진: ' + seen);
  await page.reload(); await page.waitForTimeout(1500); await page.waitForFunction(() => !document.body.classList.contains('wait')); await page.waitForTimeout(1500); const again = n.n; await run(); assert.ok(n.n <= 4, `한 장에 한 번만 현상한다: ${seen}, ${again}, ${n.n}`);
  await page.waitForTimeout(4000); await page.reload(); await page.waitForTimeout(1500); await page.waitForFunction(() => !document.body.classList.contains('wait')); const was = n.n; assert.equal(was, 4); assert.equal(await run(), false, '현상한다는 글이 나오지 않는다'); assert.equal(n.n, was, '다시 내보내도 현상하지 않는다');
  assert.equal(fs.readdirSync(out).length, 8); n.stop(); console.log('내보낼 때 다시 현상하지 않기 확인 완료');
}
module.exports = { dng, pc, phone, ahead, exported, auto };

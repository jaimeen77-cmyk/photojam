// 고른 사진으로 GIF와 영상 만들기(make.js, make-movie.js): 고르고, 만들고, 같은 폴더에 생겨 목록에 보이고, 재생되는지
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), fold = require('./fold.js');
const tile = (page, n) => page.locator('#grid button', { has: page.locator('b', { hasText: n }) });
const text = (page, id, t) => page.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t], { timeout: 90000 }).catch(async e => { throw new Error(`#${id}: "${t}" 대신 "${await page.textContent('#' + id)}"\n` + e.message); });
const set = (page, label, v) => page.evaluate(([label, v]) => { const l = [...document.querySelectorAll('#makeSet > div:not([hidden]) label')].find(l => l.textContent.startsWith(label)), e = document.getElementById(l.htmlFor) || l.querySelector('input'); if (e.type === 'checkbox') return e.click(); e.value = v; e.dispatchEvent(new Event(e.type === 'range' ? 'input' : 'change', { bubbles: true })); }, [label, v]);
// GIF 안의 그림 수와 크기, 첫 그림의 시간(1/100초)
function gif(b) {
  assert.equal(b.subarray(0, 6).toString(), 'GIF89a'); let at = 13 + (b[10] & 128 ? 3 << (b[10] & 7) + 1 : 0), n = 0, delay = 0, loop = false; const skip = () => { while (b[at]) at += b[at] + 1; at++; };
  while (b[at] !== 0x3b) { if (b[at] === 0x21) { if (b[at + 1] === 0xf9) delay ||= b.readUInt16LE(at + 4); if (b[at + 1] === 0xff) loop = true; at += 2; skip(); } else { assert.equal(b[at], 0x2c); n++; at += 10 + (b[at + 9] & 128 ? 3 << (b[at + 9] & 7) + 1 : 0) + 1; skip(); } }
  return { w: b.readUInt16LE(6), h: b.readUInt16LE(8), n, delay, loop };
}
// 목록에 사진이 셋 있는 폴더에서 시작한다. dir: 그 폴더의 실제 자리, names: 찍은 순서대로
async function makes(page, dir, names, shot = async () => {}) {
  await page.waitForFunction(n => document.querySelectorAll('#grid button').length >= n, names.length); const all = async l => { for (const [i, n] of l.entries()) await tile(page, n).click({ modifiers: i ? ['Control'] : [] }); };
  await all(names.slice(0, 1)); assert.ok(!await page.isVisible('#pickMake'), '한 장으로는 만들지 않는다');
  await all([names[2], names[0], names[1]]); await page.click('#pickMake'); await page.waitForSelector('#makeBox[open]');
  assert.deepEqual(await page.locator('#makeList button').evaluateAll(l => l.map(b => b.title)), names, '찍은 순서로 놓인다');
  // GIF: 순서를 바꾸고, 되돌아오게 하고, 만든다
  await page.click('#makeKinds [data-k=gif]'); await set(page, '크기', '480'); await set(page, '한 장당 시간', '0.2'); await set(page, '끝까지'); await text(page, 'makeSay', '0.8초'); await page.waitForTimeout(800); await shot('gif');
  await page.locator('#makeList button').nth(0).click(); await page.click('#makeNext'); assert.equal(await page.locator('#makeList button').nth(1).getAttribute('title'), names[0]);
  await page.click('#makeGo'); await text(page, 'makeDoneText', '폴더에 만들었어요'); const g = names[1].replace(/\.\w+$/, '_포토잼.gif'), made = gif(fs.readFileSync(path.join(dir, g)));
  assert.deepEqual([Math.max(made.w, made.h), made.n, made.delay, made.loop], [480, 4, 20, true]); await tile(page, g).waitFor(); assert.ok(await tile(page, g).evaluate(b => b.classList.contains('cur')), '만든 파일이 골라진다');
  await shot('done'); await page.click('#makeSee'); await page.waitForFunction(() => document.getElementById('playImg').naturalWidth > 0); await page.click('#playNo');
  // 영상
  await all(names); await page.click('#pickMake'); await page.click('#makeKinds [data-k=video]'); await set(page, '화질', '720'); await set(page, '한 장당 시간', '1'); await text(page, 'makeSay', '3초, 1280×720'); await page.waitForTimeout(800); await shot('video');
  await page.click('#makeGo'); await text(page, 'makeDoneText', '.mp4'); await text(page, 'makeDoneText', '폴더에 만들었어요'); const v = names[0].replace(/\.\w+$/, '_포토잼.mp4'), b = fs.readFileSync(path.join(dir, v)); assert.equal(b.subarray(4, 8).toString(), 'ftyp');
  await tile(page, v).waitFor(); await page.waitForFunction(v => [...document.querySelectorAll('#grid button')].some(b => b.querySelector('b').textContent === v && b.querySelector('img')), v, { timeout: 30000 }); await shot('list');
  // 움직임 없이: 쓰지 않는 설정은 숨고, 전처럼 만들어진다
  await all(names); await page.click('#pickMake'); await set(page, '분위기', 'calm'); assert.ok(!await page.isVisible('#makeMix')); await set(page, '분위기', 'still'); assert.ok(await page.isVisible('#makeSet label:text-is("넘어가는 효과")')); await page.click('#makeGo'); await text(page, 'makeDoneText', '(2).mp4'); await page.click('#pickNone').catch(() => {});
  await all(names); await page.click('#pickMake'); await set(page, '분위기', 'memory'); assert.ok(!await page.isVisible('#makeSet label:text-is("넘어가는 효과")')); await page.click('#makeMix'); await page.click('#makeNo');
  // 멈추면 파일이 생기지 않는다. 끝나면 설정과 순서를 다시 만질 수 있다
  const before = fs.readdirSync(dir).length; await all(names); await page.click('#pickMake'); await set(page, '화질', '1080'); await page.click('#makeGo'); await page.waitForTimeout(300); await page.click('#makeNo'); await text(page, 'makeMsg', '멈췄어요'); assert.ok(await page.isEnabled('#makeGo')); await page.click('#makeNo'); assert.ok(!await page.isVisible('#makeBox')); await page.waitForTimeout(500); assert.equal(fs.readdirSync(dir).length, before);
  console.log('GIF와 영상 만들기 확인 완료'); return { gif: path.join(dir, g), video: path.join(dir, v) };
}
// 만든 영상이 재생되는지. H.264를 풀 수 있는 화면(PC 앱, 안드로이드)에서만
async function plays(page, name, w, h, sec) {
  await tile(page, name).dblclick(); await page.waitForFunction(() => { const v = document.getElementById('playVideo'); return v.readyState >= 2 && v.currentTime > .1; }, null, { timeout: 30000 });
  const r = await page.evaluate(() => { const v = document.getElementById('playVideo'); return [v.videoWidth, v.videoHeight, v.duration]; }); assert.deepEqual(r.slice(0, 2), [w, h]); assert.ok(Math.abs(r[2] - sec) < .1, String(r[2])); // 사진이 바뀌지 않는 동안에도 그림이 움직이고, 까만 그림이 아니다
  const [move, light] = await page.evaluate(async () => { const v = document.getElementById('playVideo'), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), l = []; c.width = 64; c.height = 36; v.pause(); for (const t of [.1, .6]) { await new Promise(ok => { v.onseeked = ok; v.currentTime = t; }); g.drawImage(v, 0, 0, 64, 36); l.push([...g.getImageData(0, 0, 64, 36).data]); } return [l[0].reduce((s, a, i) => s + Math.abs(a - l[1][i]), 0) / 9216, l[0].reduce((s, a) => s + a, 0) / 9216]; }); assert.ok(move > 2 && light > 90, `움직임 ${move}, 밝기 ${light}`);
  await page.keyboard.press('Escape'); assert.ok(!await page.isVisible('#playBox'));
}
// PC 앱: 가로 둘, 세로 하나. 한 장은 보정하고, 폴더에 쓰지 못할 때도 본다
async function pc(page, app, tmp, shot) {
  const dir = path.join(tmp, '만들 사진'), names = ['A1.jpg', 'A2.jpg', 'A3.jpg']; fs.mkdirSync(dir); const now = Date.now() / 1000;
  const jpg = await page.evaluate(async () => { const i = await createImageBitmap(await (await fetch('sample.jpg')).blob()), l = []; for (const [w, h] of [[1200, 900], [1200, 900], [900, 1200]]) { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#446688'; g.fillRect(0, 0, w, h); g.drawImage(i, 100, 100, w - 200, h - 200); l.push([...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())]); } return l; });
  names.forEach((n, i) => { fs.writeFileSync(path.join(dir, n), Buffer.from(jpg[i])); fs.utimesSync(path.join(dir, n), now - 500 + i, now - 500 + i); });
  await page.setViewportSize({ width: 1400, height: 900 }); if (!await page.isVisible('#addPc')) await page.click('#rail [data-r=folder]');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.click('#addPc'); await text(page, 'gridInfo', '3장');
  // 가운데 사진을 아주 밝게 보정해 두면 만든 GIF의 그 그림도 밝아야 한다
  await tile(page, 'A2.jpg').click(); await page.click('#infoOpen'); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'A2.jpg' && !document.body.matches('.wait,.gridOn'), null, { timeout: 60000 }); await fold.only(page, 'basic'); await page.fill('#expN', '3'); await page.press('#expN', 'Tab'); await page.waitForTimeout(1500); await page.click('#libBtn'); await page.waitForSelector('#grid .ed img');
  const r = await makes(page, dir, names, shot); await plays(page, 'A1_포토잼.mp4', 1280, 720, 3);
  const light = await page.evaluate(async b => { const d = new ImageDecoder({ type: 'image/gif', data: new Uint8Array(b) }), l = []; for (const i of [0, 1]) { const { image } = await d.decode({ frameIndex: i }), c = new OffscreenCanvas(48, 36), g = c.getContext('2d'); g.drawImage(image, 0, 0, 48, 36); l.push(g.getImageData(0, 0, 48, 36).data.reduce((a, v) => a + v, 0) / 6912); } return l; }, [...fs.readFileSync(r.gif)]); assert.ok(light[0] > light[1] + 40, '보정한 모습으로 만든다: ' + light);
  // 폴더에 쓰지 못하면 저장 폴더에 넣을 수 있다
  const out = path.join(tmp, '만든 것'); fs.mkdirSync(out); await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, out);
  await page.waitForTimeout(500); for (const [i, n] of names.entries()) await tile(page, n).click({ modifiers: i ? ['Control'] : [] }); await page.click('#pickMake'); await page.click('#makeKinds [data-k=gif]'); await app.evaluate(({ ipcMain }) => { global.realSave = ipcMain._invokeHandlers.get('local-save'); ipcMain.removeHandler('local-save'); ipcMain.handle('local-save', () => { throw new Error('EACCES'); }); });
  await page.click('#makeGo'); await page.waitForSelector('#makeElse:visible', { timeout: 60000 }); await shot('fail'); await page.click('#makeElse'); await text(page, 'makeDoneText', '내보내기 폴더');
  await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('local-save'); ipcMain.handle('local-save', global.realSave); }); // 뒤의 시험은 다시 저장할 수 있다
  console.log('PC에서 만들기 확인 완료');
}
// 휴대폰 화면: 지금 폴더의 사진 두 장으로. 화면 배치와 저장을 본다
async function phone(page, read, shot) {
  const more = page.locator('#grid button'); await page.waitForFunction(() => document.querySelectorAll('#grid img').length > 1); const c = await page.context().newCDPSession(page);
  // 진짜 기기에 붙었을 때는 locator.tap을 쓸 수 없어 터치를 직접 보낸다
  const touch = async (l, ms) => { const b = await l.boundingBox(); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); await page.waitForTimeout(ms); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  await touch(more.nth(0), 800); await touch(more.nth(1), 50); await text(page, 'pickInfo', '2장'); await shot('70-고르기');
  await page.click('#pickMake'); await page.waitForTimeout(1000); await shot('71-GIF'); await page.click('#makeKinds [data-k=video]'); await page.waitForTimeout(800); await shot('72-영상');
  assert.ok(await page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r('makeGo').bottom <= innerHeight && r('makeGo').right <= innerWidth && r('makeStage').height > 120; }), '만들기 단추가 화면 안에 있다');
  await page.evaluate(() => self.listeners ? self.listeners['App.backButton']() : document.getElementById('makeNo').click()); assert.ok(!await page.isVisible('#makeBox')); await page.click('#pickMake'); const name = await page.locator('#makeList button').first().getAttribute('title'), out = name.replace(/\.\w+$/, '_포토잼.mp4');
  await set(page, '화질', '720'); await page.click('#makeGo'); await text(page, 'makeDoneText', '폴더에 만들었어요'); await tile(page, out).waitFor(); assert.ok(await read(out) > 20000); await shot('73-만든 뒤'); await page.click('#makeHide'); console.log('휴대폰에서 만들기 확인 완료'); return out;
}
// 시놀로지: 지금 목록의 사진으로 만들어 같은 NAS 폴더에 넣는다
async function nas(page, s, dir) {
  await page.waitForFunction(() => document.getElementById('gridInfo').textContent === document.querySelectorAll('#grid button').length + '장'); // 폴더를 바꾼 뒤 칸이 다 놓일 때까지
  const l = page.locator('#grid button'), n = await l.count(); await l.nth(0).click(); await l.nth(1).click({ modifiers: ['Control'] }); await page.click('#pickMake'); await page.click('#makeKinds [data-k=gif]'); await set(page, '크기', '480'); await page.click('#makeGo'); await text(page, 'makeDoneText', '폴더에 만들었어요');
  const p = [...s.files.keys()].find(f => f.startsWith(dir) && f.endsWith('_포토잼.gif')); assert.ok(p, '원본이 있는 NAS 폴더에 생긴다'); gif(Buffer.from(s.files.get(p))); await tile(page, path.posix.basename(p)).waitFor(); s.files.delete(p); await page.click('#gridAgain'); await page.waitForFunction(n => document.querySelectorAll('#grid button').length === n, n); console.log('시놀로지에서 만들기 확인 완료');
}
module.exports = { pc, phone, nas };

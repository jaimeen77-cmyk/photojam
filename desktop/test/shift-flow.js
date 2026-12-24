// 고른 RAW로 픽셀시프트 합치기(shift.js): 묶음 확인, 합치기, 같은 폴더에 DNG로 저장, 목록에서 열어 보정하기. 계산이 맞는지는 shift.test.js가 본다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { arw } = require('./arw-make.js');
globalThis.self ??= globalThis; require('../../web/pixel-shift.js');
const tile = (page, n) => page.locator('#grid button', { has: page.locator('b', { hasText: n }) });
const text = (page, id, t, ms = 90000) => page.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t], { timeout: ms }).catch(async e => { throw new Error(`#${id}: "${t}" 대신 "${await page.textContent('#' + id)}"\n` + e.message); });
const pick = async (page, l) => { await page.waitForTimeout(500); for (const [i, n] of l.entries()) await tile(page, n).click({ modifiers: i ? ['Control'] : [] }); await page.click('#pickMake'); await page.click('#makeKinds [data-k=shift]'); };
const close = async page => { await page.click('#makeNo'); await page.waitForSelector('#makeBox', { state: 'hidden' }); };
// 무늬가 있는 장면을 센서처럼 옮겨 찍는다
const W = 1240, H = 860, crop = [12, 8, 1200, 840], scene = (y, x, c) => 700 + (c === 1 ? 5000 : 2600) * (1 + .5 * Math.sin(x / 9 + Math.sin(y / 31) * 3) + .4 * Math.cos(y / 11 + x / 57));
function shots(total, id, jpeg) { const s = total === 16 ? 2 : 1; return Array.from({ length: total }, (_, i) => { const [a, b] = PixelShift.nominal(i + 1, total), d = new Uint16Array(W * H); for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) d[o] = scene(y + a / s, x + b / s, (y & 1) + (x & 1)); return arw({ id, shot: i + 1, total, d, w: W, h: H, crop, jpeg }); }); }
async function pc(page, app, tmp, shot = async () => {}) {
  const dir = path.join(tmp, '시프트'), name = (k, i) => k + String(i + 1).padStart(2, '0') + '.ARW'; fs.mkdirSync(dir);
  const jpeg = Buffer.from(await page.evaluate(async () => { const i = await createImageBitmap(await (await fetch('sample.jpg')).blob()), c = new OffscreenCanvas(1200, 840); c.getContext('2d').drawImage(i, 0, 0, 1200, 840); return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .9 })).arrayBuffer())]; }));
  shots(4, [1, 0, 0, 0], jpeg).forEach((b, i) => fs.writeFileSync(path.join(dir, name('넷', i)), b)); shots(16, [2, 0, 0, 0], jpeg).forEach((b, i) => fs.writeFileSync(path.join(dir, name('열여섯', i)), b)); fs.writeFileSync(path.join(dir, '보통.ARW'), arw({ id: [0, 0, 0, 0], shot: 0, total: 0, d: new Uint16Array(W * H).fill(3000), w: W, h: H, crop, jpeg }));
  await page.setViewportSize({ width: 1400, height: 1000 }); if (!await page.isVisible('#addPc')) await page.click('#rail [data-r=folder]');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.click('#addPc'); await text(page, 'gridInfo', '21장'); await page.getByRole('button', { name: '작게 보기' }).click(); // 화면에 보이는 칸만 만들어지므로 모두 보이게 한다
  const four = [2, 0, 3, 1].map(i => name('넷', i)), all = Array.from({ length: 16 }, (_, i) => name('열여섯', i));
  // 묶음이 아니면 까닭을 알린다
  await pick(page, [...four.slice(0, 3), '보통.ARW']); await text(page, 'makeWhy', '픽셀시프트로 찍지 않은 RAW가 1장'); await close(page);
  await pick(page, all.slice(0, 14)); await text(page, 'makeWhy', '15, 16번째 사진이 없어요'); await close(page);
  await pick(page, [...four, all[0]]); await text(page, 'makeWhy', '2개 섞여'); await close(page);
  for (const [l, w, h, open] of [[four, 1200, 840, 1200], [all, 2400, 1680, 2400]]) {
    await pick(page, l); await text(page, 'makeSay', l.length + '장이 모두 있어요'); await shot('shift-' + l.length); await page.click('#makeGo'); await text(page, 'makeDoneText', w + '×' + h); const n = path.basename(l.length === 4 ? name('넷', 0) : all[0], '.ARW') + '_픽셀시프트.dng', b = fs.readFileSync(path.join(dir, n));
    const r = PixelShift.readDng(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), false); assert.deepEqual([r.w, r.h, r.camera], [w, h, 'Sony ILCE-1M2']); const s = w / 1200, lin = v => (v /= 65535) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; let bad = 0;
    const top = PixelShift.meta(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); assert.equal(top.jpeg.length, jpeg.length); assert.ok(top.lens.length);
    // 초록은 흰색 배율이 1이라 센서 값과 곧바로 견줄 수 있다
    const k = lin(r.px[1]) / (scene(8, 12, 1) - 512); for (let y = 0; y < h; y += 13) for (let x = 0; x < w; x += 11) if (Math.abs(lin(r.px[(y * w + x) * 3 + 1]) / k / (scene(8 + y / s, 12 + x / s, 1) - 512) - 1) > .01) bad++; assert.equal(bad, 0);
    await page.click('#makeHide'); await tile(page, n).dblclick(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, n, { timeout: 60000 }); assert.match(await page.textContent('#lensInfo'), /FE 55mm/); await shot('shift-open-' + l.length); await page.click('#libBtn'); }
  // 만드는 도중에 멈추면 파일이 생기지 않는다
  const n = fs.readdirSync(dir).length; await pick(page, all); await text(page, 'makeSay', '16장이'); await page.click('#makeGo'); await text(page, 'makeDo', '읽는'); await page.click('#makeNo'); await text(page, 'makeMsg', '멈췄어요'); await page.waitForTimeout(1500); assert.equal(fs.readdirSync(dir).length, n); await close(page);
  await page.getByRole('button', { name: '보통 크기' }).click(); console.log('픽셀시프트 합치기 확인 완료');
}
module.exports = { pc };

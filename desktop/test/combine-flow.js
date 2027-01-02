// 고른 사진으로 초점 합성, HDR, 파노라마 만들기(combine.js): 미리보기, 만들기, 같은 폴더에 저장, 이어지지 않을 때와 멈춤. 계산이 맞는지는 combine.test.js가 본다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const tile = (page, n) => page.locator('#grid button', { has: page.locator('b', { hasText: n }) });
const text = (page, id, t) => page.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t], { timeout: 90000 }).catch(async e => { throw new Error(`#${id}: "${t}" 대신 "${await page.textContent('#' + id)}"\n` + e.message); });
// 예시 사진 하나로 겹치는 세 장(이어1~3), 초점이 다른 두 장(초점1, 2), 밝기가 다른 세 장(밝기1~3), 이어지지 않는 한 장(딴1)을 만든다
const files = page => page.evaluate(async () => {
  const i = await createImageBitmap(await (await fetch('sample.jpg')).blob()), W = i.width, H = i.height, k = 1600 / W, out = {};
  const put = async (name, w, h, fn) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); fn(g); out[name] = [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: .95 })).arrayBuffer())]; };
  for (const n of [0, 1, 2]) await put('이어' + (n + 1) + '.jpg', 800, 1100, g => { g.filter = 'brightness(' + [1, .85, 1.1][n] + ')'; g.drawImage(i, -n * 380, -20 - n * 6, W * k, H * k); });
  for (const n of [0, 1]) await put('초점' + (n + 1) + '.jpg', 1600, 1200, g => { g.drawImage(i, 0, 0, 1600, 1200); g.beginPath(); g.rect(n ? 0 : 800, 0, 800, 1200); g.clip(); g.filter = 'blur(5px)'; g.drawImage(i, 0, 0, 1600, 1200); });
  // 밝기: 왼쪽은 그늘, 오른쪽은 밝은 곳. 손으로 들고 찍은 것처럼 조금씩 어긋난다
  for (const n of [0, 1, 2]) await put('밝기' + (n + 1) + '.jpg', 1600, 1200, g => { const e = [.45, 1, 2.2][n]; g.translate(n * 7, n * -5); g.filter = `brightness(${.3 * e})`; g.drawImage(i, -20, -20, 1640, 1240); g.beginPath(); g.rect(800, -20, 840, 1240); g.clip(); g.filter = `brightness(${1.9 * e})`; g.drawImage(i, -20, -20, 1640, 1240); });
  await put('딴1.jpg', 800, 1100, g => { for (let q = 0; q < 900; q++) { g.fillStyle = `hsl(${q * 47 % 360} 60% ${20 + q * 13 % 60}%)`; g.fillRect(q * 331 % 800, q * 577 % 1100, 20 + q % 60, 15 + q % 45); } });
  return out; });
const size = (page, f) => page.evaluate(async b => { const i = await createImageBitmap(new Blob([new Uint8Array(b)])); return [i.width, i.height]; }, [...fs.readFileSync(f)]);
const pick = async (page, l, kind) => { await page.waitForTimeout(500); for (const [i, n] of l.entries()) await tile(page, n).click({ modifiers: i ? ['Control'] : [] }); await page.click('#pickMake'); await page.click(`#makeKinds [data-k=${kind}]`); };
const seen = async page => { assert.ok(await page.evaluate(() => !document.getElementById('makeCard').hidden || document.getElementById('makeView').width !== 300), '계산하는 동안에도 까만 화면을 보이지 않는다'); await page.waitForFunction(() => { const c = document.getElementById('makeView'); return document.getElementById('makeCard').hidden && c.width !== 300 && c.width > 1; }, null, { timeout: 90000 }); };
async function pc(page, app, tmp, shot = async () => {}) {
  const dir = path.join(tmp, '합칠 사진'), l = await files(page); fs.mkdirSync(dir); for (const [n, b] of Object.entries(l)) fs.writeFileSync(path.join(dir, n), Buffer.from(b));
  await page.setViewportSize({ width: 1400, height: 900 }); if (!await page.isVisible('#addPc')) await page.click('#rail [data-r=folder]');
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.click('#addPc'); await text(page, 'gridInfo', '9장');
  // 파노라마: 이어지지 않는 사진은 빼고 알린다. 세 장이 덮는 너비는 800+2×380
  await pick(page, ['이어1.jpg', '이어2.jpg', '이어3.jpg', '딴1.jpg'], 'pano'); await seen(page); await text(page, 'makeSay', '뺐어요'); await shot('pano');
  await page.click('#makeGo'); await text(page, 'makeDoneText', '폴더에 만들었어요'); const made = fs.readdirSync(dir).filter(n => /_파노라마\.jpg$/.test(n)); assert.equal(made.length, 1); await tile(page, made[0]).waitFor();
  const [w, h] = await size(page, path.join(dir, made[0])); assert.ok(w > 1400 && w < 1600 && h > 1000 && h <= 1100, w + '×' + h);
  // 초점 합성: 두 장보다 또렷하다
  await pick(page, ['초점1.jpg', '초점2.jpg'], 'stack'); await seen(page); await shot('stack'); await page.click('#makeGo'); await text(page, 'makeDoneText', '초점합성.jpg'); const st = fs.readdirSync(dir).find(n => /_초점합성\.jpg$/.test(n));
  const edge = f => page.evaluate(async b => { const i = await createImageBitmap(new Blob([new Uint8Array(b)])), out = []; for (const x of [200, 1000]) { const c = new OffscreenCanvas(400, 800), g = c.getContext('2d'); g.drawImage(i, -x, -200); const d = g.getImageData(0, 0, 400, 800).data; let v = 0; for (let p = 4; p < d.length; p += 4) v += Math.abs(d[p + 1] - d[p - 3]); out.push(v / 320000); } return out; }, [...fs.readFileSync(path.join(dir, f))]);
  const [a, b, c] = [await edge('초점1.jpg'), await edge('초점2.jpg'), await edge(st)]; assert.ok(c[0] > a[0] * .9 && c[1] > b[1] * .9 && c[1] > a[1] * 1.2 && c[0] > b[0] * 1.2, JSON.stringify([a, b, c]));
  // HDR: 가운데 밝기의 사진보다 그늘이 밝고, 하얗게 날아간 곳이 적다. 세기를 바꾸면 미리보기가 바뀐다
  await pick(page, ['밝기1.jpg', '밝기2.jpg', '밝기3.jpg'], 'hdr'); await seen(page); await shot('hdr'); const view = () => page.evaluate(() => { const c = document.getElementById('makeView'), d = c.getContext('2d').getImageData(0, 0, c.width / 3 | 0, c.height).data; let v = 0; for (let p = 0; p < d.length; p += 4) v += d[p + 1]; return v / d.length * 4; }), full = await view();
  const bar = page.locator('#makeSet [data-k=hdr] input[type=range]'), set = v => bar.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, v); await set(0); await page.waitForFunction(v => { const c = document.getElementById('makeView'), d = c.getContext('2d').getImageData(0, 0, c.width / 3 | 0, c.height).data; let s = 0; for (let p = 0; p < d.length; p += 4) s += d[p + 1]; return s / d.length * 4 < v - 8; }, full, { timeout: 60000 }); await set(100);
  await page.click('#makeGo'); await text(page, 'makeDoneText', 'HDR.jpg'); const hd = fs.readdirSync(dir).find(n => /_HDR\.jpg$/.test(n)); { const [w, h] = await size(page, path.join(dir, hd)); assert.ok(w > 1560 && w < 1600 && h > 1170 && h < 1200, w + '×' + h); }
  const tones = f => page.evaluate(async b => { const i = await createImageBitmap(new Blob([new Uint8Array(b)])), out = []; for (const x of [100, 900]) { const c = new OffscreenCanvas(500, 900), g = c.getContext('2d'); g.drawImage(i, -x, -150); const d = g.getImageData(0, 0, 500, 900).data; let v = 0, top = 0; for (let p = 0; p < d.length; p += 4) { v += d[p + 1]; top += d[p] > 252 || d[p + 1] > 252 || d[p + 2] > 252; } out.push(x < 500 ? v / 450000 : top / 450000); } return out; }, [...fs.readFileSync(path.join(dir, f))]);
  { const [a, b] = [await tones('밝기2.jpg'), await tones(hd)]; assert.ok(b[0] > a[0] + 8 && b[1] < a[1] * .6, JSON.stringify([a, b])); }
  // 미리보기를 본 뒤 만들다 멈춰도 미리보기가 그대로 있고, 사진이 잘못됐다고 하지 않는다
  await pick(page, ['밝기1.jpg', '밝기2.jpg', '밝기3.jpg'], 'hdr'); await seen(page); await page.click('#makeGo'); await page.click('#makeNo'); await text(page, 'makeMsg', '멈췄어요'); for (let i = 0; i < 20; i++) { assert.ok(await page.evaluate(() => document.getElementById('makeCard').hidden), await page.textContent('#makeWhy')); await page.waitForTimeout(200); } await page.click('#makeNo'); await page.waitForSelector('#makeBox', { state: 'hidden' });
  // 이어지지 않으면 까닭을 알리고, 만드는 도중에 멈추면 파일이 생기지 않는다
  await pick(page, ['딴1.jpg', '초점1.jpg'], 'pano'); await text(page, 'makeWhy', '이어지는 곳을 찾지 못했어요'); assert.ok(await page.isVisible('#makeSample svg') && !await page.isVisible('#makeView'), '까만 화면 대신 까닭과 예시를 보인다'); await shot('pano-no'); const n = fs.readdirSync(dir).length; await page.click('#makeGo'); await text(page, 'makeMsg', '이어지는 곳을 찾지 못했어요'); await page.click('#makeNo'); await page.waitForSelector('#makeBox', { state: 'hidden' });
  await pick(page, ['이어1.jpg', '이어2.jpg'], 'pano'); await page.click('#makeGo'); await page.click('#makeNo'); await text(page, 'makeMsg', '멈췄어요'); await page.waitForTimeout(1500); assert.equal(fs.readdirSync(dir).length, n); await page.click('#makeNo'); await page.waitForSelector('#makeBox', { state: 'hidden' });
  console.log('초점 합성, HDR, 파노라마 만들기 확인 완료');
}
module.exports = { pc };

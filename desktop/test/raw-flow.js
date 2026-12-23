// RAW를 오갈 때 다시 현상하지 않는지 확인한다. 사진 작업자(raw-worker.js)가 몇 번 떴는지 센다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

// LibRaw가 읽을 수 있는 가장 작은 DNG: 압축하지 않은 16비트 RGGB
function dng(w, h, seed) {
  const s16 = 3, u32 = 4, tags = [], tail = []; let at = 0;
  const px = Buffer.alloc(w * h * 2); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 2) px.writeUInt16LE(Math.round(4000 + 30000 * ((x * (seed + 1) / w + y / h) % 1) * (y % 2 === x % 2 && y % 2 ? .6 : 1)), i);
  const add = (tag, type, vals) => tags.push([tag, type, vals]);
  const rat = v => Buffer.concat(v.map(n => { const b = Buffer.alloc(8); b.writeInt32LE(Math.round(n * 10000), 0); b.writeInt32LE(10000, 4); return b; })), str = s => Buffer.from(s + '\0');
  add(254, u32, [0]); add(256, u32, [w]); add(257, u32, [h]); add(258, s16, [16]); add(259, s16, [1]); add(262, s16, [32803]); add(271, 2, str('Photojam')); add(272, 2, str('Test ' + seed)); add(273, u32, ['px']); add(274, s16, [1]); add(277, s16, [1]); add(278, u32, [h]); add(279, u32, [px.length]);
  add(33421, s16, [2, 2]); add(33422, 1, Buffer.from([0, 1, 1, 2])); add(50706, 1, Buffer.from([1, 4, 0, 0])); add(50708, 2, str('Photojam Test')); add(50717, u32, [65535]); add(50721, 10, rat([1, 0, 0, 0, 1, 0, 0, 0, 1])); add(50728, 5, rat([1, 1, 1])); add(50778, s16, [21]);
  const base = 8 + 2 + tags.length * 12 + 4, ifd = Buffer.alloc(base - 8); ifd.writeUInt16LE(tags.length, 0); let extra = 0;
  const bytes = ([, t, v]) => Buffer.isBuffer(v) ? v : Buffer.concat(v.map(n => { const b = Buffer.alloc(t === s16 ? 2 : 4); t === s16 ? b.writeUInt16LE(n) : b.writeUInt32LE(n); return b; }));
  for (const t of tags) if (Buffer.isBuffer(t[2]) && t[2].length > 4) extra += t[2].length + t[2].length % 2;
  for (const [i, t] of tags.entries()) { if (t[2][0] === 'px') t[2] = [base + extra]; const b = bytes(t), o = 2 + i * 12, n = b.length / { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 }[t[1]]; ifd.writeUInt16LE(t[0], o); ifd.writeUInt16LE(t[1], o + 2); ifd.writeUInt32LE(n, o + 4);
    if (b.length <= 4) b.copy(ifd, o + 8); else { ifd.writeUInt32LE(base + at, o + 8); tail.push(b, Buffer.alloc(b.length % 2)); at += b.length + b.length % 2; } }
  return Buffer.concat([Buffer.from([0x49, 0x49, 42, 0, 8, 0, 0, 0]), ifd, ...tail, px]);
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
const exp = async (page, v) => { await page.fill('#expN', v); await page.press('#expN', 'Tab'); };
const colors = page => page.evaluate(() => { const c = document.createElement('canvas'), x = c.getContext('2d'), h = document.getElementById('hist'); c.width = h.width; c.height = h.height; x.drawImage(h, 0, 0); return c.toDataURL(); });

// 작업 폴더의 RAW 두 장을 오간다
async function pc(page, app, tmp) {
  await cache(page); const dir = path.join(tmp, 'RAW 폴더'), u = p => p.split(path.sep).join('/'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, '하나.dng'), dng(640, 426, 1)); fs.writeFileSync(path.join(dir, '둘.dng'), dng(640, 426, 2));
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir);
  await page.setViewportSize({ width: 1400, height: 900 }); if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('2장'));
  const n = counter(page), film = f => page.click(`#film button[title^="${u(dir)}/${f}"]`);
  await page.click(`#grid button[title^="${u(dir)}/하나.dng"]`); await shown(page, '하나.dng'); await exp(page, '1'); await page.waitForTimeout(400); const first = await colors(page);
  await film('둘.dng'); await shown(page, '둘.dng'); assert.equal(await page.inputValue('#expN'), '0'); assert.equal(n.n, 2, '처음 열 때는 한 번씩 현상한다');
  for (const f of ['하나.dng', '둘.dng']) fs.renameSync(path.join(dir, f), path.join(dir, f + '.bak')); // 파일도 다시 읽지 않는다
  for (const f of ['하나.dng', '둘.dng', '하나.dng']) { await film(f); await shown(page, f); }
  await page.waitForTimeout(400); assert.equal(n.n, 2, '오갈 때는 다시 현상하지 않는다'); assert.equal(await page.inputValue('#expN'), '1', '보정값은 사진마다 남는다'); assert.equal(await colors(page), first, '같은 모습으로 돌아온다');
  n.stop(); console.log('PC에서 RAW 오가기 확인 완료');
}
// 파일로 연 RAW를 오간다. 현상하는 중에 다른 사진으로 갔다 와도 한 번만 현상한다
async function phone(page) {
  await cache(page); const f = (n, w = 640) => ({ name: n + '.dng', mimeType: 'image/x-adobe-dng', buffer: dng(w, w * 2 / 3 & ~1, +n) }), n = counter(page), open = x => page.setInputFiles('#file', x);
  for (const i of ['1', '2', '1', '2']) { await open(f(i)); await shown(page, i + '.dng'); } assert.equal(n.n, 2);
  const slow = f('3', 3000); await open(slow); await page.waitForFunction(() => /현상/.test(document.getElementById('msg').textContent)); await open(f('1')); await shown(page, '1.dng'); await open(slow); await shown(page, '3.dng'); assert.equal(n.n, 3);
  n.stop(); console.log('휴대폰에서 RAW 오가기 확인 완료');
}
module.exports = { dng, pc, phone };

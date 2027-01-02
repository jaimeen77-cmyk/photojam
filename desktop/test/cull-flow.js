// 사진 고르기 확인. 코드로 그린 얼굴로 연사(눈 감음, 잘 나옴, 흔들림, 조금 흐림), 밝기를 바꿔 찍은 묶음, 낱장을 만들어 묶기, 추천, 고름과 버림, 나누기, 되돌리기, 거르기, 접기를 본다.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { draw } = require('./person-flow.js'), { jpeg } = require('./exif-make.js'), { dng } = require('./raw-flow.js');
const CAM = { make: 'SONY', cam: 'ILCE-1M2', sec: [1, 250], f: [28, 10], iso: 400, mm: [100, 1] };
const SHOTS = [['P1', '10:00:00', { shut: 1 }], ['P2', '10:00:00', { dx: 6 }], ['P3', '10:00:01', { dx: 14, shake: 36 }], ['P4', '10:00:01', { dx: 20, soft: 1 }], ['Q1', '10:05:00', { scene: 2 }], ['Q2', '10:05:02', { scene: 3 }], ['H1', '11:00:00', { scene: 4, light: .5 }, -20], ['H2', '11:00:00', { scene: 4 }, 0], ['H3', '11:00:01', { scene: 4, light: 1.5 }, 20]];

// 시험 사진들: 이름 → 파일
async function pics(page) {
  const l = await page.evaluate(([src, shots]) => { const face = (0, eval)('(' + src + ')')(), W = 1500, H = 1000, cv = f => { const c = document.createElement('canvas'); c.width = W; c.height = H; f(c.getContext('2d')); return c; };
    const wall = n => cv(x => { let s = n * 7919; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = `hsl(${n * 90},25%,${35 + n * 8}%)`; x.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { x.fillStyle = `hsl(${r() * 360},30%,${15 + r() * 70}%)`; const w = 20 + r() * 190, h = 20 + r() * 150; x.fillRect(r() * W - 50, r() * H - 50, w, h); } });
    const walls = {}, one = o => { const n = o.scene || 1, b = walls[n] ??= wall(n), base = cv(x => { x.drawImage(b, o.dx || 0, 0); if (o.scene) return; const f = document.createElement('canvas'); f.width = 900; f.height = 700; const z = f.getContext('2d'); z.drawImage(face, 0, 0);
        if (o.shut) for (const s of [-1, 1]) { const e = 450 + s * 58; z.fillStyle = '#e3ae90'; z.beginPath(); z.ellipse(e, 300, 36, 24, 0, 0, 7); z.fill(); z.strokeStyle = '#2a1710'; z.lineWidth = 5; z.beginPath(); z.ellipse(e, 304, 27, 7, 0, Math.PI * .05, Math.PI * .95); z.stroke(); }
        x.save(); x.beginPath(); x.ellipse(750 + (o.dx || 0), 500, 270, 420, 0, 0, 7); x.clip(); x.drawImage(f, 750 - 675 + (o.dx || 0), 20, 1350, 1050); x.restore(); });
      return cv(x => { if (o.soft || o.light) x.filter = (o.soft ? `blur(${o.soft}px) ` : '') + (o.light ? `brightness(${o.light})` : ''); if (!o.shake) return x.drawImage(base, 0, 0); for (let i = 0; i < o.shake; i++) { x.globalAlpha = 1 / (i + 1); x.drawImage(base, i - o.shake / 2, 0); } }); };
    return shots.map(([n, , o]) => [n, one(o).toDataURL('image/jpeg', .93).split(',')[1]]); }, [draw.toString(), SHOTS]);
  const out = {}; l.forEach(([n, b], i) => { const [, t, , ev] = SHOTS[i]; out[n + '.jpg'] = jpeg({ ...CAM, day: '2026:05:01 ' + t, ev: ev === undefined ? undefined : [ev, 10] }, { photo: Buffer.from(b, 'base64') }); }); out['P2.dng'] = dng(1200, 800, 1); return out;
}
const state = page => page.evaluate(() => { const o = {}; for (const b of document.querySelectorAll('#grid button')) { const u = [...b.querySelectorAll('.cu u')].map(u => u.textContent); o[b.title.split(' (')[0].split('/').pop()] = u.join(','); } return o; });
// 칸은 다음 화면을 그릴 때 바뀌므로 될 때까지 기다린다
const until = async (page, want, why) => { let s; for (let i = 0; i < 80; i++) { s = await state(page); try { assert.deepEqual(s, want); return; } catch { await page.waitForTimeout(100); } } assert.deepEqual(s, want, why); };
const info = (page, t) => page.waitForFunction(t => document.getElementById('cullInfo').textContent.includes(t), t, { timeout: 120000 }).catch(async e => { throw new Error(`"${t}" 대신 "${await page.textContent('#cullInfo')}"\n` + e.message); });
const chip = (page, k) => page.click(`#cullKinds [data-k="${k}"]`), many = (page, k) => page.textContent(`#cullKinds [data-k="${k}"] small`);

// 시험 사진의 폴더만 켠 목록에서 시작한다. 마지막에 사진 고르기를 끄고, 표시는 P2(고름)와 P1(버림)에 남긴다
async function core(page, small, shot) {
  await page.selectOption('#gridSort', 'name'); const tile = n => page.locator(`#grid button[title*="/${n}"]`), all = { 'P1.jpg': '연사 4장,눈 감음', 'P2.dng': '추천', 'P2.jpg': '추천', 'P3.jpg': '흔들림', 'P4.jpg': '', 'Q1.jpg': '', 'Q2.jpg': '', 'H1.jpg': '노출 3장', 'H2.jpg': '', 'H3.jpg': '' };
  await page.click('#cullBtn'); await info(page, '사진 9장을 살펴봤어요. 연사가 1묶음 있어요.'); if (small && await page.isVisible('#infoClose')) await page.click('#infoClose'); await until(page, all, 'RAW와 JPG는 한 장으로 세고, 밝기를 바꿔 찍은 묶음은 추천하지 않는다'); await shot('사진 고르기'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '화면을 넘지 않는다');
  assert.deepEqual([await many(page, ''), await many(page, 'best'), await many(page, 'blur'), await many(page, 'shut'), await many(page, 'none')], ['9', '1', '1', '1', '9']);
  // 접고 펴기, 거르기
  await tile('P1.jpg').locator('.run').click(); await until(page, { 'P2.dng': '연사 4장,추천', 'P2.jpg': '추천', 'Q1.jpg': '', 'Q2.jpg': '', 'H1.jpg': '노출 3장', 'H2.jpg': '', 'H3.jpg': '' }); await page.click('#cullFold'); await until(page, { 'P2.dng': '연사 4장,추천', 'P2.jpg': '추천', 'Q1.jpg': '', 'Q2.jpg': '', 'H1.jpg': '노출 3장' }); await shot('사진 고르기 접음'); await page.click('#cullFold'); await until(page, all);
  await chip(page, 'shut'); await until(page, { 'P1.jpg': '연사 4장,눈 감음' }); await chip(page, 'shut'); await until(page, all);
  // 추천대로 나누고 되돌리기. 이미 표시한 사진은 그대로 둔다
  await page.click('#cullSplit'); await info(page, '1장을 고름, 3장을 버림'); const split = { ...all, 'P1.jpg': '연사 4장,버림,눈 감음', 'P2.dng': '고름', 'P2.jpg': '고름', 'P3.jpg': '버림,흔들림', 'P4.jpg': '버림' }; await until(page, split); await shot('사진 고르기 나눔'); assert.equal(await many(page, 'none'), '5');
  await page.click('#cullBack'); await until(page, all); assert.ok(!await page.isVisible('#cullBack'));
  // 하나씩 표시하기. 글쇠로 표시하면 다음 사진으로 가고, 단추로 표시하면 그대로 있는다. 함께 찍은 RAW와 JPG는 같이 표시된다
  const name = n => page.waitForFunction(n => document.getElementById('infoName').textContent === n, n), sign = async (k, v) => small ? page.click(`#infoFlag [data-flag="${v}"]`) : page.keyboard.press(k);
  const go = async n => { if (!small) return name(n); await page.click('#infoClose'); await tile(n).click({ position: { x: 40, y: 50 } }); await name(n); }, held = v => page.getAttribute(`#infoFlag [data-flag="${v}"]`, 'aria-pressed');
  await tile('P1.jpg').click({ position: { x: 40, y: 50 } }); await name('P1.jpg'); await sign('x', -1); if (small) { assert.equal(await held(-1), 'true', '단추로 표시하면 그 사진에 머문다'); await name('P1.jpg'); } else assert.ok(await page.evaluate(() => !document.getElementById('grid').contains(document.activeElement)), '눌렀던 칸에 초점 테두리가 남지 않는다');
  await go('P2.dng'); await sign('p', 1); await go('P3.jpg'); await sign('x', -1); await go('P4.jpg'); const mine = { ...all, 'P1.jpg': '연사 4장,버림,눈 감음', 'P2.dng': '고름', 'P2.jpg': '고름', 'P3.jpg': '버림,흔들림' }; await until(page, mine); if (small) await shot('사진 고르기 단추');
  // 마지막 표시부터 하나씩 되돌리고, 되돌린 사진으로 간다
  await sign('p', 1); await until(page, { ...mine, 'P4.jpg': '고름' }); if (small) { await page.click('#infoClose'); await page.click('#cullBack'); await until(page, mine); await page.click('#cullBack'); } else { await page.keyboard.press('Control+z'); await until(page, mine); await name('P4.jpg'); await page.keyboard.press('Control+z'); await name('P3.jpg'); }
  await until(page, { ...mine, 'P3.jpg': '흔들림' }); await tile('P3.jpg').click({ position: { x: 40, y: 50 } }); await name('P3.jpg'); await sign('x', -1); await until(page, mine); if (small) await page.click('#infoClose');
  // 접은 묶음은 고른 사진을 모두 보여 준다
  await tile('P4.jpg').click({ position: { x: 40, y: 50 } }); await name('P4.jpg'); await sign('p', 1); if (small || await page.evaluate(() => innerWidth < 1100)) await page.click('#infoClose'); /* 좁은 창에서는 정보 칸이 목록 위에 겹쳐 되돌리기를 가린다 */ await page.click('#cullFold'); await until(page, { 'P2.dng': '연사 4장,고름', 'P2.jpg': '고름', 'P4.jpg': '고름', 'Q1.jpg': '', 'Q2.jpg': '', 'H1.jpg': '노출 3장' }); await page.click('#cullFold'); await page.click('#cullBack'); await until(page, mine);
  await tile('P3.jpg').click({ position: { x: 40, y: 50 } }); await name('P3.jpg'); await sign('u', 0); await until(page, { ...mine, 'P3.jpg': '흔들림' }); await name('P3.jpg');
  if (!small) { await page.keyboard.press('s'); await until(page, { 'P2.dng': '연사 4장,고름', 'P2.jpg': '고름', 'Q1.jpg': '', 'Q2.jpg': '', 'H1.jpg': '노출 3장', 'H2.jpg': '', 'H3.jpg': '' }); await name('P2.dng'); await page.keyboard.press('s'); await until(page, { ...mine, 'P3.jpg': '흔들림' }); }
  // 거른 채로 표시하면 목록에서 빠지고 다음 사진이 골라진다
  if (small) await page.click('#infoClose'); await chip(page, 'none'); await until(page, Object.fromEntries(Object.entries(all).filter(([n]) => !/^P[12]/.test(n)).map(([n, v]) => [n, n === 'P3.jpg' ? '연사 4장,흔들림' : v]))); await tile('P3.jpg').click({ position: { x: 40, y: 50 } }); await name('P3.jpg'); await sign('x', -1); await name('P4.jpg'); if (small) await page.click('#infoClose'); await chip(page, ''); await tile('P3.jpg').click({ position: { x: 40, y: 50 } }); await name('P3.jpg'); await sign('u', 0);
  // 끄면 고름과 버림만 남고, 앱을 다시 켜도 그대로다. 잰 것은 다시 재지 않는다
  if (small) await page.click('#infoClose'); await page.click('#cullBtn'); const kept = Object.fromEntries(Object.keys(all).map(n => [n, n === 'P1.jpg' ? '버림' : /^P2/.test(n) ? '고름' : ''])); await until(page, kept);
  await page.reload(); await page.waitForFunction(() => document.querySelectorAll('#grid button').length === 10, null, { timeout: 60000 }); await until(page, kept); const t = Date.now(); await page.click('#cullBtn'); await info(page, '사진 9장을 살펴봤어요'); assert.ok(Date.now() - t < 4000, '이미 잰 사진은 다시 재지 않는다'); await until(page, { ...mine, 'P3.jpg': '흔들림' });
}

// 고른 폴더를 작업 폴더로 더하고 확인한 뒤, 버림으로 표시한 사진을 휴지통으로 보낸다
async function pc(page, app, tmp, shot) {
  const dir = path.join(tmp, '연사'); fs.mkdirSync(dir); for (const [n, b] of Object.entries(await pics(page))) fs.writeFileSync(path.join(dir, n), b);
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); if (!await page.isVisible('#grid')) await page.click('#libBtn'); if (!await page.isVisible('#addPc')) await page.click('#rail [data-r=folder]'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.startsWith('10장'), null, { timeout: 30000 });
  await core(page, false, shot);
  // 보정 화면에서도 표시할 수 있고, 자르기에서 X는 가로와 세로를 바꾼다
  await page.dblclick('#grid button[title*="/Q1.jpg"]', { position: { x: 40, y: 50 } }); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'Q1.jpg' && !document.body.classList.contains('wait')); await page.keyboard.press('x'); await page.waitForFunction(() => document.getElementById('keyTip').textContent === '버림'); await page.keyboard.press('u'); await page.waitForFunction(() => document.getElementById('keyTip').textContent === '표시 지움');
  await page.keyboard.press('r'); await page.waitForTimeout(300); await page.keyboard.press('x'); await page.keyboard.press('Enter'); await page.keyboard.press('Control+z'); await page.keyboard.press('g'); await page.waitForSelector('#grid', { state: 'visible' }); assert.equal(await many(page, 'no'), '1');
  // 버린 사진 지우기는 먼저 묻는다
  const gone = path.join(dir, 'P1.jpg'); await page.click('#cullTrash'); await page.waitForSelector('dialog[open]'); await shot('사진 고르기 지우기'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('dialog[open]')); assert.ok(fs.existsSync(gone), '묻기만 하고 지우지 않는다');
  // 이름을 바꿔 원본 옆에 내보낸 사진은 연사로 묶지 않고, 표시하면 고름에 들어간다. 잰 것과 기억을 지워도 파일에 적힌 이름으로 안다
  await page.click('#grid button[title*="/P2.jpg"]', { position: { x: 40, y: 50 } }); await page.waitForFunction(() => document.getElementById('infoName').textContent === 'P2.jpg'); await page.click('#infoSave'); await page.waitForSelector('#saveBox[open]'); await page.selectOption('#target', 'src'); await page.fill('#saveName', '가족'); await page.click('#saveGo'); await page.waitForFunction(() => /내보냈어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 60000 }); await page.click('#saveCancel');
  const alone = async () => { await page.waitForSelector('#grid button[title*="/가족.jpg"]'); await info(page, '사진 10장을 살펴봤어요. 연사가 1묶음 있어요.'); const s = await state(page); assert.equal(s['가족.jpg'], ''); assert.equal(s['P1.jpg'], '연사 4장,버림,눈 감음'); }; await alone(); await shot('사진 고르기 내보낸 뒤');
  await page.evaluate(() => new Promise(ok => { const q = indexedDB.open('photojam-cull', 1); q.onsuccess = () => { const t = q.result.transaction('seen', 'readwrite'); t.objectStore('seen').clear(); t.oncomplete = () => { q.result.close(); ok(); }; }; })); await page.reload(); await page.waitForSelector('#grid button[title*="/가족.jpg"]'); await page.click('#cullBtn'); await alone();
  await page.click('#grid button[title*="/가족.jpg"]', { position: { x: 40, y: 50 } }); await page.waitForFunction(() => document.getElementById('infoName').textContent === '가족.jpg'); await page.keyboard.press('p'); await page.waitForFunction(() => document.querySelector('#cullKinds [data-k=yes] small').textContent === '2');
  await page.click('#cullBtn'); await page.click('button[aria-label="연사 폴더를 목록에서 빼기"]'); await page.click('#libDrop');
}
// 휴대폰. real: 시험용 휴대폰 안의 자리. 고르는 폴더는 DCIM이다
async function phone(page, real, shot) {
  fs.mkdirSync(real('primary/DCIM/연사')); for (const [n, b] of Object.entries(await pics(page))) fs.writeFileSync(real('primary/DCIM/연사/' + n), b);
  if (!await page.isVisible('#grid')) await page.click('#libBtn'); await page.waitForTimeout(400); // 작업 폴더가 없으면 목록 대신 폴더창이 열린다
  if (await page.isVisible('#grid')) await page.click('#gridAgain'); else { if (!await page.isVisible('#addPc')) await page.click('#treeBtn'); await page.click('#addPc'); await page.waitForSelector('#grid', { state: 'visible' }); }
  await page.click('#rail [data-r=folder]'); await page.locator('#tree .nm', { has: page.locator('span', { hasText: /^연사$/ }) }).click(); await page.waitForFunction(() => document.getElementById('gridTitle').textContent === '연사' && document.getElementById('gridInfo').textContent.startsWith('10장'));
  await core(page, true, shot); if (await page.isVisible('#infoClose')) await page.click('#infoClose'); await page.click('#cullBtn');
}
module.exports = { pics, core, pc, phone };

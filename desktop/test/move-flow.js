// 사진 목록에서 고른 사진을 옮기고 휴지통으로 보내기, 탐색기에서 끌어다 놓기. PC 폴더와 가짜 시놀로지(s)에서 해 본다
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
async function moves(page, app, tmp, s) {
  const shot = n => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, n + '.png') }), u = p => p.split(path.sep).join('/'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg'));
  const said = t => page.waitForFunction(t => !document.getElementById('gridDo').hidden && document.getElementById('gridDoText').textContent.includes(t), t, { timeout: 30000 }).catch(async e => { throw new Error(`"${t}" 대신 "${await page.textContent('#gridDoText')}"\n` + e.message); });
  const tile = p => page.locator(`#grid button[title^="${p}"]`), row = p => page.locator(`#tree .nm[title="${p}"]`), n = async v => { await page.waitForFunction(v => document.querySelectorAll('#grid button').length === v, v, { timeout: 30000 }); }, ctrl = { modifiers: ['Control'] };
  const ask = t => page.waitForFunction(t => document.getElementById('nasAsk').open && document.getElementById('askTitle').textContent.includes(t), t, { timeout: 30000 }), pick = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: !d, filePaths: [d] }); }, d);
  const cdp = await page.context().newCDPSession(page), drag = async (files, x, y, look) => { const data = { items: [], files, dragOperationsMask: 19 }; for (const type of ['dragEnter', 'dragOver', 'dragOver']) await cdp.send('Input.dispatchDragEvent', { type, x, y, data }); if (look) await look(); await cdp.send('Input.dispatchDragEvent', { type: 'drop', x, y, data }); };
  if (process.platform !== 'win32') await app.evaluate(({ shell }) => { shell.trashItem = p => process.getBuiltinModule('node:fs').promises.unlink(p); }); // 휴지통이 없는 시험 환경
  if (!await page.isVisible('#grid')) await page.click('#libBtn');

  /* PC 폴더 */
  const root = path.join(tmp, '정리'), a = path.join(root, '가'), b = path.join(root, '나'), out = path.join(tmp, '밖'); for (const d of [a, b, out]) fs.mkdirSync(d, { recursive: true });
  for (const f of ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg']) fs.writeFileSync(path.join(a, f), photo); fs.writeFileSync(path.join(b, '2.jpg'), '원래 있던 파일'); const A = u(a), B = u(b), has = (...p) => fs.existsSync(path.join(...p));
  await page.selectOption('#gridSort', 'name'); await pick(root); await page.click('#addPc'); await n(7); await row(A).click(); await n(6);
  // 보정하고 별을 매긴 사진을 옮기면 따라간다
  await tile(A + '/1.jpg').dblclick(); await page.waitForFunction(() => document.getElementById('fileName').textContent === '1.jpg' && !document.body.matches('.wait,.gridOn')); await page.evaluate(() => { const e = document.getElementById('expN'); e.value = '1'; e.dispatchEvent(new Event('change')); }); await page.waitForTimeout(1500); await page.click('#libBtn'); await page.waitForSelector('#grid .ed');
  await tile(A + '/1.jpg').click(); await page.keyboard.press('4'); await tile(A + '/2.jpg').click(ctrl); await tile(A + '/3.jpg').click(ctrl); assert.ok(await page.isVisible('#gridPick [data-do=move]')); await page.waitForTimeout(200); await shot('60-여러 장 고름');
  await pick(''); await page.click('#gridPick [data-do=move]'); await page.waitForTimeout(200); assert.ok(has(a, '1.jpg'), '폴더를 고르지 않으면 그대로');
  await pick(b); await page.click('#gridPick [data-do=move]'); await said('3장 중 2장을'); await said('2.jpg: 같은 이름이 이미 있어요'); await n(4); await shot('61-옮김');
  assert.ok(has(b, '1.jpg') && has(b, '3.jpg') && has(a, '2.jpg') && !has(a, '1.jpg')); assert.equal(fs.readFileSync(path.join(b, '2.jpg'), 'utf8'), '원래 있던 파일');
  await row(B).click(); await n(3); await tile(B + '/1.jpg').click(); await page.waitForSelector('#grid .ed'); assert.equal(await page.locator('#infoStars .on').count(), 4);
  await tile(B + '/1.jpg').dblclick(); await page.waitForFunction(() => !document.body.matches('.wait,.gridOn')); assert.equal(await page.inputValue('#expN'), '1', '보정값이 따라간다'); await page.click('#libBtn');
  // 한 장, 작업 폴더 밖으로
  await tile(B + '/3.jpg').click(); await pick(out); await page.click('#infoDo [data-do=move]'); await said('1장을'); await n(2); assert.ok(has(out, '3.jpg'));
  // 삭제: 취소하면 그대로, 여러 장과 한 장. 지운 뒤에는 다음 사진이 골라진다
  await row(A).click(); await n(4); await tile(A + '/2.jpg').click(); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Delete'); await ask('사진 2장을 휴지통으로'); await shot('62-삭제 확인'); const at = () => page.evaluate(() => document.activeElement.id); assert.equal(await at(), 'askGo'); await page.keyboard.press('ArrowRight'); assert.equal(await at(), 'askGo'); await page.keyboard.press('ArrowLeft'); assert.equal(await at(), 'askNo'); await page.keyboard.press('Enter'); await page.waitForTimeout(200); assert.ok(has(a, '2.jpg') && has(a, '4.jpg'));
  await page.keyboard.press('Delete'); await ask('2장'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await said('2장을 휴지통으로 보냈어요'); await n(2); assert.ok(!has(a, '2.jpg') && !has(a, '4.jpg')); assert.equal(await page.textContent('#infoName'), '5.jpg');
  await page.click('#infoDo [data-do=trash]'); await ask('사진 1장을'); await page.click('#askGo'); await said('1장을 휴지통으로'); await n(1); assert.ok(!has(a, '5.jpg'));
  // 모두 선택 단추를 누른 바로 뒤에도 Delete가 된다
  fs.writeFileSync(path.join(a, '7.jpg'), photo); await page.click('#gridAgain'); await n(2); await tile(A + '/6.jpg').click(); await tile(A + '/7.jpg').click(ctrl); await page.click('#pickAll'); await page.keyboard.press('Delete'); await ask('사진 2장을 휴지통으로'); await page.click('#askNo'); await tile(A + '/7.jpg').click(); await page.keyboard.press('Delete'); await ask('사진 1장을'); await page.keyboard.press('Enter'); await said('1장을 휴지통으로'); await n(1); assert.ok(!has(a, '7.jpg') && has(a, '6.jpg'));
  // 끌어다 놓기: 고른 폴더로, 폴더 이름 위에 놓으면 그 폴더로. 사진이 아닌 파일과 폴더는 그대로 둔다
  for (const f of ['n1.jpg', 'n2.jpg', 'n3.jpg', '6.jpg', '메모.txt']) fs.writeFileSync(path.join(out, f), photo); const g = await page.locator('#grid').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
  await drag(['n1.jpg', 'n2.jpg', '6.jpg', '메모.txt'].map(f => path.join(out, f)), x, y, async () => { await page.waitForSelector('#gridDrop:not([hidden])'); assert.match(await page.textContent('#gridDrop'), /PC의 ‘가’ 폴더에 복사해요/); await shot('63-끌어오기'); });
  await said('3장 중 2장을 ‘가’'); await said('6.jpg: 같은 이름'); await said('1개는 복사하지 않았어요'); await n(3); assert.ok(has(a, 'n1.jpg') && has(a, 'n2.jpg') && has(out, 'n1.jpg') && has(out, 'n2.jpg') && has(out, '6.jpg') && has(out, '메모.txt')); assert.ok(await page.isHidden('#gridDrop')); assert.ok(await page.isVisible('#grid'));
  const r = await row(B).boundingBox(); await drag([path.join(out, 'n3.jpg'), a], r.x + 20, r.y + 10); await said('1장을 ‘나’'); await said('폴더는 통째로'); assert.ok(has(b, 'n3.jpg') && has(out, 'n3.jpg') && has(a, 'n1.jpg'));

  // 고른 사진을 왼쪽 폴더로 끌면 옮긴다. 고르지 않은 사진을 끌면 그 사진만, 엉뚱한 곳에 놓거나 Esc를 누르면 그대로
  const mid = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; }, haul = async (from, to, look) => { await page.mouse.move(...await mid(from)); await page.mouse.down(); const q = to.boundingBox ? await mid(to) : to; await page.mouse.move(q[0] + 30, q[1] + 3, { steps: 6 }); await page.mouse.move(...q); if (look) await look(); await page.mouse.up(); };
  const tip = t => page.waitForFunction(t => !document.getElementById('dragTip').hidden && document.getElementById('dragTip').textContent.includes(t), t);
  await tile(A + '/n1.jpg').click(); await tile(A + '/n2.jpg').click(ctrl); await haul(tile(A + '/n2.jpg'), row(B), async () => { await tip('2장을 ‘나’ 폴더로 이동'); await page.waitForSelector('#tree .into'); await shot('63-끌어서 이동'); });
  await said('2장을 ‘나’ 폴더로 옮겼어요'); await n(1); assert.ok(has(b, 'n1.jpg') && has(b, 'n2.jpg') && !has(a, 'n1.jpg')); assert.ok(await page.isHidden('#dragTip')); await page.click('#gridDoBack'); await said('2장을 원래 폴더로'); await n(3); assert.ok(has(a, 'n1.jpg') && has(a, 'n2.jpg') && !has(b, 'n1.jpg'));
  await tile(A + '/n1.jpg').click(); await haul(tile(A + '/6.jpg'), [x, y], () => tip('1장')); await haul(tile(A + '/6.jpg'), row(A), () => tip('이미 이 폴더에')); await haul(tile(A + '/6.jpg'), row(B), async () => { await tip('‘나’'); await page.keyboard.press('Escape'); assert.ok(await page.isHidden('#dragTip')); }); await page.waitForTimeout(300); assert.ok(has(a, '6.jpg') && has(a, 'n1.jpg')); await n(3);
  await tile(A + '/n1.jpg').click(); await haul(tile(A + '/6.jpg'), row(B), () => tip('1장을')); await said('1장을 ‘나’'); await n(2); assert.ok(has(b, '6.jpg') && has(a, 'n1.jpg'));

  /* 시놀로지 */
  const N = '/photo/정리', T = N + '/옮긴 곳', nf = f => s.files.has(f); s.dirs.add(N); s.dirs.add(T); for (const f of ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg']) s.files.set(N + '/' + f, photo);
  await page.locator('#tree .nm[title="/photo"]').click(); await page.click('#gridAgain'); await row(N).click(); await n(5);
  await tile(N + '/1.jpg').click(); await tile(N + '/2.jpg').click({ modifiers: ['Shift'] }); await page.click('#gridPick [data-do=move]'); await page.waitForSelector('#nasGrid .f[title="옮긴 곳"]'); await page.waitForTimeout(200); await shot('64-시놀로지 옮길 폴더'); await page.click('#nasGrid .f[title="옮긴 곳"]'); await page.waitForFunction(() => /옮긴 곳$/.test(document.getElementById('nasPath').textContent)); await page.click('#nasPick');
  await said('2장을 ' + T); assert.ok(nf(T + '/1.jpg') && nf(T + '/2.jpg') && !nf(N + '/1.jpg')); await n(5); await tile(T + '/1.jpg').waitFor();
  // 왼쪽 폴더로 끌기. 접힌 폴더는 위에 잠시 머물면 펼쳐진다
  await haul(tile(N + '/5.jpg'), row(N), async () => { if (!await row(T).isVisible()) await row(T).waitFor(); await page.mouse.move(...await mid(row(T)), { steps: 4 }); await tip('1장을 ‘옮긴 곳’'); }); await said('1장을 ‘옮긴 곳’'); assert.ok(nf(T + '/5.jpg') && !nf(N + '/5.jpg')); await page.click('#gridDoBack'); await said('원래 폴더로'); assert.ok(nf(N + '/5.jpg') && !nf(T + '/5.jpg')); await n(5);
  // 시놀로지와 PC 사이: 온전히 들어간 뒤에 원본을 치운다. 같은 이름이 있거나 덜 올라가면 원본은 그대로
  await haul(tile(N + '/5.jpg'), row(B), () => tip('1장을 ‘나’ 폴더로 이동')); await said('1장을 ‘나’ 폴더로 옮겼어요'); assert.deepEqual(fs.readFileSync(path.join(b, '5.jpg')), photo); assert.ok(!nf(N + '/5.jpg') && s.bin.has('/photo/#recycle/정리/5.jpg')); await page.click('#gridDoBack'); await said('원래 폴더로'); assert.ok(!has(b, '5.jpg')); assert.deepEqual(s.files.get(N + '/5.jpg'), photo); await n(5);
  await haul(tile(N + '/4.jpg'), row(B), () => tip('‘나’')); await said('1장을 ‘나’'); await row(B).click(); await tile(B + '/4.jpg').waitFor(); s.cut = true; await haul(tile(B + '/4.jpg'), row(N), () => tip('1장을 ‘정리’ 폴더로 이동')); await said('온전히 들어가지 않았어요'); s.cut = false; s.files.delete(N + '/4.jpg'); assert.ok(has(b, '4.jpg'));
  await haul(tile(B + '/4.jpg'), row(N), () => tip('‘정리’')); await said('1장을 ‘정리’'); assert.deepEqual(s.files.get(N + '/4.jpg'), photo); assert.ok(!has(b, '4.jpg')); s.files.set(N + '/n3.jpg', Buffer.from('원래 있던 파일')); await haul(tile(B + '/n3.jpg'), row(N), () => tip('‘정리’')); await said('같은 이름이 이미 있어요'); assert.ok(has(b, 'n3.jpg')); await page.mouse.move(5, 5); await page.waitForTimeout(7000); await said('같은 이름이'); await page.click('#gridDoEnd'); assert.ok(await page.isHidden('#gridDo')); // 하지 못한 일은 닫을 때까지 남는다
  s.files.delete(N + '/n3.jpg'); await row(N).click(); await n(5);
  await tile(N + '/3.jpg').click(); await page.keyboard.press('Delete'); await ask('사진 1장을 휴지통으로'); assert.ok(nf(N + '/3.jpg')); await page.click('#askGo'); await said('1장을 휴지통으로'); assert.ok(!nf(N + '/3.jpg') && s.bin.has('/photo/#recycle/정리/3.jpg')); assert.ok(![...s.files.keys(), ...s.bin.keys()].some(f => f.endsWith('.tmp')));
  // 휴지통이 꺼져 있으면 알리고, 두 번 물은 뒤에만 지운다
  s.binOff = true; await tile(N + '/4.jpg').click(); await page.keyboard.press('Delete'); await ask('휴지통 없이 1장'); await shot('65-휴지통 없음'); await page.click('#askNo'); await page.waitForTimeout(200); assert.ok(nf(N + '/4.jpg'));
  await page.keyboard.press('Delete'); await ask('휴지통 없이'); await page.click('#askGo'); await ask('정말 1장'); assert.ok(await page.isDisabled('#askGo')); await page.waitForTimeout(900); await page.click('#askGo'); await said('1장을 지웠어요'); assert.ok(!nf(N + '/4.jpg')); s.binOff = false;
  // 끌어다 놓기: NAS에 올리고 원본은 PC에 그대로 둔다
  fs.writeFileSync(path.join(out, 'n4.jpg'), photo); s.cut = true; await drag([path.join(out, 'n4.jpg')], x, y); await said('온전히 들어가지 않았어요'); assert.ok(has(out, 'n4.jpg')); s.cut = false; s.files.delete(N + '/n4.jpg');
  await drag([path.join(out, 'n4.jpg')], x, y); await said('1장을 ‘정리’'); assert.ok(has(out, 'n4.jpg')); assert.deepEqual(s.files.get(N + '/n4.jpg'), photo); await tile(N + '/n4.jpg').waitFor();
  // 보정 화면에 놓으면 지금처럼 연다
  await page.click('#libBtn'); fs.writeFileSync(path.join(out, 'n5.jpg'), photo); await drag([path.join(out, 'n5.jpg')], x, y); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'n5.jpg'); assert.ok(has(out, 'n5.jpg')); await cdp.detach();
  await page.click('#libBtn'); await page.selectOption('#gridSort', 'new'); console.log('이동, 휴지통, 끌어다 놓기 확인 완료');
}
// 휴대폰: 길게 누른 뒤에 끌면 폴더창이 나오고, 놓은 폴더로 옮긴다. 바로 밀면 전처럼 목록이 넘어간다
async function touchMoves(page, s, shot) {
  const N = '/photo/끌기', T = '/photo/끌어 놓을 곳', photo = s.files.get('/photo/여행 2026/IMG_0010.jpg'), cdp = await page.context().newCDPSession(page), row = p => page.locator(`#tree .nm[title="${p}"]`), tile = p => page.locator(`#grid button[title^="${p}"]`);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), mid = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; }, said = t => page.waitForFunction(t => document.getElementById('gridDoText').textContent.includes(t), t, { timeout: 30000 }), tip = t => page.waitForFunction(t => !document.getElementById('dragTip').hidden && document.getElementById('dragTip').textContent.includes(t), t);
  const glide = async (a, b) => { for (let i = 1; i <= 8; i++) { await touch('touchMove', a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await page.waitForTimeout(30); } }, open = async () => { if (!await page.isVisible('#lib')) await page.click(await page.isVisible('#treeBtn') ? '#treeBtn' : '#rail [data-r=folder]'); };
  s.dirs.add(N); s.dirs.add(T); for (let i = 0; i < 30; i++) s.files.set(`${N}/${String(i).padStart(2, '0')}.jpg`, photo);
  const shut = async () => { if (!await page.isVisible('#lib')) return; await page.waitForTimeout(300); await page.mouse.click(350, 400); await page.waitForSelector('#lib', { state: 'hidden' }); };
  await shut(); await page.click('#gridAgain'); await open(); await row(N).waitFor(); await row(N).click(); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.startsWith('30장')); await page.selectOption('#gridSort', 'name'); await page.waitForTimeout(500); await shut();
  // 바로 밀기
  let a = await mid(tile(N + '/07.jpg')); await touch('touchStart', ...a); await glide(a, [a[0], a[1] - 150]); assert.ok(await page.isHidden('#dragTip')); await touch('touchEnd'); await page.waitForTimeout(500); assert.ok(await page.evaluate(() => document.getElementById('grid').scrollTop) > 50, '바로 밀면 목록이 넘어간다'); assert.ok(await page.isHidden('#gridPick')); await page.evaluate(() => { document.getElementById('grid').scrollTop = 0; }); await page.waitForTimeout(200);
  // 한 장을 더 고르고, 그 사진을 길게 눌러 둘을 함께 끈다
  const press = async p => { const a = await mid(tile(p)); await touch('touchStart', ...a); await page.waitForTimeout(600); return a; };
  await press(N + '/01.jpg'); await touch('touchEnd'); await page.waitForSelector('#gridPick', { state: 'visible' }); a = await press(N + '/02.jpg'); const top = await page.evaluate(() => document.getElementById('grid').scrollTop);
  await glide(a, [a[0] + 5, a[1] + 40]); await page.waitForSelector('#lib', { state: 'visible' }); await page.waitForTimeout(450); const b = await mid(row(T)); await glide([a[0] + 5, a[1] + 40], b); await tip('2장을 ‘끌어 놓을 곳’'); await shot('49-휴대폰 끌어서 이동'); assert.equal(await page.evaluate(() => document.getElementById('grid').scrollTop), top, '끄는 동안 목록은 그대로다'); await touch('touchEnd');
  await said('2장을 ‘끌어 놓을 곳’ 폴더로 옮겼어요'); assert.ok(await page.isHidden('#lib') && await page.isHidden('#dragTip')); assert.ok(s.files.has(T + '/01.jpg') && s.files.has(T + '/02.jpg') && !s.files.has(N + '/01.jpg')); await shot('50-휴대폰 옮김'); await page.click('#gridDoBack'); await said('원래 폴더로'); assert.ok(s.files.has(N + '/01.jpg') && !s.files.has(T + '/01.jpg'));
  // 조금 끌다가 바로 놓으면 폴더창이 나와도 옮기지 않는다
  await page.waitForTimeout(500); a = await press(N + '/03.jpg'); await touch('touchMove', a[0] + 10, a[1] + 10); await touch('touchMove', a[0] + 12, a[1] + 12); await touch('touchEnd'); await page.waitForTimeout(500); assert.ok(s.files.has(N + '/03.jpg')); assert.ok(await page.isHidden('#lib')); if (await page.isVisible('#pickNone')) await page.click('#pickNone');
  await cdp.detach(); for (const f of [...s.files.keys()]) if (f.startsWith(N + '/') || f.startsWith(T + '/')) s.files.delete(f); s.dirs.delete(N); s.dirs.delete(T); await open(); await row('/photo').click(); await shut(); await page.click('#gridAgain'); await row(N).waitFor({ state: 'detached' }); console.log('휴대폰 끌어서 이동 확인 완료');
}
module.exports = { moves, touchMoves };

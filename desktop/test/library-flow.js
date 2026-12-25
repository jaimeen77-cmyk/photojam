// 작업 폴더 화면: 폴더 나무, 하위 폴더까지 모은 사진 목록, 골라서 보정하고 원본이 있는 폴더에 저장하기
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), search = require('./search-flow.js'), faces = require('./face-flow.js'), fold = require('./fold.js'), { views } = require('./view-flow.js'), making = require('./make-flow.js'), exporting = require('./export-flow.js'), split = require('./split-flow.js'), keys = require('./keys-flow.js');
const text = (page, id, t) => page.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t], { timeout: 60000 }).catch(async e => { throw new Error(`#${id}: "${t}" 대신 "${await page.textContent('#' + id)}"\n` + e.message); });
const tile = (page, p) => page.locator(`#grid button[title^="${p}"]`), node = (page, n) => page.locator('#tree .nm', { has: page.locator('span', { hasText: new RegExp('^' + n + '$') }) }).last(); // 이름이 같으면 이 기기의 폴더
const opened = (page, n) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn'), n, { timeout: 60000 });
const narrow = page => page.evaluate(() => matchMedia('(max-width:699px)').matches);
const drawer = async page => page.click(await page.isVisible('#treeBtn') ? '#treeBtn' : '#rail [data-r=folder]'); // 좁은 화면의 폴더창
// 폴더창 바깥을 눌러 닫는다. 느린 기계에서는 폴더창이 아직 밀려 나오는 중이라 바깥이 그 자리에 없을 수 있으므로 다 열린 뒤에 누른다
const outside = async (page, x) => { await page.evaluate(() => Promise.all(document.getElementById('lib').getAnimations().map(a => a.finished))); await page.mouse.click(x, 400); await page.waitForSelector('#lib', { state: 'hidden', timeout: 5000 }); };
const edit = async (page, t) => { await t.click(); await page.click('#infoOpen'); }; // 고른 뒤 보정하기
const folder = async (page, n) => { if (await narrow(page)) await drawer(page); await node(page, n).click(); await text(page, 'gridTitle', n); };
const toGrid = async page => { await page.click('#libBtn'); await page.waitForSelector('#grid', { state: 'visible' }); };
const exp = async (page, v) => { await fold.only(page, 'basic'); await page.fill('#expN', v); await page.press('#expN', 'Tab'); };

async function nasLibrary(page, s, shot, kept) {
  const photo = s.files.get('/photo/여행 2026/IMG_0010.jpg'), deep = '/photo/여행 2026/첫째 날/바다';
  for (const d of ['/photo/여행 2026/첫째 날', deep]) s.dirs.add(d); s.files.set(deep + '/노을.jpg', photo); s.files.set(deep + '/파도.jpg', photo);
  const count = d => [...s.files.keys()].filter(f => f.startsWith(d + '/')).length;
  // 작업 폴더 고르기
  if (await narrow(page)) { await drawer(page); await page.waitForTimeout(250); await shot('19-폴더창'); } else await page.setViewportSize({ width: 1400, height: 900 });
  await page.click('#addNas');
  await page.click('#nasGrid .f[title=photo]'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 2); await page.click('#nasPick');
  await text(page, 'gridInfo', count('/photo') + '장'); await page.waitForSelector('#grid img'); await page.waitForTimeout(400); await shot('20-목록'); await views(page, shot, s);
  assert.ok(await page.locator('#grid button').count() < 80, '보이는 칸만 만든다');
  // 하위 폴더를 고르면 그 아래 사진까지 모두 보인다
  await folder(page, '여행 2026'); await text(page, 'gridInfo', count('/photo/여행 2026') + '장'); await folder(page, '첫째 날'); await text(page, 'gridInfo', '2장'); await tile(page, deep + '/노을.jpg').waitFor();
  if (await narrow(page)) { await drawer(page); await page.waitForTimeout(250); await shot('21-폴더'); await outside(page, 350); }
  await shareFolder(page, s, shot, deep.slice(0, deep.lastIndexOf('/')));
  // 골라서 보정하고 저장. 저장 폴더를 정해 두었으면 그대로 쓰고, 원본이 있는 폴더도 고를 수 있다
  await edit(page, tile(page, deep + '/노을.jpg')); await opened(page, '노을.jpg'); await exp(page, '1'); await page.waitForTimeout(1200); await shot('22-보정');
  await page.click('#save'); assert.equal(await page.inputValue('#target'), 'nas'); await page.selectOption('#target', 'src'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, deep); await page.click('#saveGo'); await text(page, 'saveInfo', '내보냈어요'); await shot('23-저장'); await page.click('#saveCancel');
  assert.ok(s.files.get(deep + '/노을_포토잼.jpg')?.length > 50000); assert.equal(s.files.get(deep + '/노을.jpg'), photo, '원본은 그대로');
  // 다른 사진으로 갔다 와도 보정값이 남고, 목록에 표시된다
  await toGrid(page); await text(page, 'gridInfo', '3장'); await tile(page, deep + '/노을_포토잼.jpg').waitFor(); await page.waitForSelector('#grid .ed img'); await shot('24-보정한 목록'); assert.equal(await page.locator('#grid .ed').count(), 1);
  await edit(page, tile(page, deep + '/파도.jpg')); await opened(page, '파도.jpg'); assert.equal(await page.inputValue('#expN'), '0');
  if (await narrow(page)) { await toGrid(page); await edit(page, tile(page, deep + '/노을.jpg')); }
  else { await page.click('#film button[title*="/노을.jpg"]'); await opened(page, '노을.jpg'); await page.click('#fileName'); const l = await page.evaluate(() => [...document.querySelectorAll('#film button')].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map(b => b.querySelector('b').textContent)); const i = l.indexOf('노을.jpg'), d = i ? -1 : 1; await page.keyboard.press(d < 0 ? 'ArrowLeft' : 'ArrowRight'); await opened(page, l[i + d]); await page.keyboard.press(d < 0 ? 'ArrowRight' : 'ArrowLeft'); }
  await opened(page, '노을.jpg'); assert.equal(await page.inputValue('#expN'), '1');
  // 정리는 시놀로지 창이 맡고, 끝나면 목록이 따라온다
  await toGrid(page); await page.click('#gridTidy'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 4); await page.locator('#nasGrid .p[title^="바다"]').waitFor({ state: 'detached' }); await page.click('#nasGrid .f[title=바다]'); await page.locator('#nasGrid .p[title^="파도"]').waitFor();
  await page.click('#nasSel'); await page.locator('#nasGrid .p[title^="파도"]').click(); await page.click('#nasRename'); await page.fill('#askName', '큰 파도'); await page.click('#askGo'); await text(page, 'nasNote', '이름을 바꿨어요'); await page.click('#nasMain .nasClose'); await tile(page, deep + '/큰 파도.jpg').waitFor(); assert.equal(await tile(page, deep + '/파도.jpg').count(), 0);
  await folder(page, 'photo'); await search.nas(page, s, shot, n => folder(page, n)); await faces.nas(page, s, shot, n => folder(page, n)); await folder(page, '첫째 날'); if (!await narrow(page)) await making.nas(page, s, deep);
  // 앱을 다시 켜면 보던 폴더의 목록에서 시작한다. 읽지 못하는 폴더가 있어도 나머지는 보인다
  if (kept) { s.dirs.delete('/photo/여행 2026/첫째 날/바다'); s.dirs.add(deep); await page.reload(); await text(page, 'gridTitle', '첫째 날'); await text(page, 'gridInfo', '3장'); await page.waitForSelector('#grid .ed img'); await page.waitForTimeout(1500); assert.ok(await page.isVisible('#grid')); }
}

// 폴더 목록에서 시놀로지 폴더를 우클릭해 공유하고, 목록에서 끊는다. 로그인이 풀렸으면 로그인 화면이 나온다
async function shareFolder(page, s, shot, dir) {
  const name = dir.split('/').pop(), item = t => page.locator('#ctx button', { hasText: t }), title = t => page.waitForFunction(t => document.getElementById('linkTitle').textContent === t, t), slim = await narrow(page), had = s.links.size;
  const menu = async () => { if (slim && !await page.isVisible('#lib')) { await drawer(page); await page.waitForTimeout(250); } await page.locator(`#tree .nm[title="${dir}"]`).click({ button: 'right' }); await page.waitForSelector('#ctx', { state: 'visible' }); };
  await menu(); assert.equal(await page.textContent('#ctx p'), name); await shot('21-폴더 우클릭'); await page.keyboard.press('Escape'); assert.ok(!await page.isVisible('#ctx')); await text(page, 'gridTitle', name);
  if (slim) { // 손가락으로 길게 누르면 메뉴만 열리고 폴더는 바뀌지 않는다
    if (!await page.isVisible('#lib')) { await drawer(page); await page.waitForTimeout(250); } const up = dir.slice(0, dir.lastIndexOf('/')), r = await page.locator(`#tree .nm[title="${up}"]`).boundingBox(), c = await page.context().newCDPSession(page), touch = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x: r.x + 40, y: r.y + 20 }]); await page.waitForSelector('#ctx', { state: 'visible' }); await page.waitForTimeout(300); await touch('touchEnd', []); await page.waitForTimeout(300); assert.ok(await page.isVisible('#ctx')); assert.equal(await page.textContent('#ctx p'), up.split('/').pop()); await text(page, 'gridTitle', name);
    // 뒤로 가기는 메뉴만 닫고 폴더창은 그대로 둔다. 진짜 안드로이드(android.js)에서는 이 자리로 뒤로 가기를 보낼 수 없어 Esc로 닫는다
    if (await page.evaluate(() => !!self.listeners?.['App.backButton'])) { await page.evaluate(() => self.listeners['App.backButton']({ canGoBack: false })); assert.ok(await page.isVisible('#lib')); } else await page.keyboard.press('Escape');
    assert.ok(!await page.isVisible('#ctx')); await outside(page, 350);
  }
  await menu(); await item('외부 공유').click(); await title('공유 링크 만들기'); await text(page, 'linkWhat', '‘' + name + '’ 폴더를 링크 하나로'); assert.ok(!await page.isVisible('#nasBox') && !await page.isVisible('#linkDownRow')); await page.selectOption('#linkDays', '7'); await page.fill('#linkPw', 'pw 2'); await shot('21-폴더 공유'); await page.click('#linkGo');
  await title('공유 링크를 만들었어요'); await page.waitForSelector('#linkList li'); await shot('21-폴더 링크'); const l = [...s.links.values()].pop(); assert.equal(s.links.size, had + 1); assert.deepEqual([l.path, l.password], [dir, 'pw 2']); assert.match(l.until, /^\d{4}-/); await page.click('#linkClose');
  await menu(); await item('공유 목록').click(); const mine = page.locator('#linkList li', { hasText: name }); await mine.locator('.danger').click(); await page.click('#askGo'); await mine.waitFor({ state: 'detached' }); assert.equal(s.links.size, had); await page.click('#linkClose');
  const pw = s.password; s.password = '바뀐 비밀번호'; s.sid = ''; await menu(); await item('공유 목록').click(); await page.waitForSelector('#nasPw', { state: 'visible' }); assert.ok(!await page.isVisible('#nasLink')); s.password = pw;
  await page.fill('#nasPw', pw); await page.click('#nasGo'); await page.waitForFunction(() => !document.getElementById('nasOtpRow').hidden || document.getElementById('nasBox').dataset.view === 'browse'); if (await page.isVisible('#nasOtp')) { await page.fill('#nasOtp', s.otp); await page.click('#nasGo'); } await page.waitForSelector('#nasTabs button'); await page.click('#nasMain .nasClose');
  if (slim) { if (await page.isVisible('#lib')) await outside(page, 350); } await text(page, 'gridTitle', name); await text(page, 'gridInfo', '2장');
}

// 휴대폰 안의 폴더와 시놀로지를 오간다. at: 사진 한 장(바다/섬.jpg)이 있는 폴더를 고르게 해 주는 함수
async function phoneLibrary(page, shot, pick, read, answer) { // answer(누르기, 허락): 휴지통으로 보낼지 안드로이드가 묻는 창에 답한다
  if (!await page.isVisible('#lib')) await drawer(page); await page.waitForTimeout(250); await shot('40-휴대폰 폴더'); await pick(() => page.click('#addPc'));
  await text(page, 'gridInfo', '1장'); await page.waitForSelector('#grid img'); await page.waitForTimeout(300); await shot('41-휴대폰 목록'); await folder(page, '바다'); await edit(page, page.locator('#grid button')); await opened(page, '섬.jpg'); await exp(page, '1');
  await page.click('#save'); await page.selectOption('#target', 'src'); assert.ok(!await page.isVisible('#dirPick')); await page.click('#saveGo'); await text(page, 'saveInfo', '원본이 있는 폴더에 섬_포토잼.jpg'); await shot('42-휴대폰 저장'); await page.click('#saveCancel'); assert.ok((await read('바다/섬_포토잼.jpg')) > 50000);
  await toGrid(page); await text(page, 'gridInfo', '2장'); await page.reload(); await text(page, 'gridTitle', '바다'); await text(page, 'gridInfo', '2장'); await page.waitForSelector('#grid .ed img'); await page.waitForTimeout(1500); await keys.phone(page);
  // 삭제: 허락하지 않으면 그대로, 허락하면 휴대폰의 휴지통으로 가고 되돌릴 수 있다. 휴대폰 안에서 옮기기는 아직 없다
  const two = page.locator('#grid button[title*="/섬_포토잼.jpg"]'), there = f => read('바다/' + f).then(() => true, () => false), whole = s => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e?.closest(s) !== null; }, s);
  await two.click(); await split.list(page); await page.reload(); await page.waitForSelector('#grid .ed img'); await two.click(); await page.waitForSelector('#infoDo [data-do=trash]', { state: 'visible' }); await page.waitForTimeout(300); assert.ok(await whole('#infoDo [data-do=trash]'), '삭제 단추가 화면 안에 있다'); assert.ok(!await page.isVisible('#infoDo [data-do=move]')); await shot('46-휴대폰 삭제');
  await answer(() => page.click('#infoDo [data-do=trash]'), false); await page.waitForFunction(() => !document.querySelector('#infoDo [data-do=trash]').disabled); assert.ok(await there('섬_포토잼.jpg')); await text(page, 'gridInfo', '2장');
  await answer(() => page.click('#infoDo [data-do=trash]'), true); await text(page, 'gridDoText', '1장을 휴대폰의 휴지통으로'); await text(page, 'gridInfo', '1장'); assert.ok(!await there('섬_포토잼.jpg')); await shot('47-휴대폰 휴지통');
  await answer(() => page.click('#gridDoBack'), true); await text(page, 'gridDoText', '1장을 되돌렸어요'); await text(page, 'gridInfo', '2장'); assert.ok(await there('섬_포토잼.jpg'));
  // 끝난 일을 알리는 글은 잠시 뒤에 저절로 사라진다
  assert.ok(await page.isVisible('#gridDoEnd')); await page.waitForSelector('#gridDo', { state: 'hidden', timeout: 12000 });
  await page.locator('#grid button[title*="/섬.jpg"]').click(); await two.click({ modifiers: ['Control'] }); await page.waitForSelector('#gridPick', { state: 'visible' }); await page.waitForTimeout(200); await shot('48-휴대폰 여러 장'); assert.ok(await whole('#gridPick [data-do=trash]')); await answer(() => page.click('#gridPick [data-do=trash]'), true); await text(page, 'gridDoText', '2장을 휴대폰의 휴지통으로'); assert.ok(!await there('섬.jpg')); await answer(() => page.click('#gridDoBack'), true); await text(page, 'gridInfo', '2장'); await page.waitForSelector('#grid .ed');
  // 시놀로지와 휴대폰의 작업 폴더를 함께 두고 오간다
  await drawer(page); await node(page, 'photo').click(); await text(page, 'gridTitle', 'photo'); assert.ok(await page.isVisible('#lib'), '오가는 동안 폴더창은 열려 있다'); await node(page, '여행 2026').waitFor(); await page.waitForTimeout(250); await shot('44-함께 둔 작업 폴더');
  await node(page, 'DCIM').click(); await node(page, '바다').click(); await text(page, 'gridInfo', '2장');
  if (await page.isVisible('#lib')) await outside(page, 350); await exporting.phone(page, n => read('바다/' + n), shot); await making.phone(page, n => read('바다/' + n), shot);
  // 목록에서 빼도 폴더와 사진은 그대로다
  await drawer(page); await page.click('button[aria-label="DCIM 폴더를 목록에서 빼기"]'); await page.waitForTimeout(250); await shot('45-빼기'); await page.click('#libDrop'); await text(page, 'gridTitle', 'photo'); assert.equal(await node(page, 'DCIM').count(), 0); assert.ok((await read('바다/섬.jpg')) > 50000);
  console.log('휴대폰 폴더 확인 완료');
}

async function pcLibrary(page, app, tmp) {
  const root = path.join(tmp, '내 사진'), sub = path.join(root, '2026', '겨울'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), u = p => p.split(path.sep).join('/'), shot = n => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, n + '.png') });
  fs.mkdirSync(sub, { recursive: true }); fs.writeFileSync(path.join(root, '집.jpg'), photo); fs.writeFileSync(path.join(sub, '눈.jpg'), photo); if (process.env.PHOTOJAM_RAWS) for (const n of fs.readdirSync(process.env.PHOTOJAM_RAWS)) fs.copyFileSync(path.join(process.env.PHOTOJAM_RAWS, n), path.join(sub, n));
  const n = 2 + (process.env.PHOTOJAM_RAWS ? fs.readdirSync(process.env.PHOTOJAM_RAWS).length : 0);
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, root);
  if (await page.isVisible('#grid')) await page.click('#libBtn'); // 보정 화면에서
  await page.setViewportSize({ width: 900, height: 700 }); assert.ok(!await page.isVisible('#lib')); await page.click('#treeBtn'); assert.ok(await page.isVisible('#addPc'), '좁은 창에서도 폴더창을 열 수 있다'); await outside(page, 880); await page.setViewportSize({ width: 1400, height: 900 });
  await page.click('#addPc'); await text(page, 'gridInfo', n + '장'); await page.waitForFunction(n => document.querySelectorAll('#grid img').length === n, n, { timeout: 60000 }); await shot('30-PC 목록');
  await folder(page, '2026'); await text(page, 'gridInfo', n - 1 + '장'); await edit(page, tile(page, u(sub) + '/눈.jpg')); await opened(page, '눈.jpg'); await exp(page, '-1');
  await page.click('#save'); await page.selectOption('#target', 'src'); await page.waitForFunction(d => document.getElementById('dir').textContent === d, u(sub)); await page.click('#saveGo'); await text(page, 'saveInfo', '내보냈어요'); await page.click('#saveCancel');
  assert.ok(fs.readFileSync(path.join(sub, '눈_포토잼.jpg')).length > 50000); assert.deepEqual(fs.readFileSync(path.join(sub, '눈.jpg')), photo);
  await page.reload(); await text(page, 'gridTitle', '2026'); await text(page, 'gridInfo', n + '장'); await page.waitForTimeout(1500); await edit(page, tile(page, u(sub) + '/눈.jpg')); await opened(page, '눈.jpg'); assert.equal(await page.inputValue('#expN'), '-1'); await shot('31-PC 보정');
  // 작업 폴더를 하나 더 추가하고(이름이 같으면 위 폴더 이름까지 보인다) 시놀로지 폴더와 함께 오간다
  const two = path.join(tmp, '외장', '내 사진'), pick = d => app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d); fs.mkdirSync(two, { recursive: true }); fs.writeFileSync(path.join(two, '산.jpg'), photo);
  await toGrid(page); await pick(two); await page.click('#addPc'); await text(page, 'gridInfo', '1장'); await tile(page, u(two) + '/산.jpg').waitFor(); await node(page, '내 사진 \\(외장\\)').waitFor(); const nas = await node(page, 'photo').count(); await page.waitForSelector('#grid img'); await shot('32-작업 폴더 여러 개');
  const names = () => page.locator('#tree .d:has(.rm) .nm span').allTextContents(), all = await names(); await page.reload(); await text(page, 'gridTitle', '내 사진'); await text(page, 'gridInfo', '1장'); assert.deepEqual(await names(), all, '다시 켜도 그대로'); await page.waitForTimeout(1500);
  await page.locator(`#tree .nm[title="${u(root)}"]`).click(); await text(page, 'gridTitle', '내 사진'); await text(page, 'gridInfo', n + 1 + '장'); if (nas) { await node(page, 'photo').click(); await page.locator('#grid button[title^="/photo/"]').first().waitFor(); await page.locator(`#tree .nm[title="${u(root)}"]`).click(); await text(page, 'gridTitle', '내 사진'); }
  // 이미 있는 폴더를 또 고르면 늘어나지 않고 그 폴더로 간다
  await pick(two); await page.click('#addPc'); await text(page, 'gridInfo', '1장'); assert.equal((await names()).length, all.length);
  // 목록에서 빼면 더는 읽지 못하고, 폴더와 사진은 그대로다
  const rm = page.locator('#tree .on .rm'); await rm.click(); await page.click('#libKeep'); assert.equal((await names()).length, all.length); await rm.click(); await page.waitForTimeout(100); await shot('33-목록에서 빼기'); await page.click('#libDrop'); await tile(page, u(two) + '/산.jpg').waitFor({ state: 'detached' }); assert.equal((await names()).length, all.length - 1); assert.deepEqual(fs.readFileSync(path.join(two, '산.jpg')), photo);
  assert.equal(await page.evaluate(p => photojamPC.local.open(p).then(() => 'ok', () => 'denied'), u(two) + '/산.jpg'), 'denied'); console.log('시놀로지 폴더와 함께:', !!nas);
  assert.equal(await page.evaluate(() => photojamPC.local.open('/etc/hosts').then(() => 'ok', () => 'denied')), 'denied');
  await keys.grid(page); await search.pc(page, app, tmp, shot); console.log('작업 폴더 확인 완료');
}
module.exports = { nasLibrary, pcLibrary, phoneLibrary };

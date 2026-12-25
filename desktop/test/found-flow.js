// 에이전트잼이 찾은 문제들이 다시 생기지 않는지: "열기"로 연 사진의 보정, 휴대폰의 뒤로 가기, 좁은 창에서 두 번 누르기, 사진 끝에 닿은 AI 마스크
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), fold = require('./fold.js');
const seen = (page, n) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), n);
const set = async (page, id, v) => { await page.fill('#' + id, v); await page.press('#' + id, 'Tab'); };

// "열기"로 연 사진도 다시 열면 하던 보정이 이어지고, 다른 사진에는 옮지 않고, 처음으로 돌리면 잊는다. open(이름, 내용): 그 사진을 연다
async function reopen(page, open, a, b) {
  const exp = async v => { await fold.only(page, 'basic'); assert.equal(await page.inputValue('#expN'), v); }, go = async (n, f) => { await open(n, f); await seen(page, n); };
  await go('가.jpg', a); await exp('0'); await set(page, 'expN', '1.2'); await go('나.jpg', b); await exp('0'); await set(page, 'expN', '-0.5');
  await go('가.jpg', a); await exp('1.2'); assert.match(await page.textContent('#msg'), /하던 보정을 이어서/); await go('나.jpg', b); await exp('-0.5');
  await go('가.jpg', a); await set(page, 'expN', '0'); await go('나.jpg', b); await set(page, 'expN', '0'); await go('가.jpg', a); await exp('0'); assert.doesNotMatch(await page.textContent('#msg'), /이어서/); console.log('다시 연 사진의 보정 확인 완료');
}
// 목록에서 정보 창과 검색을 하나씩 닫고, 닫을 것이 없을 때만 앱이 물러난다. back(): 뒤로 가기를 누르고 앱이 물러났는지 돌려준다
async function backs(page, back) {
  if (await page.isHidden('#find')) await page.click('#findBtn'); await page.locator('#grid button').first().click(); await page.waitForSelector('#infoBody', { state: 'visible' });
  assert.equal(await back(), false); assert.ok(!await page.isVisible('#infoBody')); assert.ok(await page.isVisible('#find'));
  assert.equal(await back(), false); assert.ok(!await page.isVisible('#find')); assert.ok(await page.isVisible('#grid')); assert.equal(await back(), true); console.log('목록에서 뒤로 가기 확인 완료');
}
// 상세 정보가 위로 덮는 너비에서 맨 오른쪽 사진을 두 번 누르면 그 사진이 열린다
async function twice(page) {
  await page.click('#infoClose').catch(() => {}); await page.waitForTimeout(300); const all = await page.locator('#grid button').evaluateAll(l => l.map(b => ({ n: b.querySelector('img') && b.querySelector('b').textContent, r: b.getBoundingClientRect().toJSON() })).filter(x => x.n && x.r.top > 100)), right = all.reduce((a, b) => b.r.right > a.r.right + 5 ? b : a);
  await page.mouse.dblclick(right.r.left + right.r.width * .7, right.r.top + right.r.height / 2); await page.waitForFunction(() => !document.body.classList.contains('gridOn'), null, { timeout: 8000 }); await seen(page, right.n); console.log('좁은 창에서 두 번 누르기 확인 완료');
}
// 사진 끝에 닿은 물체는 끝까지 고르고, 끝에 닿지 않은 물체는 늘리지 않는다
async function edge(page) {
  const r = await page.evaluate(async () => {
    const H = 20, W = 20, m = new Float32Array(H * W).fill(-6), was = photoAI.run; let got; const pack = PhotoEngine.pack; PhotoEngine.pack = (a, w, h) => { got = { a, w, h }; return a; };
    for (let y = 8; y < H; y++) for (let x = 3; x < 12; x++) m[y * W + x] = y === H - 1 ? -1 : y === H - 2 ? 1 : 4; // 아래에 닿았고 맨 끝 칸은 자신이 없다. 왼쪽은 끝에서 세 칸 떨어져 있다
    photoAI.run = async () => ({ score: { data: new Float32Array([-9, 5]), dims: [1, 1, 2] }, mask: { data: m, dims: [1, 1, H, W] } });
    try { await PhotojamAiMask.find('subject', { read: () => new Uint8ClampedArray(432 * 432 * 4) }, {}); } finally { photoAI.run = was; PhotoEngine.pack = pack; }
    const at = (x, y) => got.a[y * got.w + x]; return { end: at(14, got.h - 1), left: at(1, 30), top: at(14, 2) };
  });
  assert.ok(r.end > 245, '아래 끝까지 고른다: ' + r.end); assert.ok(r.left < 10 && r.top < 10, JSON.stringify(r)); console.log('사진 끝의 마스크 확인 완료');
}
// 화면의 파일 고르기 칸에 바로 넣는다
const choose = page => (n, b) => page.setInputFiles('#file', { name: n, mimeType: 'image/jpeg', buffer: b });
// 고른 사진이 검색에서 빠지면 정보와 삭제 단추도 없어지고, "열기"로 연 사진을 보다가 목록에서 "작업"을 누르면 그 사진으로 돌아간다. 사진이 두 장 넘게 보이는 목록에서 시작한다
async function looking(page, photo) {
  const names = () => page.locator('#grid button b').allTextContents(), stem = n => n.replace(/\.[^.]+$/, ''), tile = n => page.locator('#grid button', { has: page.getByText(n, { exact: true }) }).first(), find = async t => { if (!await page.isVisible('#findText')) await page.click('#findBtn'); await page.fill('#findText', t); };
  const all = (await names()).filter(n => /\.jpe?g$/i.test(n)), a = all.find(n => all.some(m => !stem(n).includes(stem(m)))), b = all.find(m => !stem(a).includes(stem(m)));
  await tile(a).click(); await page.waitForFunction(n => document.getElementById('infoName').textContent === n, a); await find(stem(b)); await page.waitForFunction(n => ![...document.querySelectorAll('#grid button b')].some(x => x.textContent === n), a); await page.waitForTimeout(300);
  assert.ok(!await page.isVisible('#infoName') || await page.textContent('#infoName') !== a, '검색에서 빠진 사진의 정보가 남지 않는다'); assert.ok(!await page.isVisible('#info [data-do=trash]'), '검색에서 빠진 사진을 지울 수 없다');
  await find(''); await page.click('#findBtn'); await tile(a).click(); await page.waitForFunction(n => document.getElementById('infoName').textContent === n, a);
  await choose(page)('밖.jpg', photo); await seen(page, '밖.jpg'); await page.click('#libBtn'); await page.waitForTimeout(400); await page.click('#rail [data-r=work]'); await page.waitForTimeout(1500); assert.equal(await page.textContent('#fileName'), '밖.jpg'); assert.ok(!await page.evaluate(() => document.body.classList.contains('gridOn')));
  await page.click('#libBtn'); await page.waitForTimeout(400); console.log('안 보이는 사진과 작업 단추 확인 완료');
}
// PC 앱에서 사진 여섯 장짜리 폴더를 넣고 좁은 창으로 해 본다
async function narrow(page, app, tmp) {
  const dir = path.join(tmp, '좁은 창'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')); fs.mkdirSync(dir); for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(dir, `좁은 ${i}.jpg`), photo);
  await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir); await page.setViewportSize({ width: 1024, height: 768 });
  if (!await page.isVisible('#grid')) await page.click('#libBtn'); if (!await page.isVisible('#addPc')) await page.locator('#treeBtn:visible, #rail [data-r=folder]:visible').first().click();
  await page.click('#addPc'); await page.waitForFunction(() => document.querySelectorAll('#grid button[title*="좁은 "] img').length === 6); await page.waitForTimeout(800); await looking(page, photo); await twice(page);
}
module.exports = { narrow, looking, choose, reopen, backs, twice, edge };

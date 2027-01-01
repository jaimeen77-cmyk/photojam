// 탐색기에서 사진을 골라 켜거나 켜 둔 앱에 사진을 열면: 왼쪽의 작업 폴더가 그대로 있고, 없던 폴더는 추가되고, 그 폴더의 사진이 아래 사진 띠에 모두 보인다
//   node desktop/test/outside-flow.js    (PHOTOJAM_EXE가 있으면 설치된 앱)
const { _electron } = require('playwright-core'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), fold = require('./fold.js'), { dng } = require('./raw-flow.js'), { fakeNas } = require('./fake-nas.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-out-')), data = path.join(tmp, 'data'), photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), u = p => p.split(path.sep).join('/');
const old = path.join(tmp, 'RAW'), pics = path.join(tmp, '사진'), sub = path.join(pics, '2026'), fresh = path.join(tmp, '새 폴더'), other = path.join(tmp, '다른 폴더');
const put = (d, n, t) => { const f = path.join(d, n); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(f, /dng$/.test(n) ? dng(600, 400, t) : photo); fs.utimesSync(f, 1.7e9 + t, 1.7e9 + t); return f; };
const SIZE = { width: 1400, height: 900 }; // 깃허브의 윈도우는 화면이 좁아서 그대로 두면 왼쪽 폴더창이 접힌다
async function launch(file) {
  const args = ['--user-data-dir=' + data, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(file ? [file] : [])], exe = process.env.PHOTOJAM_EXE, env = { ...process.env, ...(process.platform === 'linux' && { LC_ALL: 'C.UTF-8' }) };
  const app = await _electron.launch(exe ? { executablePath: exe, args, env } : { executablePath: require('electron'), args: [path.join(__dirname, '..'), ...args], env }), page = await app.firstWindow(); page.setDefaultTimeout(60000); await page.setViewportSize(SIZE); page.on('pageerror', e => { console.error(e); process.exitCode = 1; }); return { app, page };
}
const opened = (page, n) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.matches('.wait,.gridOn') && !/여는 중|현상/.test(document.getElementById('msg').textContent), n);
const roots = page => page.locator('#tree .d:has(.rm) .nm').evaluateAll(l => l.map(b => b.title)), on = page => page.locator('#tree .d:has(.rm)').evaluateAll(l => l.filter(r => r.querySelector('input').checked || r.querySelector('input').indeterminate).map(r => r.querySelector('.nm').title));
// 사진 띠에 이 사진들만 있고, 연 사진이 띠 안에 보인다
const strip = async (page, files) => { await page.waitForFunction(l => { const b = [...document.querySelectorAll('#film button')].map(b => b.title.replace(/ \([\d.]+MB\)$/, '')); return b.length === l.length && l.every(f => b.includes(f)); }, files.map(u)).catch(async e => { throw new Error(files.map(u) + ' 대신 ' + await page.locator('#film button').evaluateAll(l => l.map(b => b.title)) + '\n' + e.message); });
  assert.ok(await page.isVisible('#film')); assert.ok(await page.evaluate(() => { const f = document.getElementById('film').getBoundingClientRect(), b = document.querySelector('#film .cur').getBoundingClientRect(); return b.left >= f.left - 1 && b.right <= f.right + 1; }), '연 사진이 띠에 보인다'); };
// 화면 맞춤의 사진 띠: 사진이 띠를 거의 꽉 채우는 너비에서도 스크롤 막대가 나왔다 사라졌다 하며 칸의 크기가 계속 바뀌지 않는다
const steady = async page => { await page.click('#gridSize [data-v=fit]'); await page.waitForSelector('#gridFilm button'); const bad = await page.evaluate(async () => { const f = document.getElementById('gridFilm'), out = [], wait = ms => new Promise(ok => setTimeout(ok, ms)); for (let w = 210; w <= 290; w += 5) { f.style.maxWidth = w + 'px'; await wait(300); const b = f.querySelector('button'); let n = 0, was = b.style.width; const o = new MutationObserver(() => { if (b.style.width !== was) { n++; was = b.style.width; } }); o.observe(b, { attributes: true }); await wait(250); o.disconnect(); if (n > 1) out.push(w + 'px에서 ' + n + '번'); } f.style.maxWidth = ''; return out; });
  assert.deepEqual(bad, [], '사진 띠의 칸 크기가 계속 바뀐다'); await page.click('#gridSize [data-v=mid]'); };
const shot = (page, n) => process.env.PHOTOJAM_SHOTS && page.waitForTimeout(1200).then(() => page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '95-' + n + '.png') }));

(async () => {
  const a = ['a1.dng', 'a2.dng', 'a3.jpg'].map((n, i) => put(old, n, i)), b = put(sub, 'b1.jpg', 10), b0 = put(pics, 'b0.jpg', 11), c = ['c1.dng', 'c2.jpg', 'c3.jpg'].map((n, i) => put(fresh, n, 20 + i)), d = put(other, 'd1.jpg', 30); fs.writeFileSync(d, Buffer.concat([photo, Buffer.from('d')]));
  fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ local: { dirs: [old, pics].map(x => ({ dir: u(x), at: u(x) })), dir: u(old), on: true } }));
  let s = await launch();
  try { // 그냥 켜면 사진 목록. 0.7.3처럼 내용으로 기억한 보정을 하나 만들어 둔다
    await s.page.waitForFunction(() => document.getElementById('gridInfo').textContent.startsWith('3장')); await steady(s.page); await s.page.setInputFiles('#file', { name: 'd1.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(d) }); await opened(s.page, 'd1.jpg'); await fold.only(s.page, 'basic'); await s.page.fill('#expN', '1.3'); await s.page.press('#expN', 'Tab'); await s.page.waitForTimeout(2500);
  } finally { await s.app.close(); }
  // 이미 있는 폴더의 사진으로 켠다
  s = await launch(a[1]);
  try { await opened(s.page, 'a2.dng'); await strip(s.page, a); assert.deepEqual(await roots(s.page), [old, pics].map(u), '작업 폴더가 그대로 있다'); assert.deepEqual(await on(s.page), [u(old)]); await shot(s.page, '있는 폴더'); } finally { await s.app.close(); }
  // 없던 폴더의 사진으로 켠다
  s = await launch(c[0]);
  try {
    const { app, page } = s, send = f => app.evaluate(({ app }, f) => { app.emit('second-instance', {}, ['photojam.exe', f]); }, f);
    await opened(page, 'c1.dng'); await strip(page, [...a, ...c]); assert.deepEqual(await roots(page), [old, pics, fresh].map(u), '없던 폴더가 추가된다'); assert.deepEqual(await on(page), [old, fresh].map(u), '켜 둔 폴더는 그대로 켜져 있다'); await shot(page, '없던 폴더');
    // 켜 둔 앱에서, 그 사이 늘어난 파일까지 보인다
    const c4 = put(fresh, 'c4.jpg', 24), c5 = put(fresh, 'c5.jpg', 25); await send(c4); await opened(page, 'c4.jpg'); await strip(page, [...a, ...c, c4, c5]); assert.equal((await roots(page)).length, 3, '있는 폴더는 또 추가하지 않는다');
    // 지금 보고 있는 사진을 다시 열어도 새 파일을 찾는다
    const c6 = put(fresh, 'c6.jpg', 26); await send(c4); await strip(page, [...a, ...c, c4, c5, c6]);
    // 시놀로지의 작업 폴더가 켜져 있을 때 사진으로 켜도 시놀로지 칸과 켜 둔 것이 그대로다. 시험 환경은 로그인을 저장하지 못할 수 있어 화면만 다시 켠다
    const nas = await fakeNas({ photo }), dot = nas.state; dot.files.set('/photo/n1.jpg', photo);
    try {
      await page.click('#setBtn'); await page.fill('#nasAddr', nas.url); await page.fill('#nasId', dot.account); await page.fill('#nasPw', dot.password); await page.fill('#nasDir', '/photo'); await page.click('#nasGo'); await page.waitForSelector('#setNasOn', { state: 'visible' }); await page.click('#setClose'); await page.waitForFunction(() => document.querySelectorAll('#tree .d .rm').length === 4); const was = await on(page); assert.ok(was.includes('/photo'), was.join());
      await app.evaluate((_, f) => { process.argv[process.argv.findIndex(a => a.endsWith('c1.dng'))] = f; }, c[1]); await page.reload(); await opened(page, 'c2.jpg'); assert.deepEqual(await roots(page), ['/photo', ...[old, pics, fresh].map(u)], '시놀로지 폴더도 그대로 있다'); assert.deepEqual((await on(page)).sort(), [...new Set([...was, u(fresh)])].sort()); await page.waitForFunction(() => [...document.querySelectorAll('#film button')].some(b => b.title.includes('/새 폴더/c5.jpg'))); await shot(page, '시놀로지와 함께');
      await page.click('button[aria-label="photo 폴더를 목록에서 빼기"]'); await page.click('#libDrop'); await page.waitForFunction(() => document.querySelectorAll('#tree .d .rm').length === 3);
      if (!(await on(page)).includes(u(old))) await page.locator(`#tree .d:has(.nm[title="${u(old)}"]) input`).click();
    } finally { nas.close(); }
    // 꺼 둔 작업 폴더의 하위 폴더에 든 사진: 그 하위 폴더만 켜진다
    await send(b); await opened(page, 'b1.jpg'); await strip(page, [...a, ...c, c4, c5, c6, b]); assert.equal((await roots(page)).length, 3); assert.ok(fs.existsSync(b0));
    // "열기" 단추도 같다. 검색 중이어도 그 폴더의 사진이 모두 보이고, 예전에 내용으로 기억한 보정을 이어서 한다
    await page.click('#libBtn'); await page.click('#findBtn'); await page.fill('#findText', 'c5'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.startsWith('찾은 사진 1장'));
    await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, d); await page.click('#open'); await opened(page, 'd1.jpg'); await strip(page, [...a, ...c, c4, c5, c6, b, d]); await fold.only(page, 'basic'); assert.equal(await page.inputValue('#expN'), '1.3', '예전 보정을 이어서 한다');
    // 처음으로 돌린 뒤에는 예전 보정이 되살아나지 않는다
    await page.fill('#expN', '0'); await page.press('#expN', 'Tab'); await page.waitForTimeout(1500); await send(a[2]); await opened(page, 'a3.jpg'); await send(d); await opened(page, 'd1.jpg'); await fold.only(page, 'basic'); assert.equal(await page.inputValue('#expN'), '0');
  } finally { await s.app.close(); }
  // 그냥 다시 켜면 추가된 폴더까지 그대로 목록에서 시작한다
  s = await launch(); try { await s.page.waitForSelector('#grid', { state: 'visible' }); await s.page.waitForFunction(() => document.querySelectorAll('#tree .d .rm').length === 4);
    // 폴더를 다시 읽는 사이에 누르고 있던 사진도 골라진다
    const { page } = s, t = page.locator('#grid button[title*="/새 폴더/c5.jpg"]'), r = await t.boundingBox(); assert.equal(await t.getAttribute('aria-current'), null); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.evaluate(() => document.getElementById('gridAgain').click()); await page.waitForTimeout(1500); await page.mouse.up(); await page.waitForTimeout(300); assert.equal(await t.getAttribute('aria-current'), 'true', '다시 읽는 사이에 누른 사진');
  } finally { await s.app.close(); }
  console.log('밖에서 연 사진의 작업 폴더 확인 완료');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));

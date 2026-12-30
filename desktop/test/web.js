// 시놀로지에 까는 웹 버전을 크롬으로 확인한다. 먼저 sh scripts/build-spk.sh로 패키지를 만든다.
// 패키지를 풀어 가짜 시놀로지가 DSM처럼 같은 주소에서 내려주게 하고, 연결부터 저장, 정리, 공유까지 해 본다. 진짜 DSM에 깔아 보는 것은 아니다.
//   node desktop/test/web.js            넓은 화면, https
//   node desktop/test/web.js folders    로그인 막기, 계정마다 따로, 기기의 폴더와 사진 (plain을 붙이면 http)
//   node desktop/test/web.js plain      집 안에서 http로 열었을 때(브라우저가 일부 기능을 막는다)
const { chromium } = require('playwright-core'), { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const nofix = require('./nofix.js'), { nasFlow } = require('./nas-flow.js'), { SITE, fakeNas } = require('./fake-nas.js'), { dng } = require('./raw-flow.js'), fold = require('./fold.js'), ROOT = path.join(__dirname, '../..'), plain = process.argv.includes('plain');

// 고른 사진을 왼쪽 폴더로 끌기. https면 PC 폴더끼리, PC와 시놀로지 사이로 옮기고 되돌린다. http면 시놀로지로 복사만 된다
async function drags(page, s, name, plain, photo) {
  const N = '/photo/끌기', B = '옮길 곳', shot = n => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, n + '.png') }), row = p => page.locator(`#tree .nm[title="${p}"]`), tile = p => page.locator(`#grid button[title^="${p}"]`), mid = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const said = t => page.waitForFunction(t => document.getElementById('gridDoText').textContent.includes(t), t).catch(async e => { throw new Error(`"${t}" 대신 "${await page.textContent('#gridDoText')}"\n` + e.message); }), tip = t => page.waitForFunction(t => !document.getElementById('dragTip').hidden && document.getElementById('dragTip').textContent.includes(t), t);
  const haul = async (p, to, t) => { await tile(p).waitFor(); await page.waitForTimeout(300); await page.mouse.move(...await mid(tile(p))); await page.mouse.down(); const q = await mid(row(to)); await page.mouse.move(q[0] + 30, q[1], { steps: 6 }); await page.mouse.move(...q); await tip(t); await shot('w-끌기 ' + t); await page.mouse.up(); };
  const has = p => page.evaluate(async p => { let d = await navigator.storage.getDirectory(); const l = p.split('/'), f = l.pop(); for (const n of l) d = await d.getDirectoryHandle(n); return d.getFileHandle(f).then(async h => (await h.getFile()).size, () => 0); }, p);
  s.dirs.add(N); s.files.set(N + '/하나.jpg', photo); s.files.set(N + '/같은.jpg', Buffer.from('원래 있던 파일'));
  if (!await page.isVisible('#grid')) await page.click('#libBtn'); await page.click('#addNas'); await page.click('#nasGrid .f[title=photo]'); await page.click('#nasGrid .f[title=끌기]'); await page.waitForFunction(() => /끌기$/.test(document.getElementById('nasPath').textContent)); await page.click('#nasPick'); await tile(N + '/하나.jpg').waitFor();
  if (plain) {
    await haul(N + '/하나.jpg', name, 'http 주소에서는'); await page.waitForTimeout(300); assert.ok(s.files.has(N + '/하나.jpg'));
    await row(name).click(); await haul(name + '/집.jpg', N, '‘끌기’ 폴더에 복사'); await said('1장을 ‘끌기’ 폴더에 복사했어요. 원본은 그대로 있어요. http 주소에서는'); await tile(name + '/집.jpg').click(); await page.keyboard.press('Delete'); await page.waitForFunction(() => document.getElementById('gridDoText').textContent.startsWith('http 주소에서는')); assert.deepEqual(s.files.get(N + '/집.jpg'), photo); await tile(name + '/집.jpg').waitFor();
  } else {
    await page.evaluate(async ({ B, b }) => { const r = await (await navigator.storage.getDirectory()).getDirectoryHandle(B, { create: true }); for (const n of ['가.jpg', '같은.jpg']) { const w = await (await r.getFileHandle(n, { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b), c => c.charCodeAt(0))); await w.close(); } self.showDirectoryPicker = async () => r; }, { B, b: photo.toString('base64') });
    await page.click('#addPc'); await haul(B + '/가.jpg', name, `‘${name}’ 폴더로 이동`); await said('폴더로 옮겼어요'); assert.equal(await has(name + '/가.jpg'), photo.length); assert.equal(await has(B + '/가.jpg'), 0);
    await page.click('#gridDoBack'); await said('원래 폴더로'); assert.equal(await has(B + '/가.jpg'), photo.length); assert.equal(await has(name + '/가.jpg'), 0);
    // 시놀로지로. 같은 이름이 있으면 양쪽 다 그대로
    await haul(B + '/가.jpg', N, '‘끌기’ 폴더로 이동'); await said('1장을 ‘끌기’'); assert.deepEqual(s.files.get(N + '/가.jpg'), photo); assert.equal(await has(B + '/가.jpg'), 0); await page.click('#gridDoBack'); await said('원래 폴더로'); assert.equal(await has(B + '/가.jpg'), photo.length); assert.ok(!s.files.has(N + '/가.jpg'));
    await haul(B + '/같은.jpg', N, '‘끌기’'); await said('같은 이름이 이미 있어요'); assert.equal(s.files.get(N + '/같은.jpg').toString(), '원래 있던 파일'); assert.equal(await has(B + '/같은.jpg'), photo.length);
    // 덜 올라가면 PC의 원본을 지우지 않는다
    s.cut = true; await haul(B + '/가.jpg', N, '‘끌기’'); await said('온전히 들어가지 않았어요'); s.cut = false; assert.equal(await has(B + '/가.jpg'), photo.length); s.files.delete(N + '/가.jpg');
    // Delete: 묻고, 네를 누르면 PC 사진은 작업 폴더 안의 휴지통 폴더로. 이름이 같으면 번호를 붙인다
    const ask = t => page.waitForFunction(t => document.getElementById('nasAsk').open && document.getElementById('askTitle').textContent.includes(t), t), bin = B + '/#포토잼 휴지통/';
    await tile(B + '/가.jpg').click(); await page.keyboard.press('Delete'); await ask('사진 1장을 휴지통으로'); await shot('w-삭제 확인'); await page.click('#askNo'); await page.waitForTimeout(200); assert.equal(await has(B + '/가.jpg'), photo.length);
    await page.keyboard.press('Delete'); await ask('1장'); await page.keyboard.press('Enter'); await said('1장을 휴지통으로 보냈어요'); assert.equal(await has(B + '/가.jpg'), 0); assert.equal(await has(bin + '가.jpg'), photo.length);
    await page.evaluate(async ({ B, b }) => { const r = await (await navigator.storage.getDirectory()).getDirectoryHandle(B), w = await (await r.getFileHandle('가.jpg', { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b), c => c.charCodeAt(0))); await w.close(); }, { B, b: photo.toString('base64') }); await page.click('#gridAgain');
    await tile(B + '/가.jpg').click(); await tile(B + '/같은.jpg').click({ modifiers: ['Control'] }); await page.click('#pickAll'); await page.keyboard.press('Delete'); await ask('사진 2장을'); await page.keyboard.press('Enter'); await said('2장을 휴지통으로'); assert.equal(await has(bin + '가 (2).jpg'), photo.length); assert.equal(await has(bin + '같은.jpg'), photo.length); assert.equal(await page.locator('#tree .nm[title*="휴지통"]').count(), 0);
    // PC로
    await row(N).click(); await haul(N + '/하나.jpg', B, '‘옮길 곳’ 폴더로 이동'); await said('1장을 ‘옮길 곳’'); assert.equal(await has(B + '/하나.jpg'), photo.length); assert.ok(!s.files.has(N + '/하나.jpg'));
  }
  for (const f of [...s.files.keys()]) if (f.startsWith(N + '/')) s.files.delete(f); await page.locator('#tree .d', { has: page.locator(`.nm[title="${N}"]`) }).locator('.rm').click(); await page.click('#libDrop'); await row(N).waitFor({ state: 'detached' }); await row(name).click(); await page.waitForTimeout(500); console.log('끌어서 옮기기 확인 완료');
}
// 새로 깐 뒤에 브라우저가 옛 첫 화면을 보여 주면 스스로 다시 열고, 켜 둔 탭에서는 묻는다
async function swaps(s, page, site, url, plain) {
  const index = path.join(site, 'index.html'), old = fs.readFileSync(index, 'utf8'), v = /<base href="(v\d+)\/">/.exec(old)[1], base = () => page.evaluate(() => document.querySelector('base').getAttribute('href')); fs.cpSync(path.join(site, v), path.join(site, 'v99'), { recursive: true });
  let stale = plain ? 0 : 1; await page.route(url, r => r.request().isNavigationRequest() && stale-- > 0 ? r.fulfill({ contentType: 'text/html', body: old }) : r.continue()); // http에서는 크롬이 이렇게 바꿔 준 화면에서 집 안의 주소를 막아서 해 보지 못한다
  fs.writeFileSync(index, old.replace(`href="${v}/"`, 'href="v99/"'));
  await page.goto(url); await page.waitForFunction(() => document.querySelector('base')?.getAttribute('href') === 'v99/'); await page.unroute(url); assert.match(await page.textContent('h1 small'), /^\d+\.\d+\.\d+$/);
  await page.waitForSelector('html.in'); fs.writeFileSync(index, old); await page.evaluate(() => { const t = Date.now; Date.now = () => t() + 10000; new Worker('없는 파일.js'); }); await page.waitForFunction(() => document.getElementById('update').textContent.includes('시놀로지에 새 버전이 설치됐어요')); assert.equal(await base(), 'v99/'); await page.click('#update .main'); await page.waitForFunction(v => document.querySelector('base')?.getAttribute('href') === v, v + '/'); await page.waitForSelector('html.in');
  fs.rmSync(path.join(site, 'v99'), { recursive: true }); s.missing.length = 0; console.log('옛 화면 바꾸기 확인 완료');
}
// 로그인과 이 기기의 사진
async function folders(context, page, site, plain, host, bad) {
  const photo = fs.readFileSync(path.join(ROOT, 'web/sample.jpg')), nas = await fakeNas({ site, photo }), s = nas.state, url = nas.url.replace('127.0.0.1', host) + SITE + 'index.html';
  const text = (p, id, t) => p.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t]), tile = (p, k) => p.locator(`#grid button[title^="${k}"]`).first();
  const login = async (p, who = s.account) => { await p.waitForSelector('#nasId'); s.account = who; await p.fill('#nasId', who); await p.fill('#nasPw', s.password); await p.click('#nasGo'); await p.waitForSelector('html.in'); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photos-')), name = path.basename(dir), sub = path.join(dir, '바다'); fs.mkdirSync(sub);
  fs.writeFileSync(path.join(dir, '집.jpg'), photo); fs.writeFileSync(path.join(sub, '섬.jpg'), photo); fs.writeFileSync(path.join(sub, '메모.txt'), 'x'); fs.writeFileSync(path.join(sub, '샘플.dng'), dng(600, 400, 1));
  try {
    // 새 버전 알림. 같은 버전이면 조용하고, 새 버전이면 우리 릴리스의 파일만 받게 한다
    const now = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/package.json'))).version, link = v => `https://github.com/jaimeen77-cmyk/photojam-release/releases/download/v${v}/photojam-nas-${v}.spk`; let list = { version: now + '-1', link: link(now) };
    await context.route('https://raw.githubusercontent.com/**', r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { packages: [list] } }));
    const checked = () => page.waitForResponse(/synology\.json/).then(() => page.waitForTimeout(200));
    await Promise.all([checked(), page.goto(url)]); await login(page); assert.ok(!await page.isVisible('#update'));
    list = { version: '99.0.0-1', link: 'https://example.com/a.spk' }; await Promise.all([checked(), page.reload()]); await page.waitForSelector('html.in'); assert.ok(!await page.isVisible('#update'));
    list.link = link('99.0.0'); await Promise.all([checked(), page.reload()]); await page.waitForSelector('html.in'); await text(page, 'update', '새 버전(99.0.0)이 나왔어요'); if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'w-새 버전.png') });
    await page.evaluate(() => { self.open = u => { self.went = u; }; }); await page.click('#update .main'); assert.equal(await page.evaluate(() => self.went), link('99.0.0')); await text(page, 'update', '수동 설치'); await page.click('#update button:last-child');
    if (!plain) { // 진짜 폴더 고르기 창은 시험에서 못 누르므로, 브라우저 안의 저장소에 같은 모양의 폴더를 만들어 돌려준다
      await page.evaluate(async ({ name, b }) => { const r = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true }), sea = await r.getDirectoryHandle('바다', { create: true }), put = async (d, n) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b), c => c.charCodeAt(0))); await w.close(); };
        await put(r, '집.jpg'); await put(sea, '섬.jpg'); await put(sea, '샘플.dng'); FileSystemHandle.prototype.queryPermission ??= async () => 'granted'; self.showDirectoryPicker = async () => r; }, { name, b: photo.toString('base64') });
      await page.click('#addPc');
    } else { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('#addPc')]); await c.setFiles(dir); }
    await text(page, 'gridInfo', '3장'); await tile(page, name + '/바다/섬.jpg').locator('img').waitFor();
    await tile(page, name + '/바다/섬.jpg').dblclick(); await text(page, 'fileName', '섬.jpg'); await fold.only(page, 'basic'); await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await page.waitForTimeout(1200);
    await page.click('#save'); assert.equal(await page.locator('#srcOpt').isDisabled(), plain, '읽기만 되는 폴더에는 저장할 곳으로 나오지 않는다');
    if (!plain) { await page.selectOption('#target', 'src'); await page.click('#saveGo'); await text(page, 'saveInfo', '원본이 있는 폴더에 섬_포토잼.jpg'); await page.click('#saveGo'); await text(page, 'saveInfo', '섬_포토잼 (2).jpg'); }
    else { const [d] = await Promise.all([page.waitForEvent('download'), page.click('#saveGo')]); assert.ok(fs.statSync(await d.path()).size > 50000); }
    await page.click('#saveCancel'); await drags(page, s, name, plain, photo);
    // 새로고침해도 로그인과 하던 보정이 이어진다
    await page.reload(); await page.waitForSelector('html.in'); await text(page, 'fileName', '섬.jpg'); await page.waitForFunction(() => document.getElementById('expN').value === '1');
    if (!plain) { await page.evaluate(() => 0); await text(page, 'gridInfo', '5장'); } else assert.equal(await page.locator('#tree .rm').count(), 0);
    await swaps(s, page, site, url, plain); await text(page, 'fileName', '섬.jpg');
    // 로그인이 끝나면 비밀번호 없이 다시 시도하지 않고 막는다
    const n = s.logins; s.sid = ''; await page.reload(); await text(page, 'nasLoginMsg', '로그인이 끝났어요'); assert.ok(!await page.isVisible('#open')); assert.equal(s.logins, n);
    // 다른 계정으로 들어오면 앞 사람의 사진과 폴더가 나오지 않고, 돌아오면 그대로 있다
    const me = s.account; await login(page, 'mom'); await page.waitForTimeout(1500); assert.notEqual(await page.textContent('#fileName'), '섬.jpg'); assert.equal(await page.locator('#tree .rm').count(), 0);
    await page.click('#nasBtn'); await page.click('#nasOut'); await page.waitForSelector('html:not(.in)'); await login(page, me); await text(page, 'fileName', '섬.jpg');
    // 새 탭이나 다른 브라우저로 들어온 사람은 로그인부터 한다
    const other = await context.newPage(); await other.goto(url); await other.waitForSelector('#nasId'); assert.ok(!await other.isVisible('#open')); await other.close();
    await nofix(page, path.join(site, fs.readdirSync(site).find(f => /^v\d+$/.test(f))));
    // 휴대폰: 사진을 골라 모은다. 또 고르면 더해지고, 같은 사진은 하나만 둔다
    const c = await context.browser().newContext({ viewport: { width: 393, height: 760 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', hasTouch: true, isMobile: true, ignoreHTTPSErrors: true }), p = await c.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => { if (m.type() === 'error') bad.push('휴대폰 ' + m.text()); });
    try { await p.goto(url); await login(p); const add = async l => { if (!await p.isVisible('#addPc')) await p.locator('#treeBtn:visible, #rail [data-r=folder]:visible').first().click(); const [f] = await Promise.all([p.waitForEvent('filechooser'), p.click('#addPc')]); assert.ok(f.isMultiple()); await f.setFiles(l); };
    await add([path.join(dir, '집.jpg')]); await text(p, 'gridInfo', '1장'); await p.waitForTimeout(400); await add([path.join(dir, '집.jpg'), path.join(sub, '섬.jpg')]); await text(p, 'gridInfo', '2장'); await tile(p, '고른 사진/섬.jpg').locator('img').waitFor(); }
    catch (e) { if (process.env.PHOTOJAM_SHOTS) await p.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'fail-휴대폰.png') }); throw e; }
    if (process.env.PHOTOJAM_SHOTS) { await p.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'w-휴대폰.png') }); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'w-PC.png') }); }
    await c.close(); assert.deepEqual(s.missing, []); console.log('로그인과 기기의 사진 확인 완료');
  } finally { nas.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(ROOT, 'dist-spk'), spk = fs.readdirSync(out).find(f => f.endsWith('.spk'));
  execFileSync('tar', ['xf', path.join(out, spk), '-C', tmp]); execFileSync('tar', ['xzf', path.join(tmp, 'package.tgz'), '-C', tmp]);
  const site = path.join(tmp, 'ui'), app = JSON.parse(fs.readFileSync(path.join(site, 'config')))['.url'], info = fs.readFileSync(path.join(tmp, 'INFO'), 'utf8');
  assert.ok(app[/dsmappname="(.+)"/.exec(info)[1]]); assert.match(info, /^version="\d+(\.\d+)*-\d+"$/m);
  // DSM 7은 메뉴의 주소를 맨 위(/)에서부터 푼다
  assert.equal(new URL(app['kr.photojam.app'].url, 'http://nas/').pathname, SITE + 'index.html');
  // LC_ALL: 크롬이 한글 이름의 파일을 읽게 한다. 이름으로 열면 http에서는 진짜 시놀로지처럼 안전하지 않은 곳으로 친다(127.0.0.1은 예외라 시험이 안 된다)
  const host = plain ? 'nas.test' : '127.0.0.1', browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP nas.test 127.0.0.1'] });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, ignoreHTTPSErrors: true }), page = await context.newPage(), bad = [];
  await context.addCookies([{ name: 'id', value: 'dsm-session', domain: host, path: '/' }]);
  page.setDefaultTimeout(30000); page.on('pageerror', e => bad.push(e.message)); page.on('console', m => m.type() === 'error' && bad.push(m.text()));
  try {
    if (process.argv.includes('folders')) await folders(context, page, site, plain, host, bad);
    else await nasFlow(page, tmp, { host, site, plain, library: async () => {}, stored: async () => {
      assert.equal(await page.evaluate(() => isSecureContext), !plain);
      const text = await page.evaluate(() => JSON.stringify(localStorage)), secret = await page.evaluate(() => JSON.parse(localStorage.getItem('photojam-nas')).secret);
      return { text, must: !plain, secret };
    } });
    console.log('웹 버전 확인 완료', plain ? '(http)' : '(https)'); if (bad.length) console.log('화면의 오류 기록:', [...new Set(bad)]);
  } catch (e) { if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'fail.png') }); console.error(bad); throw e; }
  finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });

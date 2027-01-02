// 시놀로지에 깐 웹 버전을 넓은 화면과 휴대폰에서 함께 열고, 보정값과 별점이 서로 이어지는지 확인한다. 먼저 sh scripts/build-spk.sh로 패키지를 만든다.
//   node desktop/test/relay-flow.js
const { chromium } = require('playwright-core'), { execFileSync } = require('node:child_process'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { SITE, fakeNas } = require('./fake-nas.js'), fold = require('./fold.js'), ROOT = path.join(__dirname, '../..'), D = '/photo/가족', A = D + '/바다.jpg', B = D + '/산.jpg';
const shot = (p, n) => process.env.PHOTOJAM_SHOTS && p.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, n + '.png') }), tile = (p, k) => p.locator(`#grid button[title^="${k}"]`).first();
const text = (p, id, t) => p.waitForFunction(([id, t]) => document.getElementById(id).textContent.includes(t), [id, t]), until = async (f, what) => { for (let i = 0; i < 75; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 200)); } throw new Error('끝나지 않음: ' + what); };
const exp = (p, v) => p.waitForFunction(v => document.getElementById('expN').value === v && !document.body.classList.contains('wait'), v), back = p => p.evaluate(() => dispatchEvent(new Event('focus'))); // 앱으로 돌아왔을 때
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(ROOT, 'dist-spk'), spk = fs.readdirSync(out).find(f => f.endsWith('.spk')), photo = fs.readFileSync(path.join(ROOT, 'web/sample.jpg')), bad = [];
  execFileSync('tar', ['xf', path.join(out, spk), '-C', tmp]); execFileSync('tar', ['xzf', path.join(tmp, 'package.tgz'), '-C', tmp]);
  const nas = await fakeNas({ site: path.join(tmp, 'ui'), photo }), s = nas.state, url = nas.url + SITE + 'index.html'; s.many = new Map(); s.dirs.add(D); s.files.set(A, photo); s.files.set(B, photo); const notes = () => [...s.files.keys()].filter(f => f.startsWith(D + '/.photojam/'));
  const browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pages = [];
  const open = async (name, more) => { const c = await browser.newContext({ ignoreHTTPSErrors: true, ...more }), p = await c.newPage(); await c.route('https://raw.githubusercontent.com/**', r => r.abort()); pages.push([name, p]); p.setDefaultTimeout(15000); p.on('pageerror', e => bad.push(name + ' ' + e.message)); await p.goto(url); await p.fill('#nasId', s.account); await p.fill('#nasPw', s.password); await p.click('#nasGo'); await p.waitForSelector('html.in');
    await text(p, 'fileName', '예시'); await p.waitForTimeout(300); if (!await p.isVisible('#addNas')) await p.locator('#treeBtn:visible, #rail [data-r=folder]:visible').first().click(); await p.click('#addNas'); await p.click('#nasGrid .f[title=photo]'); await p.click('#nasGrid .f[title=가족]'); await p.waitForFunction(() => /가족$/.test(document.getElementById('nasPath').textContent)); assert.equal(await p.locator('#nasGrid .f').filter({ hasText: 'photojam' }).count(), 0); await p.click('#nasPick'); await tile(p, A).waitFor(); return p; };
  try {
    const pc = await open('PC', { viewport: { width: 1400, height: 900 } }); await tile(pc, A).click(); await pc.keyboard.press('4'); await tile(pc, A).dblclick(); await text(pc, 'fileName', '바다.jpg'); await fold.only(pc, 'basic'); await exp(pc, '0'); await pc.fill('#expN', '1'); await pc.press('#expN', 'Tab'); await until(() => notes().length === 1 && /"exp":1/.test(s.files.get(notes()[0])) && /"star"/.test(s.files.get(notes()[0])), 'PC에서 올리기');
    // 휴대폰으로 처음 연다
    const ph = await open('휴대폰', { viewport: { width: 393, height: 760 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile', hasTouch: true, isMobile: true }); const look = key => ph.evaluate(k => { const b = [...document.querySelectorAll('#grid button')].find(b => b.title.startsWith(k)); return { ed: b.classList.contains('ed'), html: b.textContent, blob: b.querySelector('img')?.src.startsWith('blob:') }; }, key);
    await until(async () => { const l = await look(A); return l.ed && l.html.includes('★★★★'); }, '휴대폰의 목록'); await ph.waitForTimeout(1500); await shot(ph, 'relay-휴대폰 목록');
    const light = key => ph.evaluate(k => { const b = [...document.querySelectorAll('#grid button')].find(b => b.title.startsWith(k)).querySelector('img'), c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(b, 0, 0, 8, 8); return x.getImageData(0, 0, 8, 8).data.reduce((a, v, i) => i % 4 < 3 ? a + v : a, 0) / 192; }, key);
    await until(async () => await light(A) > await light(B) + 15, '보정한 모습의 작은 그림');
    await tile(ph, A).dblclick(); await text(ph, 'fileName', '바다.jpg'); await exp(ph, '1'); await shot(ph, 'relay-휴대폰');
    // 휴대폰에서 고치면, 같은 사진을 보고 있던 PC가 이어받는다
    const slide = (p, v) => p.evaluate(v => { const i = document.getElementById('expN'); i.value = v; for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true })); }, v);
    await slide(ph, '2'); await until(() => notes().length === 2 && notes().some(f => /"exp":2/.test(s.files.get(f))), '휴대폰에서 올리기'); await back(pc); await exp(pc, '2'); await text(pc, 'msg', '다른 기기에서 한 보정을 이어서 불러왔어요'); await shot(pc, 'relay-PC'); await pc.keyboard.press('Control+z'); await exp(pc, '1');
    // 되돌린 것도 나중에 한 일이라 휴대폰으로 간다
    await until(async () => { await back(ph); return await ph.inputValue('#expN') === '1'; }, 'PC에서 되돌린 것이 휴대폰으로');
    // 두 기기에 같은 사진을 열어 둔 채로 서로 다른 값을 고친다. 아무것도 누르지 않아도 둘 다 이어받는다
    const put = (p, k, v) => p.evaluate(([k, v]) => { const i = document.getElementById(k + 'N'); i.value = v; for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true })); }, [k, v]), both = p => until(() => p.evaluate(() => document.getElementById('conN').value === '43' && document.getElementById('satN').value === '54'), '두 기기의 보정 합치기');
    await put(pc, 'con', '43'); await put(ph, 'sat', '54'); await Promise.all([both(pc), both(ph)]); await shot(ph, 'relay-합침'); await put(pc, 'con', '0'); await put(pc, 'sat', '0');
    // 다시 켠 뒤에도 그대로
    await pc.reload(); await pc.waitForSelector('html.in'); await text(pc, 'fileName', '바다.jpg'); await exp(pc, '1');
    // 설정
    await pc.evaluate(() => [...document.querySelectorAll('.setOpen')].find(b => b.offsetParent).click()); await pc.waitForSelector('#setBox[open]'); await pc.evaluate(() => document.getElementById('setRelayRow').scrollIntoView({ block: 'center' })); assert.ok(await pc.isVisible('#setRelay')); await text(pc, 'relaySay', '요'); console.log('설정:', await pc.textContent('#relaySay')); await shot(pc, 'relay-설정');
    await pc.click('#setRelay [data-v=off]'); await pc.click('#setClose'); await slide(pc, '3'); await pc.waitForTimeout(5000); assert.ok(!notes().some(f => /"exp":3/.test(s.files.get(f))), '끄면 올리지 않는다'); await pc.evaluate(() => [...document.querySelectorAll('.setOpen')].find(b => b.offsetParent).click()); await pc.click('#setRelay [data-v=on]'); await until(() => notes().some(f => /"exp":3/.test(s.files.get(f))), '다시 켜면 올린다');
    assert.deepEqual(s.files.get(A), photo); assert.deepEqual(s.files.get(B), photo); assert.deepEqual(bad, []); assert.deepEqual(s.missing, []); console.log('이어 쓰기 확인 완료');
  } catch (e) { for (const [n, p] of pages) await shot(p, 'fail-' + n); console.error(bad); throw e; } finally { await browser.close(); nas.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });

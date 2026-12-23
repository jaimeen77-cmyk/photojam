// 앱을 띄워 예시 사진을 열고, 보정하고, 고른 폴더에 저장되는지 확인한다.
// PHOTOJAM_EXE가 있으면 설치된 앱을, 없으면 이 폴더의 소스를 실행한다.
const { _electron } = require('playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { fakeNas, selfSigned } = require('./fake-nas.js');
const SHOT = process.env.PHOTOJAM_SHOTS; // 폴더를 주면 화면을 찍어 둔다

// 가짜 시놀로지로 연결, 둘러보기, 열기, 저장, 연결 해제를 화면에서 해 본다. PHOTOJAM_RAW가 있으면 그 RAW를 연다.
async function nasFlow(page, tmp, app) {
  const raw = process.env.PHOTOJAM_RAW, nas = await fakeNas({ tls: selfSigned(tmp), otp: '123456', raw, photo: fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')) }), s = nas.state;
  const shot = n => SHOT && page.screenshot({ path: path.join(SHOT, n + '.png') });
  try {
    await page.click('#nasBtn'); await page.fill('#nasAddr', nas.url); await page.fill('#nasId', s.account); await page.fill('#nasPw', s.password); await page.click('#nasGo');
    await page.waitForSelector('#nasCert:not([hidden])'); assert.equal(s.logins, 0, '인증서를 허락하기 전에는 로그인하지 않는다'); await shot('1-인증서'); await page.click('#nasGo');
    await page.waitForSelector('#nasOtpRow:not([hidden])'); await shot('2-2단계'); await page.fill('#nasOtp', s.otp); await page.click('#nasGo');
    await page.click('#nasTabs [data-space=team]'); await page.click('#nasGrid .f[title="여행 2026"]'); await page.waitForSelector('#nasGrid .p img'); await page.waitForTimeout(300); await shot('3-사진');
    assert.ok(await page.evaluate(() => { const b = [...document.querySelectorAll('#nasGrid .p')].map(x => x.getBoundingClientRect()), n = b.findIndex(r => r.top > b[0].top); return b[n].top >= b[0].bottom; }), '사진 칸이 겹치지 않는다');
    await page.locator('#nasGrid').evaluate(g => { g.scrollTop = g.scrollHeight; }); await page.waitForFunction(() => document.querySelectorAll('#nasGrid .p').length > 100);
    const name = raw ? path.basename(raw) : '있던 사진.jpg';
    await page.locator('#nasGrid .p', { hasText: name }).click(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name, { timeout: 90000 }); await page.waitForTimeout(500); await shot('4-열림');
    await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await page.click('#save'); await page.selectOption('#target', 'nas');
    await page.click('#nasGrid .f[title=photo]'); await page.waitForSelector('#nasGrid .f[title=보정]'); await shot('5-폴더'); await page.click('#nasGrid .f[title=보정]'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3); await page.click('#nasPick');
    await page.waitForFunction(() => document.getElementById('dir').textContent === '/photo/보정');
    s.sid = ''; // 세션이 끊겨도 저장된다
    await page.click('#saveGo'); await page.waitForFunction(() => /저장했어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 }); await shot('6-저장');
    const want = raw ? name.replace(/\.[^.]+$/, '') + '_포토잼.jpg' : '있던 사진_포토잼 (2).jpg', b = s.files.get('/photo/보정/' + want); assert.ok(b?.length > 50000 && b[0] === 0xff && b[1] === 0xd8, want);
    assert.equal(s.files.get('/photo/보정/있던 사진_포토잼.jpg').toString(), '원래 있던 파일');
    const cfg = fs.readFileSync(path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'settings.json'), 'utf8'), saved = JSON.parse(cfg).nas;
    assert.ok(!cfg.includes(JSON.stringify(s.password).slice(1, -1)) && !cfg.includes(s.device), '비밀번호를 그대로 저장하지 않는다'); if (process.platform === 'win32') assert.ok(saved.secret, '로그인 정보가 암호화되어 저장된다');
    await page.click('#saveCancel'); await page.click('#nasBtn'); await page.click('#nasOut'); await page.waitForSelector('#nasAddr'); assert.equal(s.sid, ''); await page.click('#nasLogin .nasClose');
    await page.click('#save'); assert.equal(await page.inputValue('#target'), 'pc'); await page.click('#saveCancel');
    console.log('시놀로지 확인 완료:', want, saved.secret ? '(로그인 저장됨)' : '(로그인 저장 안 함)');
  } finally { nas.close(); }
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(tmp, '저장 폴더');
  // 그래픽 카드가 없는 시험 환경에서도 WebGL이 켜지게 한다
  const args = ['--user-data-dir=' + path.join(tmp, 'data'), '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (process.platform === 'linux') args.push('--no-sandbox');
  const exe = process.env.PHOTOJAM_EXE;
  const app = await _electron.launch(exe ? { executablePath: exe, args } : { executablePath: require('electron'), args: [path.join(__dirname, '..'), ...args] });
  try {
    const page = await app.firstWindow();
    page.on('pageerror', e => console.error(e)); page.on('console', m => console.log('화면:', m.text()));
    await page.waitForFunction(() => document.getElementById('fileName').textContent, null, { timeout: 60000 });
    const shown = await app.evaluate(({ BrowserWindow }) => new Promise(ok => {
      const w = BrowserWindow.getAllWindows()[0]; if (w.isVisible()) ok(true); else { w.once('show', () => ok(true)); setTimeout(() => ok(false), 15000); } }));
    assert.ok(shown, '창이 보여야 한다');
    await app.evaluate(({ dialog }, dir) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }); }, out);
    await page.fill('#expN', '1'); await page.press('#expN', 'Tab');
    await page.click('#save'); await page.click('#dirPick');
    await page.waitForFunction(d => document.getElementById('dir').textContent === d, out);
    for (let i = 0; i < 2; i++) {
      await page.click('#saveGo');
      await page.waitForFunction(() => document.getElementById('saveInfo').textContent.includes('저장했어요') && !document.getElementById('saveGo').disabled, null, { timeout: 60000 });
    }
    const files = fs.readdirSync(out).sort();
    assert.equal(files.length, 2, '두 번 저장하면 덮어쓰지 않고 두 파일이어야 한다');
    for (const f of files) { const b = fs.readFileSync(path.join(out, f)); assert.ok(b.length > 50000 && b[0] === 0xff && b[1] === 0xd8, f); }
    await page.click('#saveCancel');
    await nasFlow(page, tmp, app);
    console.log('확인 완료:', files.join(', '));
  } finally { await app.close(); }
})().catch(e => { console.error(e); process.exit(1); });

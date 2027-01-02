// 앱을 띄워 예시 사진을 열고, 보정하고, 고른 폴더에 저장되는지 확인한다.
// PHOTOJAM_EXE가 있으면 설치된 앱을, 없으면 이 폴더의 소스를 실행한다.
const { _electron } = require('playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { nasFlow } = require('./nas-flow.js'), { pcLibrary } = require('./library-flow.js'), { moves } = require('./move-flow.js'), masks = require('./mask-flow.js'), tone = require('./tone-flow.js'), retouch = require('./retouch-flow.js'), raw = require('./raw-flow.js'), settings = require('./settings-flow.js'), making = require('./make-flow.js'), exporting = require('./export-flow.js'), combine = require('./combine-flow.js'), shift = require('./shift-flow.js'), slider = require('./slider-flow.js'), presets = require('./preset-flow.js'), tabs = require('./tab-flow.js'), panel = require('./panel-flow.js'), person = require('./person-flow.js'), faces = require('./face-flow.js'), cull = require('./cull-flow.js'), applied = require('./applied-flow.js'), compare = require('./compare-flow.js'), zoom = require('./zoom-flow.js'), compose = require('./compose-flow.js'), found = require('./found-flow.js'), history = require('./history-flow.js'), keys = require('./keys-flow.js'), copying = require('./copy-flow.js');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(tmp, '저장 폴더');
  // 그래픽 카드가 없는 시험 환경에서도 WebGL이 켜지게 한다
  const args = ['--user-data-dir=' + path.join(tmp, 'data'), '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (process.platform === 'linux') args.push('--no-sandbox');
  const exe = process.env.PHOTOJAM_EXE;
  const env = { ...process.env, ...(process.platform === 'linux' && { LC_ALL: 'C.UTF-8' }) }; // 한글 이름의 파일을 끌어다 놓으려면 필요하다
  const app = await _electron.launch(exe ? { executablePath: exe, args, env } : { executablePath: require('electron'), args: [path.join(__dirname, '..'), ...args], env });
  try {
    const page = await app.firstWindow();
    app.process().stderr.on('data', d => { if (/시놀로지 연결/.test(d)) console.log(String(d).trim()); });
    page.on('pageerror', e => console.error(e)); page.on('console', m => console.log('화면:', m.text()));
    await page.waitForFunction(() => document.getElementById('fileName').textContent, null, { timeout: 60000 });
    const shown = await app.evaluate(({ BrowserWindow }) => new Promise(ok => {
      const w = BrowserWindow.getAllWindows()[0]; if (w.isVisible()) ok(true); else { w.once('show', () => ok(true)); setTimeout(() => ok(false), 15000); } }));
    assert.ok(shown, '창이 보여야 한다');
    assert.equal(await page.locator('h1 small').innerText(), await app.evaluate(({ app }) => app.getVersion()), '제목 옆에 설치된 버전이 보인다');
    await app.evaluate(({ dialog }, dir) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }); }, out);
    // 어디에서 오래 걸리거나 멈췄는지 알 수 있게 걸린 시간을 적는다
    const steps = { tone, retouch, slider, presets, masks, tabs, panel, person, faces, applied, compare, zoom, compose, keys };
    for (const k of ['panel.engine', 'panel.pc', 'tone.engine', 'retouch.engine', 'slider.pc', 'tone.pc', 'retouch.pc', 'presets.engine', 'presets.pc', 'presets.strength', 'masks.engine', 'masks.effects', 'masks.pc', 'masks.ai', 'tabs.engine', 'tabs.pc', 'person.engine', 'person.shape', 'person.pc', 'faces.engine', 'applied.pc', 'compare.pc', 'zoom.pc', 'compose.pc', 'keys.pc']) { const [m, f] = k.split('.'), t = Date.now(); await steps[m][f](page); console.log(`${k}: ${((Date.now() - t) / 1000).toFixed(1)}초`); }
    const photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')); await found.edge(page); await found.reopen(page, found.choose(page), photo, Buffer.concat([photo, Buffer.from('다른 사진')]));
    await page.fill('#expN', '1'); await page.press('#expN', 'Tab');
    await page.click('#save'); await page.click('#dirPick');
    await page.waitForFunction(d => document.getElementById('dir').textContent === d, out);
    for (let i = 0; i < 2; i++) {
      await page.click('#saveGo');
      await page.waitForFunction(() => document.getElementById('saveInfo').textContent.includes('내보냈어요') && !document.getElementById('saveGo').disabled, null, { timeout: 60000 });
    }
    const files = fs.readdirSync(out).sort();
    assert.equal(files.length, 2, '두 번 저장하면 덮어쓰지 않고 두 파일이어야 한다');
    for (const f of files) { const b = fs.readFileSync(path.join(out, f)); assert.ok(b.length > 50000 && b[0] === 0xff && b[1] === 0xd8, f); }
    await page.click('#saveCancel');
    await nasFlow(page, tmp, { library: async s => { await pcLibrary(page, app, tmp); await moves(page, app, tmp, s); }, stored: async () => { // 설정 파일에 비밀번호가 그대로 있으면 안 된다
      const text = fs.readFileSync(path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'settings.json'), 'utf8'); return { text, must: process.platform === 'win32', secret: JSON.parse(text).nas.secret }; } });
    await exporting.pc(page, app, tmp, async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '77-' + k + '.png') })); await exporting.meta(page, app, tmp, async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '78-' + k + '.png') })); await raw.pc(page, app, tmp); await raw.ahead(page, app, tmp); await raw.exported(page, app, tmp); await raw.auto(page, app, tmp); await history.pc(page, app, tmp); await settings.pc(page, app, tmp); const snap = async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '76-' + k + '.png') }); await copying.pc(page, app, tmp, snap); await combine.pc(page, app, tmp, snap); await shift.pc(page, app, tmp, snap); await making.pc(page, app, tmp, async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '75-' + k + '.png') })); await found.narrow(page, app, tmp);
    await cull.pc(page, app, tmp, async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '79-' + k + '.png') }));
    console.log('확인 완료:', files.join(', '));
  } finally { await app.close(); }
})().catch(e => { console.error(e); process.exit(1); });

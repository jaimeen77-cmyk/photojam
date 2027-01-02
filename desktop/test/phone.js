// 휴대폰 화면 크기의 크롬에서 안드로이드 앱의 화면(www/)과 통신 코드(NasHttp.java)를 함께 확인한다. 자바 17 이상과 크롬이 필요하다.
// 갤러리 저장과 Android Keystore처럼 진짜 안드로이드가 필요한 부분은 흉내만 낸다(그 부분은 android.js가 확인).
const { chromium } = require('playwright-core'), { phoneHost } = require('./phone-host.js');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const nofix = require('./nofix.js'), { nasFlow } = require('./nas-flow.js'), { phoneLibrary } = require('./library-flow.js'), { touchMoves } = require('./move-flow.js'), masks = require('./mask-flow.js'), tone = require('./tone-flow.js'), retouch = require('./retouch-flow.js'), raw = require('./raw-flow.js'), settings = require('./settings-flow.js'), slider = require('./slider-flow.js'), presets = require('./preset-flow.js'), tabs = require('./tab-flow.js'), panel = require('./panel-flow.js'), person = require('./person-flow.js'), cull = require('./cull-flow.js'), applied = require('./applied-flow.js'), compare = require('./compare-flow.js'), zoom = require('./zoom-flow.js'), compose = require('./compose-flow.js'), split = require('./split-flow.js'), found = require('./found-flow.js'), keys = require('./keys-flow.js');
const ROOT = path.join(__dirname, '../..'), WWW = path.join(ROOT, 'www');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), mini = { n: 0 }, host = await phoneHost(tmp, WWW, { App: { minimizeApp: () => { mini.n++; return {}; } } }), { disk, sent, cache, real } = host;
  fs.mkdirSync(real('primary/DCIM/바다')); fs.copyFileSync(path.join(ROOT, 'web/sample.jpg'), real('primary/DCIM/바다/섬.jpg'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error(e)); page.on('console', m => console.log('화면:', m.text()));
    await host.attach(page);
    await page.goto(host.url); await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent, null, { timeout: 60000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360 && document.getElementById('save').getBoundingClientRect().right <= 360), '위쪽 단추가 화면을 넘지 않는다');
    assert.ok(await page.isVisible('#lib'), '처음 켜면 폴더창이 보인다'); assert.ok(await page.evaluate(() => { const b = document.getElementById('update'); b.hidden = false; const c = b.querySelector('.main'), r = c.getBoundingClientRect(), ok = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === c; b.hidden = true; return ok; }), '폴더창이 업데이트 단추를 가리지 않는다'); await page.evaluate(() => Promise.all(document.getElementById('lib').getAnimations().map(a => a.finished))); if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '0-처음.png') }); await page.mouse.click(350, 400); await page.waitForSelector('#lib', { state: 'hidden', timeout: 5000 });
    await panel.phone(page); await slider.phone(page); await tone.phone(page); await retouch.phone(page); await presets.phone(page); await masks.phone(page); await page.click('#maskList button:text-is("삭제")'); await tabs.phone(page); await applied.phone(page); await compare.phone(page); await zoom.phone(page); await compose.phone(page); await person.phone(page); await page.tap('#tabs [data-t=edit]'); await split.edit(page);
    await found.edge(page); await found.reopen(page, found.choose(page), fs.readFileSync(path.join(ROOT, 'web/sample.jpg')), Buffer.concat([fs.readFileSync(path.join(ROOT, 'web/sample.jpg')), Buffer.from('다른 사진')]));
    await raw.phone(page); await zoom.half(browser, host, raw.dng); await nofix(page, WWW); await settings.phone(page);
    await nasFlow(page, tmp, { library: async s => { const shot = async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') }); await phoneLibrary(page, shot, go => go(), async p => fs.statSync(real('primary/DCIM/' + p)).size, async (go, yes) => { disk.allow = yes; await go(); }); await touchMoves(page, s, shot); if (!await page.evaluate(() => document.body.classList.contains('gridOn'))) await page.click('#libBtn'); await found.backs(page, async () => { const n = mini.n; await page.evaluate(() => listeners['App.backButton']({})); await page.waitForTimeout(300); return mini.n > n; }); await found.looking(page, fs.readFileSync(path.join(ROOT, 'web/sample.jpg'))); }, stored: async () => { const text = await page.evaluate(() => localStorage.getItem('photojam-nas')); return { text, must: true, secret: JSON.parse(text).secret }; } });
    await cull.phone(page, real, async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '79-' + k + '.png') }));
    assert.ok(/\/sharing\//.test(sent[0]), '링크를 다른 앱으로 보낸다');
    if (process.env.PHOTOJAM_SHOTS) { await page.setViewportSize({ width: 800, height: 360 }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '43-가로.png') }); }
    assert.deepEqual(fs.readdirSync(cache), [], '임시 파일이 남지 않는다');
    console.log('휴대폰 화면 확인 완료');
  } finally { await browser.close(); host.close(); }
})().catch(e => { console.error(e); process.exit(1); });

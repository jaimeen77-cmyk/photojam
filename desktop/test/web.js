// 시놀로지에 까는 웹 버전을 크롬으로 확인한다. 먼저 sh scripts/build-spk.sh로 패키지를 만든다.
// 패키지를 풀어 가짜 시놀로지가 DSM처럼 같은 주소에서 내려주게 하고, 연결부터 저장, 정리, 공유까지 해 본다. 진짜 DSM에 깔아 보는 것은 아니다.
//   node desktop/test/web.js            넓은 화면, https
//   node desktop/test/web.js plain      집 안에서 http로 열었을 때(브라우저가 일부 기능을 막는다)
const { chromium } = require('playwright-core'), { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { nasFlow } = require('./nas-flow.js'), { SITE } = require('./fake-nas.js'), ROOT = path.join(__dirname, '../..'), plain = process.argv.includes('plain');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(ROOT, 'dist-spk'), spk = fs.readdirSync(out).find(f => f.endsWith('.spk'));
  execFileSync('tar', ['xf', path.join(out, spk), '-C', tmp]); execFileSync('tar', ['xzf', path.join(tmp, 'package.tgz'), '-C', tmp]);
  const site = path.join(tmp, 'ui'), app = JSON.parse(fs.readFileSync(path.join(site, 'config')))['.url'], info = fs.readFileSync(path.join(tmp, 'INFO'), 'utf8');
  assert.ok(app[/dsmappname="(.+)"/.exec(info)[1]]); assert.match(info, /^version="\d+(\.\d+)*-\d+"$/m);
  // DSM 7은 메뉴의 주소를 맨 위(/)에서부터 푼다
  assert.equal(new URL(app['kr.photojam.app'].url, 'http://nas/').pathname, SITE + 'index.html');
  // 이름으로 열면 http에서는 진짜 시놀로지처럼 안전하지 않은 곳으로 친다(127.0.0.1은 예외라 시험이 안 된다)
  const host = plain ? 'nas.test' : '127.0.0.1', browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP nas.test 127.0.0.1'] });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, ignoreHTTPSErrors: true }), page = await context.newPage(), bad = [];
  await context.addCookies([{ name: 'id', value: 'dsm-session', domain: host, path: '/' }]);
  page.setDefaultTimeout(30000); page.on('pageerror', e => bad.push(e.message)); page.on('console', m => m.type() === 'error' && bad.push(m.text()));
  try {
    await nasFlow(page, tmp, { host, site, plain, library: async () => {}, stored: async () => {
      assert.equal(await page.evaluate(() => isSecureContext), !plain);
      const text = await page.evaluate(() => JSON.stringify(localStorage)), secret = await page.evaluate(() => JSON.parse(localStorage.getItem('photojam-nas')).secret);
      return { text, must: !plain, secret };
    } });
    console.log('웹 버전 확인 완료', plain ? '(http)' : '(https)'); if (bad.length) console.log('화면의 오류 기록:', [...new Set(bad)]);
  } catch (e) { if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, 'fail.png') }); console.error(bad); throw e; }
  finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });

// 안드로이드 기기(가상 기기 포함)에 앱을 깔고 실행, 시놀로지 연동, 갤러리 저장, 로그인 정보 암호화, 뒤로 가기를 확인한다.
// 사용법: node test/android.js 디버그.apk  (adb로 연결된 기기 하나. 가짜 시놀로지에는 10.0.2.2로 접속하므로 가상 기기에서만 된다)
const { _android } = require('playwright-core'), { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { nasFlow } = require('./nas-flow.js');
const PKG = 'kr.photojam.app', adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 26 }), SHOT = process.env.ANDROID_SHOTS;
const shot = n => { if (SHOT) fs.writeFileSync(path.join(SHOT, n + '.png'), adb('exec-out', 'screencap', '-p')); };

(async () => {
  adb('install', '-r', process.argv[2]); adb('logcat', '-c'); adb('shell', 'am', 'start', '-W', '-n', PKG + '/.MainActivity');
  const [device] = await _android.devices({ omitDriverInstall: true }); device.setDefaultTimeout(90000);
  try {
    const page = await (await device.webView({ pkg: PKG })).page(); page.setDefaultTimeout(90000); page.on('pageerror', e => console.error(e));
    await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent); console.log('앱이 열리고 예시 사진이 보임', await page.evaluate(() => navigator.userAgent)); shot('1-실행');
    assert.equal(await page.evaluate(async () => { const c = (m, o) => Capacitor.nativePromise('Nas', m, o), { sealed } = await c('seal', { text: '비밀 "1"' }); if (sealed.includes('비밀')) return ''; return (await c('unseal', { sealed })).text; }), '비밀 "1"', '로그인 정보 암호화');
    await page.click('#nasBtn'); await page.waitForSelector('#nasBox[open]'); shot('2-연결');
    // 키보드가 떠 있으면 첫 번째 뒤로 가기는 키보드만 닫는다
    const open = () => page.evaluate(() => document.getElementById('nasBox').open); let backs = 0;
    while (await open() && backs < 4) { backs++; adb('shell', 'input', 'keyevent', '4'); await page.waitForTimeout(1500); }
    assert.ok(!await open(), '뒤로 가기로 시놀로지 창이 닫힌다'); assert.match(adb('shell', 'dumpsys', 'activity', 'activities').toString(), /(ResumedActivity|mResumedActivity).*kr\.photojam\.app/, '앱은 떠 있다'); console.log('뒤로 가기 확인 완료:', backs);
    await nasFlow(page, fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), { host: '10.0.2.2', stored: async () => { shot('3-저장'); const text = await page.evaluate(() => localStorage.getItem('photojam-nas')); return { text, must: true, secret: JSON.parse(text).secret }; } });
    await page.click('#save'); await page.click('#saveGo'); await page.waitForFunction(() => /갤러리의 포토잼/.test(document.getElementById('saveInfo').textContent)); shot('4-갤러리');
    const files = adb('shell', 'ls', '-l', '/sdcard/Pictures/포토잼').toString(); assert.match(files, /포토잼\.jpg/); console.log('갤러리 확인 완료:', files.trim());
  } catch (e) { shot('실패'); console.error(adb('logcat', '-d', '-t', '300', '*:W').toString()); throw e; }
  finally { await device.close(); }
})().catch(e => { console.error(e); process.exit(1); });

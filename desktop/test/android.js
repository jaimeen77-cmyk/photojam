// 안드로이드 기기(가상 기기 포함)에 앱을 깔고 실행, 시놀로지 연동, 갤러리 저장, 로그인 정보 암호화, 뒤로 가기를 확인한다.
// 사용법: node test/android.js 디버그.apk  (adb로 연결된 기기 하나. 가짜 시놀로지에는 10.0.2.2로 접속하므로 가상 기기에서만 된다)
const { _android } = require('playwright-core'), { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { nasFlow } = require('./nas-flow.js'), { phoneLibrary } = require('./library-flow.js');
const PKG = 'kr.photojam.app', adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 26 }), SHOT = process.env.ANDROID_SHOTS;
const shot = n => { if (SHOT) fs.writeFileSync(path.join(SHOT, n + '.png'), adb('exec-out', 'screencap', '-p')); };

// 화면 사진을 기록에 글자로도 남긴다 (base64 PNG)
const picture = n => { try { adb('shell', 'screencap', '-p', '/sdcard/s.png'); console.log(`그림 ${n} ` + adb('exec-out', 'cat', '/sdcard/s.png').toString('base64').replace(/(.{2000})/g, '$1\n그림 ' + n + ' ')); } catch (e) { console.error(e); } };

// 안드로이드 화면(폴더 선택기)에서 글자가 같은 단추를 누른다
const tap = async re => {
  for (let i = 0; i < 30; i++) {
    const ui = adb('exec-out', 'uiautomator', 'dump', '/dev/tty').toString();
    for (const n of ui.match(/<node [^>]*>/g) || []) { const t = / text="([^"]*)"/.exec(n), b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (t && b && re.test(t[1]) && /enabled="true"/.test(n)) { const [x1, y1, x2, y2] = b.slice(1).map(Number); console.log('누름:', t[1]); adb('shell', 'input', 'tap', String((x1 + x2) >> 1), String((y1 + y2) >> 1)); return; } }
    await new Promise(ok => setTimeout(ok, 1500));
  }
  throw new Error('안드로이드 화면에 없음: ' + re);
};

(async () => {
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1'); // 느린 가상 기기에서 뜨는 "응답하지 않음" 창이 키 입력을 가로채지 않게 한다
  const dcim = '/sdcard/DCIM/바다'; adb('shell', 'mkdir', '-p', dcim); adb('push', path.join(__dirname, '../../web/sample.jpg'), dcim + '/섬.jpg');
  adb('install', '-r', process.argv[2]); adb('logcat', '-c'); adb('shell', 'am', 'start', '-W', '-n', PKG + '/.MainActivity');
  const [device] = await _android.devices({ omitDriverInstall: true }); device.setDefaultTimeout(90000);
  try {
    const page = await (await device.webView({ pkg: PKG })).page(); page.setDefaultTimeout(90000); page.on('pageerror', e => console.error(e));
    await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent); console.log('앱이 열리고 예시 사진이 보임', await page.evaluate(() => navigator.userAgent)); shot('1-실행');
    assert.ok(await page.isVisible('#lib'), '처음 켜면 폴더창이 보인다'); await page.evaluate(() => document.getElementById('treeBtn').click()); assert.ok(!await page.isVisible('#lib'));
    assert.equal(await page.evaluate(async () => { const c = (m, o) => Capacitor.nativePromise('Nas', m, o), { sealed } = await c('seal', { text: '비밀 "1"' }); if (sealed.includes('비밀')) return ''; return (await c('unseal', { sealed })).text; }), '비밀 "1"', '로그인 정보 암호화');
    await page.evaluate(() => document.getElementById('nasBtn').click()); await page.waitForSelector('#nasBox[open]'); shot('2-연결');
    // 키보드가 떠 있으면 첫 번째 뒤로 가기는 키보드만 닫는다
    const open = () => page.evaluate(() => document.getElementById('nasBox').open), focus = () => (/mCurrentFocus=.*/.exec(adb('shell', 'dumpsys', 'window').toString()) || [''])[0]; let backs = 0, failed;
    await page.evaluate(() => { self.backs = 0; Capacitor.addListener('App', 'backButton', () => self.backs++); }); await page.waitForTimeout(1000);
// 이미 떠 있던 "응답하지 않음" 창은 앱의 창이 아니면 "기다리기"를 눌러 닫는다
    for (let i = 0; i < 20 && /Not Responding/.test(focus()); i++) {
      assert.ok(!focus().includes(PKG), '앱이 응답하지 않음');
      const at = /resource-id="android:id\/aerr_wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(adb('exec-out', 'uiautomator', 'dump', '/dev/tty').toString());
      if (at) { const [x1, y1, x2, y2] = at.slice(1).map(Number); console.log('시스템의 응답 없음 창을 닫음:', focus()); adb('shell', 'input', 'tap', String((x1 + x2) >> 1), String((y1 + y2) >> 1)); }
      await page.waitForTimeout(2000);
    }
    while (await open() && backs < 4) { console.log('뒤로 가기 전 초점:', focus()); backs++; adb('shell', 'input', 'keyevent', '4'); await page.waitForTimeout(1500); }
    if (await open()) { failed = '뒤로 가기로 시놀로지 창이 닫히지 않음. 화면에 온 신호 ' + await page.evaluate(() => self.backs) + '번, ' + focus(); console.error(failed); picture('뒤로'); await page.evaluate(() => document.getElementById('nasBox').close()); }
    else { assert.match(focus(), /kr\.photojam\.app/, '앱은 떠 있다'); console.log('뒤로 가기 확인 완료:', backs); }
    // 진짜 폴더 선택 화면에서 DCIM을 허락한다
    const library = () => phoneLibrary(page, async n => shot(n), async go => { await go(); await tap(/^use this folder$/i); shot('폴더 허락'); await tap(/^allow$/i); }, async p => +adb('shell', 'stat', '-c', '%s', '/sdcard/DCIM/' + p).toString(), async (go, yes) => { await go(); shot('휴지통 묻기'); await tap(yes ? /^allow$/i : /^deny$/i); });
    await nasFlow(page, fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), { host: '10.0.2.2', library, stored: async () => { shot('3-저장'); const text = await page.evaluate(() => localStorage.getItem('photojam-nas')); return { text, must: true, secret: JSON.parse(text).secret }; } });
    await page.click('#save'); await page.selectOption('#target', 'pc'); await page.click('#saveGo'); await page.waitForFunction(() => /갤러리의 포토잼/.test(document.getElementById('saveInfo').textContent)); shot('4-갤러리');
    const files = adb('shell', 'ls', '-l', '/sdcard/Pictures/포토잼').toString(); assert.match(files, /포토잼\.jpg/); console.log('갤러리 확인 완료:', files.trim()); await page.click('#saveCancel');
    assert.ok(!failed, failed);
  } catch (e) { console.error(e); try { shot('실패'); picture('실패'); console.error(adb('logcat', '-d', '-t', '300', '*:W').toString()); } catch (x) { console.error('기기에서 기록을 가져오지 못함:', x.message); } throw e; } // 기기와 끊겨도 처음 실패한 까닭이 남게 한다
  finally { await device.close(); }
})().catch(e => { console.error(e); process.exit(1); });

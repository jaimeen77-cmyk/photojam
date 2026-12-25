// 진짜 윈도우에서: 이전에 공개된 버전이 깔린 PC가 새 버전으로 업데이트되고, 하던 보정과 폴더와 별점이 남는지, 새 버전으로 열고 저장이 되는지 본다.
//   node verify/windows.js 새버전폴더(설치 파일과 latest.yml) 새버전 사진폴더 그림폴더    (PHOTOJAM_EXE: 설치된 이전 버전)
const { createRequire } = require('node:module'), { execFileSync } = require('node:child_process'), assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), fold = require('../desktop/test/fold.js');
const { _electron } = createRequire(path.join(__dirname, '../desktop/package.json'))('playwright-core'), [dir, version, photos, shots] = process.argv.slice(2).map((a, i) => i === 1 ? a : path.resolve(a)), exe = process.env.PHOTOJAM_EXE;
const ps = c => execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim(), sleep = ms => new Promise(ok => setTimeout(ok, ms)), GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let look_ = async () => {}; // 실패하면 그때의 화면을 글로 남긴다(그림을 못 받는 곳에서도 까닭을 알게)
const results = [], check = async (name, f) => { try { const more = await f(); results.push(['됨', name, more || '']); } catch (e) { results.push(['안 됨', name, e.message.split('\n')[0]]); console.error(e); await look_(); } console.log(...results.at(-1)); };

(async () => {
  fs.mkdirSync(shots, { recursive: true }); const data = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(data, '내보낸 사진'), pics = path.join(data, '사진'); fs.mkdirSync(out); await fs.promises.cp(photos, pics, { recursive: true }); /* 윈도우에서 cpSync는 한글 경로를 깨뜨린다 */
  const seen = (page, n) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), n, { timeout: 120000 });
  const launch = async () => { const app = await _electron.launch({ executablePath: exe, args: ['--user-data-dir=' + path.join(data, 'app'), ...GL], timeout: 90000 }), page = await app.firstWindow(); page.setDefaultTimeout(60000); await page.waitForFunction(() => document.getElementById('fileName').textContent, null, { timeout: 90000 }); return { app, page, pick: p => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }); }, p) }; };
  const number = page => page.textContent('h1 small'), shot = (page, n) => page.screenshot({ path: path.join(shots, n + '.png') }), tile = (page, n) => page.locator(`#grid button[title*="${n}"]`).first();
  const exp = async page => { await fold.only(page, 'basic'); return page.locator('#expN'); };
  const server = http.createServer((q, r) => { const f = path.join(dir, path.basename(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); }); await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  let s, old; const look = () => s.page.evaluate(() => ({ 화면: document.body.className, 말: document.getElementById('msg').textContent, 목록: [...document.querySelectorAll('#grid button')].slice(0, 9).map(b => b.title), 사진: document.getElementById('fileName').textContent })).then(x => console.log('그때 화면', JSON.stringify(x))).catch(() => {});
  look_ = look;
  try {
    await check('이전 버전을 켜서 폴더를 추가하고 보정해 둔다', async () => { s = await launch(); old = await number(s.page); assert.notEqual(old, version); await s.pick(pics); if (!await s.page.isVisible('#addPc')) await s.page.locator('#treeBtn:visible, #rail [data-r=folder]:visible').first().click(); /* 좁은 화면에서는 폴더창이 접혀 있다 */ await s.page.click('#addPc'); await tile(s.page, '고양이.jpg').click(); await s.page.click('button:visible:text-is("보정하기")'); await seen(s.page, '고양이.jpg');
      const e = await exp(s.page); await e.fill('1.2'); await e.press('Tab'); await s.page.waitForTimeout(3000); await shot(s.page, '1-이전 버전'); await s.app.close(); return old; }); ps('Get-Process photojam -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0'); await sleep(2000);
    // 공개 저장소 대신 새버전폴더를 보게 한다
    fs.writeFileSync(path.join(path.dirname(exe), 'resources', 'app-update.yml'), `provider: generic\nurl: http://127.0.0.1:${server.address().port}\nupdaterCacheDirName: photojam-desktop-updater\n`);
    await check('켜 두면 새 버전을 알리고, 누르면 설치된 뒤 다시 켜진다', async () => { s = await launch(); await s.page.waitForSelector('#update:not([hidden])', { timeout: 180000 }); const t = await s.page.textContent('#update p'); assert.ok(t.includes(version), t); await shot(s.page, '2-업데이트 알림'); await s.page.click('#update .main').catch(() => {});
      let now = ''; for (let i = 0; i < 60; i++) { await sleep(2000); now = ps(`$f = Get-Item -ErrorAction SilentlyContinue '${exe}'; if ($f) { $f.VersionInfo.ProductVersion }; if (Get-Process photojam -ErrorAction SilentlyContinue) { 'running' }`); if (now.startsWith(version) && now.endsWith('running')) break; }
      assert.ok(now.startsWith(version) && now.endsWith('running'), '새 버전으로 바뀌지 않음: ' + now); await sleep(5000); ps('Get-Process photojam -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0'); await sleep(2000); return t; });
    s = await launch();
    await check('제목 옆에 새 버전이 보인다', async () => { assert.equal(await number(s.page), version); return version; });
    await check('업데이트 뒤에도 작업 폴더와 하던 보정이 남는다', async () => { if (!await s.page.isVisible('#grid')) await s.page.click('#libBtn'); await tile(s.page, '고양이.jpg').waitFor(); await tile(s.page, '고양이.jpg').click(); await s.page.click('button:visible:text-is("보정하기")'); await seen(s.page, '고양이.jpg'); await s.page.waitForTimeout(1500); await shot(s.page, '3-업데이트 뒤'); assert.equal(+await (await exp(s.page)).inputValue(), 1.2); });
    for (const f of ['인물.jpg', path.join('여행', '커피 RAW.dng')]) await check(`${path.extname(f).slice(1).toUpperCase()}를 열어 보정하고 JPG로 내보낸다`, async () => {
      const n = path.basename(f), before = fs.readdirSync(out); await s.pick(path.join(pics, f)); await s.page.click('#open'); await seen(s.page, n); const e = await exp(s.page); await e.fill('0.5'); await e.press('Tab'); await s.page.waitForTimeout(1500); await shot(s.page, '4-' + n);
      await s.pick(out); await s.page.click('#save'); await s.page.click('#dirPick'); await s.page.waitForFunction(d => document.getElementById('dir').textContent === d, out); await s.page.click('#saveGo'); await s.page.waitForFunction(() => document.getElementById('saveInfo').textContent.includes('내보냈어요') && !document.getElementById('saveGo').disabled, null, { timeout: 120000 }); await s.page.click('#saveCancel');
      const made = fs.readdirSync(out).filter(x => !before.includes(x)); assert.equal(made.length, 1, made.join()); const b = fs.readFileSync(path.join(out, made[0])); assert.ok(b[0] === 0xff && b[1] === 0xd8 && b.length > 50000, '저장된 파일이 JPG가 아님'); return `${made[0]} ${Math.round(b.length / 1024)}KB`; });
    await s.app.close();
  } finally { ps('Get-Process photojam -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0'); server.close();
    fs.writeFileSync(path.join(shots, '윈도우.json'), JSON.stringify({ 이전: old, 새것: version, 결과: results }, null, 1)); }
  process.exit(results.some(r => r[0] !== '됨') ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

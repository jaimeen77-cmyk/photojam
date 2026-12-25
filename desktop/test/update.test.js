// 설치된 앱(PHOTOJAM_EXE)이 새 버전을 받아 스스로 설치하고 다시 켜지는지 윈도우에서 확인한다.
// 사용법: node test/update.test.js 새버전폴더 새버전
//         node test/update.test.js public 새버전 지금버전   시험용 서버 대신 진짜 공개 저장소에서 받는다
const { _electron } = require('playwright-core');
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const [dir, version, before] = process.argv.slice(2), open = dir === 'public', exe = process.env.PHOTOJAM_EXE;
const ps = c => execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim();

(async () => {
  const server = http.createServer((q, r) => {
    const f = path.join(dir, path.basename(new URL(q.url, 'http://x').pathname));
    if (!fs.existsSync(f)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  // 설치된 앱이 공개 저장소 대신 이 서버를 보게 한다
  const feed = path.join(path.dirname(exe), 'resources', 'app-update.yml');
  assert.match(fs.readFileSync(feed, 'utf8'), /repo: photojam-release/, '설치 파일에 업데이트 주소가 들어 있어야 한다');
  if (!open) fs.writeFileSync(feed, `provider: generic\nurl: http://127.0.0.1:${server.address().port}\nupdaterCacheDirName: photojam-desktop-updater\n`);
  try {
    const app = await _electron.launch({ executablePath: exe, args: ['--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-'))] });
    app.process().stderr.on('data', d => process.stderr.write(d));
    const page = await app.firstWindow();
    if (before) assert.equal(await app.evaluate(({ app }) => app.getVersion()), before, '앞 버전으로 시작한다');
    await page.waitForSelector('#update:not([hidden])', { timeout: open ? 480000 : 120000 });
    assert.ok((await page.textContent('#update p')).includes(version));
    await page.click('#update .main').catch(e => console.log('누른 뒤 앱이 닫힘:', e.message.split('\n')[0]));
    let now = '';
    for (let i = 0; i < 60; i++) {
      await new Promise(ok => setTimeout(ok, 2000));
      now = ps(`$f = Get-Item -ErrorAction SilentlyContinue '${exe}'; if ($f) { $f.VersionInfo.ProductVersion }; if (Get-Process photojam -ErrorAction SilentlyContinue) { 'running' }`);
      if (now.startsWith(version) && now.endsWith('running')) break;
    }
    assert.ok(now.startsWith(version) && now.endsWith('running'), '새 버전으로 바뀌고 다시 켜져야 한다: ' + now);
    console.log('업데이트 확인 완료:', version);
  } finally { ps('Get-Process photojam -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0'); server.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

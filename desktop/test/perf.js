// 두 버전의 빠르기를 같은 기계에서 번갈아 재서 비교한다. 화면 파일이 든 폴더 둘을 준다(예: APK의 assets/public).
//   node desktop/test/perf.js 앞폴더 새폴더 [되풀이]
// 그래픽 카드가 없는 기계에서도 돌도록 소프트웨어로 그린다. 그래서 숫자 자체는 실제 기기와 다르고, 두 버전의 비율만 본다.
const { chromium } = require('playwright-core'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { dng } = require('./raw-flow.js'), fold = require('./fold.js');
const [before, after, rounds = 3] = process.argv.slice(2), WORSE = 1.3, LEAST = 60; // 30%가 넘고 0.06초가 넘게 느려져야 알린다
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const serve = root => new Promise(ok => { const s = http.createServer((q, r) => { const f = path.join(root, path.normalize('/' + decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
  if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(0, '127.0.0.1', () => ok(s)); });
const median = l => [...l].sort((a, b) => a - b)[l.length >> 1];

(async () => {
  const servers = [await serve(before), await serve(after)], out = [{}, {}], raw = dng(3000, 2000, 1); let jpg;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (let i = 0; i <= rounds; i++) for (const w of i % 2 ? [1, 0] : [0, 1]) { // 번갈아 먼저 잰다. 첫 바퀴는 몸풀기라 버린다
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true }), page = await context.newPage(); page.setDefaultTimeout(90000);
      const time = async (k, f) => { const t = performance.now(); await f(); if (i) (out[w][k] ??= []).push(performance.now() - t); };
      const shown = n => page.waitForFunction(n => (n ? document.getElementById('fileName').textContent === n : document.getElementById('fileName').textContent) && !document.body.classList.contains('wait') && !/준비|여는 중|현상/.test(document.getElementById('msg').textContent), n, { polling: 20 });
      await time('앱 화면 켜기', async () => { await page.goto(`http://127.0.0.1:${servers[w].address().port}/`); await shown(); });
      jpg ??= Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 4000; c.height = 3000; for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${i * 7 % 360} 60% ${20 + i % 60}%)`; x.fillRect(i * 131 % 4000, i * 97 % 3000, 300, 200); } return c.toDataURL('image/jpeg', .9).split(',')[1]; }), 'base64');
      await time('JPG 열기 (1200만 화소)', async () => { await page.setInputFiles('#file', { name: '큰.jpg', mimeType: 'image/jpeg', buffer: jpg }); await shown('큰.jpg'); });
      await fold.only(page, 'basic');
      await time('막대 10번 움직이기', () => page.evaluate(async () => { const e = document.getElementById('expN'); for (let i = 1; i <= 10; i++) { e.value = i / 5; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); await new Promise(requestAnimationFrame); await new Promise(ok => setTimeout(ok)); } }));
      await page.waitForTimeout(500);
      await time('내보내기 (1200만 화소)', async () => { await page.click('#save'); await Promise.all([page.waitForEvent('download'), page.click('#saveGo')]); });
      await page.click('#saveCancel');
      await time('RAW 열기 (600만 화소)', async () => { await page.setInputFiles('#file', { name: '하나.dng', mimeType: 'application/octet-stream', buffer: raw }); await shown('하나.dng'); });
      await context.close();
    }
  } finally { await browser.close(); for (const s of servers) { s.close(); s.closeAllConnections(); } }
  let slow = 0;
  for (const k of Object.keys(out[1])) {
    const a = median(out[0][k]), b = median(out[1][k]), bad = b > a * WORSE && b - a > LEAST; slow += bad;
    console.log(`성능 ${k}: 앞 ${(a / 1000).toFixed(2)}초, 새 ${(b / 1000).toFixed(2)}초 (${b >= a ? '+' : ''}${Math.round((b / a - 1) * 100)}%)${bad ? ' 느려짐' : ''}`);
  }
  if (slow) { console.error(`Error: ${slow}가지가 30% 넘게 느려졌어요`); process.exit(1); }
  console.log('성능 확인 완료');
})().catch(e => { console.error(e); process.exit(1); });

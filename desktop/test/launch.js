// 설치된 앱(PHOTOJAM_EXE)이 켜지는 시간, 사진 넘기는 시간, 메모리를 잰다. before로 앞 버전을 재 두고 after로 비교한다.
//   node desktop/test/launch.js before|after
const { _electron } = require('playwright-core'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { dng } = require('./raw-flow.js');
const keep = path.join(os.tmpdir(), 'photojam-launch.json'), after = process.argv[2] === 'after', LINUX = process.platform === 'linux';
const NAMES = ['1.jpg', '2.dng', '3.jpg', '4.dng', '5.jpg', '6.dng'], median = l => [...l].sort((a, b) => a - b)[l.length >> 1];
// 이름: [단위, 몇 배부터, 적어도 얼마나 나빠져야 알릴지]. 두 버전을 잇달아 재므로 번갈아 재는 perf.js보다 느슨하게 본다
const RULES = { '앱 켜기': ['초', 1.5, 1], '사진 넘기기 (JPG와 RAW 섞어서)': ['초', 1.5, .3], '메모리': ['MB', 1.3, 150] };

async function open() {
  const args = ['--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(LINUX ? ['--no-sandbox'] : [])], exe = process.env.PHOTOJAM_EXE;
  const app = await _electron.launch(exe ? { executablePath: exe, args } : { executablePath: require('electron'), args: [path.join(__dirname, '..'), ...args] }), page = await app.firstWindow(); page.setDefaultTimeout(120000);
  await page.waitForFunction(() => document.getElementById('fileName')?.textContent && !document.getElementById('msg').textContent, null, { polling: 50 }); return { app, page };
}
const shown = (page, name) => page.waitForFunction(n => document.getElementById('fileName').textContent === n && !document.body.classList.contains('wait') && !/여는 중|현상/.test(document.getElementById('msg').textContent), name, { polling: 20 });

// 앞 버전은 켜 두는 동안 새 버전을 받아 두었다가 닫힐 때 설치한다. 재는 동안에는 업데이트를 찾지 못하게 하고, 끝나면 되돌린다
const feed = process.env.PHOTOJAM_EXE && path.join(path.dirname(process.env.PHOTOJAM_EXE), 'resources', 'app-update.yml'), real = feed && fs.readFileSync(feed);
if (feed) { fs.writeFileSync(feed, 'provider: generic\nurl: http://127.0.0.1:9\nupdaterCacheDirName: photojam-desktop-updater\n'); process.on('exit', () => fs.writeFileSync(feed, real)); }

(async () => {
  const starts = [], turns = [], now = {};
  for (let i = 0; i < 6; i++) { const t = performance.now(), { app } = await open(); if (i) starts.push((performance.now() - t) / 1000); await app.close(); } // 첫 번은 디스크에서 처음 읽느라 느려서 뺀다
  now['앱 켜기'] = median(starts);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-pic-')), { app, page } = await open();
  try {
    for (const f of NAMES) if (f.endsWith('dng')) fs.writeFileSync(path.join(dir, f), dng(3000, 2000, +f[0])); else fs.copyFileSync(path.join(__dirname, '../../web/sample.jpg'), path.join(dir, f));
    await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }); }, dir);
    if (!await page.isVisible('#addPc')) await page.click('#libBtn'); await page.click('#addPc'); await page.waitForFunction(() => document.getElementById('gridInfo').textContent.includes('6장')); await page.selectOption('#gridSort', 'name');
    await page.dblclick('#grid button[title*="/1.jpg"]'); await shown(page, '1.jpg'); await page.click('#fileName');
    for (const f of [...NAMES.slice(1), ...NAMES.slice(0, -1).reverse()]) { const t = performance.now(); await page.keyboard.press('ArrowRight'.replace('Right', turns.length < 5 ? 'Right' : 'Left')); await shown(page, f); turns.push((performance.now() - t) / 1000); }
    now['사진 넘기기 (JPG와 RAW 섞어서)'] = turns.reduce((a, b) => a + b) / turns.length;
    await page.waitForTimeout(3000); now['메모리'] = await app.evaluate(({ app }) => app.getAppMetrics().reduce((n, p) => n + p.memory.workingSetSize, 0) / 1024);
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  const was = after && fs.existsSync(keep) ? JSON.parse(fs.readFileSync(keep)) : null, slow = [];
  if (!after) fs.writeFileSync(keep, JSON.stringify(now));
  for (const [k, [unit, times, least]] of Object.entries(RULES)) {
    const n = v => v.toFixed(unit === '초' ? 2 : 0) + unit, bad = was && now[k] > was[k] * times && now[k] - was[k] > least; if (bad) slow.push(k);
    console.log(`성능 윈도우 ${k}: ` + (was ? `앞 ${n(was[k])}, 새 ${n(now[k])} (${now[k] >= was[k] ? '+' : ''}${Math.round((now[k] / was[k] - 1) * 100)}%)${bad ? ' 느려짐' : ''}` : `${after ? '새' : '앞'} ${n(now[k])}`));
  }
  if (slow.length) throw new Error('앞 버전보다 나빠졌어요: ' + slow.join(', '));
})().catch(e => { console.error(e); process.exit(1); });

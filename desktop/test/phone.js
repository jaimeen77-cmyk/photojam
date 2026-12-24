// 휴대폰 화면 크기의 크롬에서 안드로이드 앱의 화면(www/)과 통신 코드(NasHttp.java)를 함께 확인한다. 자바 17 이상과 크롬이 필요하다.
// 갤러리 저장과 Android Keystore처럼 진짜 안드로이드가 필요한 부분은 흉내만 낸다(그 부분은 android.js가 확인).
const { chromium } = require('playwright-core'), { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), readline = require('node:readline');
const { nasFlow } = require('./nas-flow.js'), { phoneLibrary } = require('./library-flow.js'), { touchMoves } = require('./move-flow.js'), masks = require('./mask-flow.js'), tone = require('./tone-flow.js'), retouch = require('./retouch-flow.js'), raw = require('./raw-flow.js'), settings = require('./settings-flow.js'), slider = require('./slider-flow.js'), presets = require('./preset-flow.js'), tabs = require('./tab-flow.js'), panel = require('./panel-flow.js'), person = require('./person-flow.js'), applied = require('./applied-flow.js'), compare = require('./compare-flow.js'), compose = require('./compose-flow.js'), split = require('./split-flow.js');
const ROOT = path.join(__dirname, '../..'), WWW = path.join(ROOT, 'www');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), cache = path.join(tmp, 'cache'), classes = path.join(tmp, 'classes'); fs.mkdirSync(cache);
  execFileSync('javac', ['-encoding', 'UTF-8', '-d', classes, path.join(ROOT, 'android/app/src/main/java/kr/photojam/app/NasHttp.java'), path.join(__dirname, 'NasHost.java')], { stdio: 'pipe' });
  const java = spawn('java', ['-cp', classes, 'kr.photojam.app.NasHost', cache], { stdio: ['pipe', 'pipe', 'inherit'] }), wait = new Map(), sent = []; let n = 0;
  readline.createInterface({ input: java.stdout }).on('line', l => { const f = l.split('\t'); wait.get(f[0])?.(f.slice(1)); });
  const b64 = (s, enc = 'latin1') => s == null ? '-' : Buffer.from(s, enc).toString('base64');
  const calls = {
    async send(o) {
      const id = String(++n), h = Object.entries(o.headers || {}).map(([k, v]) => k + ':' + v).join('\n');
      java.stdin.write([id, b64(o.pin), b64(o.method), b64(o.url), b64(h), o.head ?? '-', b64(o.file), o.tail ?? '-', o.cut ? b64(String(o.cut)) : '-'].join('\t') + '\n');
      const r = await new Promise(ok => wait.set(id, ok)); if (r[0] === 'fail') return { reject: { code: r[1], data: { fingerprint: r[2] || undefined } } };
      return { status: +r[1], type: r[2], location: r[3] || undefined, ...(r[4] ? { file: r[4] } : { data: r[5] }) };
    },
    stage(o) { const f = o.file || 'put' + ++n; fs.appendFileSync(path.join(cache, f), Buffer.from(o.data, 'base64')); return { file: f }; },
    discard(o) { fs.rmSync(path.join(cache, o.file), { force: true }); return {}; },
    share(o) { sent.push(o.text); return {}; },
    seal: o => ({ sealed: Buffer.from(o.text).reverse().toString('hex') }), unseal: o => ({ text: Buffer.from(o.sealed, 'hex').reverse().toString() }),
  };
  // FoldersPlugin.java 흉내: /primary 아래의 폴더
  const store = path.join(tmp, 'store'), real = p => { assert.ok(!p.includes('..')); return path.join(store, p); }, photo = path.join(ROOT, 'web/sample.jpg'); fs.mkdirSync(real('primary/DCIM/바다'), { recursive: true }); fs.copyFileSync(photo, real('primary/DCIM/바다/섬.jpg'));
  const disk = {
    pick: () => ({ tree: 'content://tree', dir: 'primary/DCIM' }),
    drop: o => { assert.equal(o.tree, 'content://tree'); return {}; },
    scan: o => ({ list: fs.readdirSync(real(o.path), { withFileTypes: true }).map(e => { const s = fs.statSync(path.join(real(o.path), e.name)); return { path: o.path + '/' + e.name, name: e.name, dir: e.isDirectory(), size: s.size, time: s.mtimeMs / 1000 }; }) }),
    media: o => ({ uri: o.path.endsWith('등록 안 됨.jpg') ? '' : 'content://media/' + o.path }), exists: o => ({ yes: fs.existsSync(real(o.path)) }), erase: o => { fs.unlinkSync(real(o.path)); return {}; },
    trash: o => { if (!disk.allow) return { ok: false }; for (const u of o.uris) { const f = real(u.slice(16)), t = f + '.trashed'; o.on ? fs.renameSync(f, t) : fs.renameSync(t, f); } return { ok: true }; },
    thumb: () => ({ data: fs.readFileSync(photo).toString('base64') }),
    part: o => { const b = fs.readFileSync(real(o.path)); return { data: b.subarray(o.at, o.at + o.n).toString('base64') }; },
    open: o => { const f = 'open' + ++n; fs.copyFileSync(real(o.path), path.join(cache, f)); return { file: f }; },
    save: o => { const p = o.path + '/' + o.name; fs.copyFileSync(path.join(cache, o.file), real(p), fs.constants.COPYFILE_EXCL); return { path: p }; },
  };
  const web = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = p.startsWith('/cache/') ? path.join(cache, path.basename(p)) : path.join(WWW, p === '/' ? 'index.html' : p);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(ok => web.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error(e)); page.on('console', m => console.log('화면:', m.text()));
    await page.exposeFunction('nativeCall', (plugin, m, o) => { assert.ok(['Nas', 'Folders'].includes(plugin), plugin); return (plugin === 'Nas' ? calls : disk)[m](o); });
    await page.addInitScript(() => { self.Capacitor = { isNativePlatform: () => true, convertFileSrc: f => '/cache/' + f, addListener: (p, e, f) => { (self.listeners ??= {})[p + '.' + e] = f; },
      nativePromise: async (p, m, o) => { const r = await nativeCall(p, m, o); if (r.reject) throw Object.assign(new Error(r.reject.code), r.reject); return r; } }; });
    await page.goto(`http://127.0.0.1:${web.address().port}/`); await page.waitForFunction(() => document.getElementById('fileName').textContent && !document.getElementById('msg').textContent, null, { timeout: 60000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360 && document.getElementById('save').getBoundingClientRect().right <= 360), '위쪽 단추가 화면을 넘지 않는다');
    assert.ok(await page.isVisible('#lib'), '처음 켜면 폴더창이 보인다'); assert.ok(await page.evaluate(() => { const b = document.getElementById('update'); b.hidden = false; const c = b.querySelector('.main'), r = c.getBoundingClientRect(), ok = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === c; b.hidden = true; return ok; }), '폴더창이 업데이트 단추를 가리지 않는다'); await page.evaluate(() => Promise.all(document.getElementById('lib').getAnimations().map(a => a.finished))); if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '0-처음.png') }); await page.mouse.click(350, 400); await page.waitForSelector('#lib', { state: 'hidden', timeout: 5000 });
    await panel.phone(page); await slider.phone(page); await tone.phone(page); await retouch.phone(page); await presets.phone(page); await masks.phone(page); await page.click('#maskList button:text-is("삭제")'); await tabs.phone(page); await applied.phone(page); await compare.phone(page); await compose.phone(page); await person.phone(page); await page.tap('#tabs [data-t=edit]'); await split.edit(page);
    await raw.phone(page); await settings.phone(page);
    await nasFlow(page, tmp, { library: async s => { const shot = async k => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') }); await phoneLibrary(page, shot, go => go(), async p => fs.statSync(real('primary/DCIM/' + p)).size, async (go, yes) => { disk.allow = yes; await go(); }); await touchMoves(page, s, shot); }, stored: async () => { const text = await page.evaluate(() => localStorage.getItem('photojam-nas')); return { text, must: true, secret: JSON.parse(text).secret }; } });
    assert.ok(/\/sharing\//.test(sent[0]), '링크를 다른 앱으로 보낸다');
    if (process.env.PHOTOJAM_SHOTS) { await page.setViewportSize({ width: 800, height: 360 }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '43-가로.png') }); }
    assert.deepEqual(fs.readdirSync(cache), [], '임시 파일이 남지 않는다');
    console.log('휴대폰 화면 확인 완료');
  } finally { await browser.close(); java.kill(); web.close(); web.closeAllConnections(); }
})().catch(e => { console.error(e); process.exit(1); });

// 앱을 진짜 쓰는 것처럼 띄운다. app.js(사람처럼 눌러 보기)와 speed.js(속도 재기)가 함께 쓴다.
// phone: APK의 화면을 휴대폰 크기의 크롬에서. nas: 패키지의 화면을 가짜 시놀로지에서. pc: 윈도우 앱의 코드를 리눅스의 일렉트론에서.
// ask({kind, title, many}): 앱이 운영체제에 파일이나 폴더, 허락을 물을 때 부른다. 고른 경로의 목록이나 null을 돌려준다.
const fs = require('node:fs'), path = require('node:path'), { createRequire } = require('node:module');
const ROOT = path.join(__dirname, '..'), need = createRequire(path.join(ROOT, 'desktop/package.json')), { chromium, _electron } = need('playwright-core');
const { build } = require('./builds.js'), GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], LOGIN = { account: '마리', password: 'photo1234' };
const walk = (d, at = '') => fs.readdirSync(path.join(d, at), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d, path.join(at, e.name)) : [path.join(at, e.name)]);

// home: 이 앱이 쓸 폴더, photos: 시험용 사진
async function stand({ kind, version, home, photos, ask, exe }) {
  if (process.platform === 'linux') process.env.LC_ALL = 'C.UTF-8'; // 크롬과 자바가 한글 이름의 파일을 읽게 한다
  const errors = [], watch = page => { page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push('오류: ' + e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type())) /GL Driver Message/.test(m.text()) || errors.push(m.type() + ': ' + m.text()); }); page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); }); };
  const env = process.env, notes = [], code = exe ? '' : build(kind, version), born = Date.now(); // born: 화면을 만드는 시간은 앱을 켜는 시간이 아니다
  const chrome = () => chromium.launch({ env, executablePath: process.env.CHROME || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined), args: ['--no-sandbox', ...GL] });
  const files = page => page.on('filechooser', async c => { const l = await ask({ kind: 'file', title: '파일 고르기', many: c.isMultiple() }); if (l) await c.setFiles(l).catch(e => errors.push('파일 고르기: ' + e.message)); });
  fs.mkdirSync(home, { recursive: true });

  if (kind === 'pc') {
    const data = path.join(home, 'data'), pics = path.join(home, '사진'); if (!fs.existsSync(pics)) fs.cpSync(photos, pics, { recursive: true });
    const start = async () => {
      const args = ['--user-data-dir=' + data, ...GL, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], app = await _electron.launch(exe ? { executablePath: exe, args, env } : { executablePath: need('electron'), args: [code, ...args], env });
      const page = await app.firstWindow(); watch(page);
      await app.evaluate(({ app, dialog, shell }, pics) => { app.setPath('pictures', pics); shell.showItemInFolder = p => { global.asks.push({ kind: 'told', title: '탐색기가 열려 이 파일을 보여 줌: ' + p }); }; shell.openExternal = async u => { global.asks.push({ kind: 'told', title: '브라우저가 열림: ' + u }); };
        global.asks = []; global.n = 0; global.wait = {}; dialog.showOpenDialog = (w, o) => new Promise(ok => { const id = ++global.n; global.wait[id] = ok; global.asks.push({ id, kind: o.properties.includes('openDirectory') ? 'folder' : 'file', title: o.title, many: o.properties.includes('multiSelections') }); }); }, pics);
      const poll = setInterval(async () => { for (const a of await app.evaluate(() => global.asks.splice(0)).catch(() => [])) { if (a.kind === 'told') { notes.push(a.title); continue; }
        const l = await ask(a); await app.evaluate((_, [id, l]) => { global.wait[id]({ canceled: !l, filePaths: l || [] }); delete global.wait[id]; }, [a.id, l]).catch(() => {}); } }, 200);
      return { app, page, poll };
    };
    let now = await start(); const stop = async () => { clearInterval(now.poll); await now.app.close(); };
    return { get page() { return now.page; }, get app() { return now.app; }, born, errors, notes, scale: 1, place: pics, saved: () => walk(pics).filter(f => !fs.existsSync(path.join(photos, f))).map(f => path.join(pics, f)),
      restart: async () => { await stop(); now = await start(); }, close: stop };
  }

  const nasPhotos = Object.fromEntries(walk(photos).map(f => [f.startsWith('여행') ? '/photo/여행 2026/' + path.basename(f) : '/photo/' + f.split(path.sep).join('/'), fs.readFileSync(path.join(photos, f))])), { fakeNas, SITE } = require('../desktop/test/fake-nas.js');
  const nas = await fakeNas({ photo: fs.readFileSync(path.join(ROOT, 'web/sample.jpg')), own: nasPhotos, site: kind === 'nas' ? code : undefined }); Object.assign(nas.state, LOGIN);
  for (const f of Object.keys(nasPhotos)) for (let d = path.posix.dirname(f); d !== '/'; d = path.posix.dirname(d)) nas.state.dirs.add(d);
  const down = path.join(home, '받은 파일'); fs.mkdirSync(down, { recursive: true });
  // 앱이 시놀로지에 새로 넣은 사진은 받은 파일 폴더에 꺼내 볼 수 있게 한다
  const onNas = () => [...nas.state.files].filter(([p, b]) => nasPhotos[p] !== b).map(([p, b]) => { const f = path.join(down, '시놀로지' + p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return f; });
  const browser = await chrome(); let host, url, context;
  if (kind === 'nas') {
    url = nas.url + SITE + 'index.html'; context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true, locale: 'ko-KR' });
    // 새 버전 알림은 시험하는 버전이 최신인 것으로 둔다
    await context.route('https://raw.githubusercontent.com/**', r => r.abort());
    // 크롬의 폴더 고르기 창은 시험에서 누를 수 없어, 고른 폴더를 브라우저 안의 저장소에 옮겨 담아 돌려준다. 앱이 저장한 파일은 원래 폴더가 아니라 거기에 생긴다
    await context.exposeFunction('photojamPick', async () => { const l = await ask({ kind: 'folder', title: '폴더 고르기' }); return l && { name: path.basename(l[0]), files: walk(l[0]).map(f => ({ at: f.split(path.sep), b: fs.readFileSync(path.join(l[0], f)).toString('base64') })) }; });
    await context.addInitScript(() => { if (!self.isSecureContext) return; FileSystemHandle.prototype.queryPermission ??= async () => 'granted'; FileSystemHandle.prototype.requestPermission ??= async () => 'granted';
      self.showDirectoryPicker = async () => { const p = await photojamPick(); if (!p) throw new DOMException('취소', 'AbortError'); const top = await (await navigator.storage.getDirectory()).getDirectoryHandle(p.name, { create: true });
        for (const { at, b } of p.files) { let d = top; for (const n of at.slice(0, -1)) d = await d.getDirectoryHandle(n, { create: true }); const w = await (await d.getFileHandle(at.at(-1), { create: true })).createWritable(); await w.write(await (await fetch('data:;base64,' + b)).blob()); await w.close(); } return top; }; });
  } else {
    const gallery = path.join(home, '갤러리/포토잼'), jobs = new Map(); let n = 0; fs.mkdirSync(gallery, { recursive: true });
    // PhotoSaverPlugin.java와 UpdaterPlugin.java 흉내
    const PhotoSaver = { begin: o => { let f = path.join(gallery, o.name); const { dir, name, ext } = path.parse(f); for (let i = 1; fs.existsSync(f); i++) f = path.join(dir, `${name} (${i})${ext}`); fs.writeFileSync(f, ''); jobs.set(String(++n), f); return { id: String(n) }; }, append: o => { fs.appendFileSync(jobs.get(o.id), Buffer.from(o.data, 'base64')); return {}; }, finish: () => ({}), cancel: o => { fs.rmSync(jobs.get(o.id), { force: true }); return {}; } };
    const { phoneHost } = require('../desktop/test/phone-host.js'), tmp = path.join(home, 'phone'); fs.mkdirSync(tmp); host = await phoneHost(tmp, code, { PhotoSaver, Updater: { check: () => ({}) }, App: { minimizeApp: () => { notes.push('앱이 뒤로 물러나고 휴대폰의 첫 화면이 나옴'); return {}; } } });
    fs.cpSync(photos, host.real('primary/DCIM'), { recursive: true }); url = host.url;
    const { trash } = host.disk; Object.assign(host.disk, {
      pick: async () => { const l = await ask({ kind: 'folder', title: '안드로이드의 폴더 고르기' }); return l ? { tree: 'content://tree', dir: 'primary/DCIM' + (path.basename(l[0]) === 'DCIM' ? '' : '/' + path.relative(host.real('primary/DCIM'), l[0]).split(path.sep).join('/')) } : {}; },
      trash: async o => { host.disk.allow = !!await ask({ kind: 'allow', title: o.on ? `안드로이드가 묻는다: 사진 ${o.uris.length}장을 휴지통으로 옮길까요?` : `안드로이드가 묻는다: 사진 ${o.uris.length}장을 휴지통에서 꺼낼까요?` }); return trash(o); },
      thumb: o => { if (!/\.jpe?g$/i.test(o.path)) return { reject: { code: 'folder-thumb' } }; return { data: fs.readFileSync(host.real(o.path)).toString('base64') }; } });
    context = await browser.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1.75, hasTouch: true, isMobile: true, acceptDownloads: true, locale: 'ko-KR', userAgent: 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36' });
  }
  const start = async () => { const page = await context.newPage(); watch(page); files(page); page.on('download', async d => { const f = path.join(down, d.suggestedFilename()); await d.saveAs(f).catch(e => errors.push(e.message)); notes.push('브라우저가 파일을 받음: ' + d.suggestedFilename()); }); if (host) await host.attach(page); await page.goto(url); return page; };
  let page = await start();
  return { get page() { return page; }, born, errors, notes, scale: kind === 'phone' ? 1.75 : 1, nas, login: { ...LOGIN, url: nas.url }, place: host ? host.real('primary/DCIM') : photos,
    saved: () => [...walk(home).map(f => path.join(home, f)).filter(f => /갤러리|받은 파일|store/.test(f) && !f.includes('시놀로지/') && !(host && fs.existsSync(path.join(photos, path.relative(host.real('primary/DCIM'), f))))), ...onNas()],
    restart: async () => { await page.close(); page = await start(); }, back: () => page.evaluate(() => self.listeners?.['App.backButton']?.({ canGoBack: false })),
    close: async () => { await browser.close(); host?.close(); nas.close(); } };
}
module.exports = { stand };

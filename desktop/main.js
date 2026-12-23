// 포토잼 PC 앱: web/ 화면을 창에 띄우고 파일 열기와 폴더 저장을 맡는다
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, net, protocol, safeStorage, session, shell } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { saveNew } = require('./files.js'), { Nas, NasError, parseAddress } = require('./synology.js');

const WWW = path.join(__dirname, 'www'), ORIGIN = 'app://photojam';
const RAW = ['arw', 'rw2', 'dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'sr2', 'srf', 'raf', 'orf', 'pef', 'srw', 'x3f', '3fr', 'iiq', 'rwl', 'erf', 'mrw'];
const PHOTO = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp', 'gif'];
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'";
let win, saved;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/* 설정: 마지막으로 연 폴더, 저장 폴더 */
const cfgFile = () => path.join(app.getPath('userData'), 'settings.json');
let cfg = {};
const loadCfg = () => { try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) || {}; } catch { cfg = {}; } };
const setCfg = o => { Object.assign(cfg, o); try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); } catch (e) { console.error(e); } };
const folder = () => cfg.saveDir || path.join(app.getPath('pictures'), '포토잼');

const readPhoto = async p => ({ name: path.basename(p), data: await fs.promises.readFile(p) });
const photoArg = argv => argv.slice(1).find(a => !a.startsWith('-') && [...RAW, ...PHOTO].includes(path.extname(a).slice(1).toLowerCase()) && fs.existsSync(a));

function handle(name, fn) {
  ipcMain.handle(name, (e, ...a) => { if (!e.senderFrame?.url.startsWith(ORIGIN + '/')) throw new Error('denied'); return fn(...a); });
}
handle('open', async () => {
  const r = await dialog.showOpenDialog(win, { title: '사진 열기', defaultPath: cfg.openDir, properties: ['openFile'],
    filters: [{ name: '사진과 RAW', extensions: [...PHOTO, ...RAW] }, { name: '모든 파일', extensions: ['*'] }] });
  if (r.canceled) return null;
  setCfg({ openDir: path.dirname(r.filePaths[0]) });
  return readPhoto(r.filePaths[0]);
});
handle('folder', folder);
handle('choose-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: '저장할 폴더 고르기', defaultPath: folder(), properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled) setCfg({ saveDir: r.filePaths[0] });
  return folder();
});
handle('save', async (name, data) => { saved = await saveNew(folder(), name, Buffer.from(data)); return path.basename(saved); });
handle('reveal', () => { if (saved) shell.showItemInFolder(saved); });

/* 시놀로지. 비밀번호와 세션은 화면에 넘기지 않고, 저장할 때는 윈도우 계정으로 암호화한다 */
let nas = null;
const canKeep = () => { try { return safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'); } catch { return false; } };
const seal = v => safeStorage.encryptString(JSON.stringify(v)).toString('base64');
const unseal = v => { try { return JSON.parse(safeStorage.decryptString(Buffer.from(v, 'base64'))); } catch { return null; } };
const nasInfo = () => { const n = cfg.nas || {}; return { address: n.address || '', account: n.account || '', dir: n.dir || '', target: n.target || 'pc', ready: !!(nas || n.secret), canKeep: canKeep() }; };
const setNas = o => setCfg({ nas: { ...cfg.nas, ...o } });
function keepNas(n) { if (canKeep()) setNas({ secret: seal({ password: n.auth.password, deviceId: n.auth.deviceId }) }); }
function getNas() {
  if (nas) return nas;
  const n = cfg.nas || {}, s = n.secret && canKeep() && unseal(n.secret); if (!s?.password) throw new NasError('signed-out');
  const c = new Nas({ address: n.address, account: n.account, pin: n.pin, ...s }, () => keepNas(c));
  return nas = c;
}
// 오류의 종류가 화면까지 전해지도록 던지지 않고 값으로 돌려준다
function nasHandle(name, fn) {
  handle('nas-' + name, async (...a) => {
    try { return { ok: await fn(...a) }; }
    catch (e) {
      if (!(e instanceof NasError)) { console.error(e); return { error: { code: 'unknown' } }; }
      // 저장된 비밀번호가 더는 맞지 않으면 계속 시도하다 계정이 잠기지 않게 잊는다
      if (e.code === 'auth' && name !== 'login') { nas?.close(); nas = null; setNas({ secret: undefined }); }
      return { error: { code: e.code, auth: e.auth, status: e.status, fingerprint: e.fingerprint, changed: e.changed } };
    }
  });
}
nasHandle('info', nasInfo);
nasHandle('login', async o => {
  const address = parseAddress(o.address), old = cfg.nas || {}, same = old.address === address && old.account === o.account;
  const saved = same && old.secret && canKeep() ? unseal(old.secret) : null;
  const c = new Nas({ address, account: String(o.account), password: String(o.password), deviceId: saved?.deviceId, pin: o.trust || (old.address === address ? old.pin : undefined) });
  try { await c.login(o.otp ? String(o.otp) : ''); } catch (e) { c.close(); throw e; }
  const prev = nas; nas = c; prev?.logout();
  setNas({ address, account: c.auth.account, pin: c.auth.pin, secret: undefined, ...(!same && { dir: '', target: 'pc' }) });
  if (o.keep) { keepNas(c); c.onDevice = () => keepNas(c); }
  return nasInfo();
});
nasHandle('logout', async () => { const c = nas; nas = null; setCfg({ nas: { address: cfg.nas?.address, account: cfg.nas?.account, pin: cfg.nas?.pin } }); await c?.logout(); return nasInfo(); });
nasHandle('spaces', () => getNas().spaces());
nasHandle('browse', (space, id, offset) => getNas().browse(space, id, offset));
nasHandle('thumb', ref => getNas().thumb(ref));
nasHandle('open', async (ref, name) => {
  let last = 0; const data = await getNas().download(ref, (got, total) => { const t = Date.now(); if (t - last > 150) { last = t; win?.webContents.send('nas-progress', got, total); } });
  return { name: path.basename(String(name)), data };
});
nasHandle('folders', dir => getNas().files(dir, 0, 0).then(r => r.folders));
nasHandle('mkdir', (parent, name) => getNas().mkdir(parent, name));
nasHandle('target', (target, dir) => { setNas({ target: target === 'nas' ? 'nas' : 'pc', ...(dir && { dir: String(dir) }) }); return nasInfo(); });
nasHandle('save', (name, data) => { if (!cfg.nas?.dir) throw new NasError('no-dir'); return getNas().save(cfg.nas.dir, name, Buffer.from(data)); });

/* 업데이트: 공개 저장소의 최신 릴리스를 확인해 미리 받아 두고, 앱을 닫을 때 설치한다 */
let updated = '';
function watchUpdates() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.on('error', e => console.error('업데이트 실패:', e.message));
  autoUpdater.on('update-downloaded', i => { updated = i.version; win?.webContents.send('update-ready', updated); });
  const check = () => { if (!updated) autoUpdater.checkForUpdates().catch(() => {}); };
  check(); setInterval(check, 6 * 3600e3);
}
handle('update-ready', () => updated);
handle('update-install', () => { if (updated) require('electron-updater').autoUpdater.quitAndInstall(true, true); });

handle('start-file', () => { const p = photoArg(process.argv); return p ? readPhoto(p) : null; });

function createWindow() {
  const b = cfg.bounds || {};
  win = new BrowserWindow({ width: b.width || 1400, height: b.height || 900, minWidth: 760, minHeight: 560, show: false,
    title: '포토잼', backgroundColor: '#1b1b1c', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false, sandbox: true, contextIsolation: true } });
  if (cfg.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => setCfg({ bounds: win.getNormalBounds(), max: win.isMaximized() }));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadURL(ORIGIN + '/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', async (_, argv) => {
    if (!win) return; if (win.isMinimized()) win.restore(); win.focus();
    const p = photoArg(argv); if (p) try { win.webContents.send('file', await readPhoto(p)); } catch (e) { console.error(e); }
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    loadCfg(); nativeTheme.themeSource = 'dark'; Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
    protocol.handle('app', async req => {
      const p = path.normalize(path.join(WWW, decodeURIComponent(new URL(req.url).pathname)));
      if (!p.startsWith(WWW + path.sep)) return new Response('', { status: 403 });
      try { const r = await net.fetch(pathToFileURL(p).href); const h = new Headers(r.headers); h.set('Content-Security-Policy', CSP); return new Response(r.body, { status: r.status, headers: h }); }
      catch { return new Response('', { status: 404 }); }
    });
    createWindow();
    watchUpdates();
  });
}

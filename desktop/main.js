// 포토잼 PC 앱: web/ 화면을 창에 띄우고 파일 열기와 폴더 저장을 맡는다
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeImage, nativeTheme, net, protocol, safeStorage, session, shell } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { saveNew } = require('./files.js'), local = require('./local.js'), profiles = require('./profiles.js'), { nasService, transport } = require('./synology.js'), { mapUrl } = require('./www/map-link.js');

const WWW = path.join(__dirname, 'www'), ORIGIN = 'app://photojam';
const RAW = ['arw', 'rw2', 'dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'sr2', 'srf', 'raf', 'orf', 'pef', 'srw', 'x3f', '3fr', 'iiq', 'rwl', 'erf', 'mrw'];
const PHOTO = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp', 'gif'];
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'";
let win, saved;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// AI 계산에 여러 코어를 쓰려면 필요하다. COOP, COEP 헤더로도 되지만 첫 화면을 다른 프로세스로 옮겨서, 윈도우 시험에서 앱이 시작 도중 멈출 때가 있었다
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer');

/* 설정: 마지막으로 연 폴더, 저장 폴더 */
const cfgFile = () => path.join(app.getPath('userData'), 'settings.json');
let cfg = {};
const loadCfg = () => { try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) || {}; } catch { cfg = {}; } };
const setCfg = o => { Object.assign(cfg, o); try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); } catch (e) { console.error(e); } };
// 그래픽 프로세서가 둘인 PC에서 어느 쪽을 쓸지. 앱이 켜지기 전에만 정할 수 있어서, 바꾸면 다시 시작해야 한다. 자동은 윈도우가 고른다
loadCfg();
if (cfg.gpu === 'high') app.commandLine.appendSwitch('force_high_performance_gpu'); else if (cfg.gpu === 'low') app.commandLine.appendSwitch('force_low_power_gpu');
const folder = () => cfg.saveDir || path.join(app.getPath('pictures'), '포토잼');

const readPhoto = async p => ({ name: path.basename(p), data: await fs.promises.readFile(p) });
const photoArg = argv => argv.slice(1).find(a => !a.startsWith('-') && [...RAW, ...PHOTO].includes(path.extname(a).slice(1).toLowerCase()) && fs.existsSync(a));

// 탐색기나 "열기"로 연 사진. 그 폴더가 작업 폴더에 없으면 추가하고, 목록의 사진과 같은 모양으로 화면에 넘긴다
async function bring(p) {
  p = path.resolve(p); const s = await fs.promises.stat(p), name = path.basename(p); if (!local.isPhoto(p)) return readPhoto(p);
  const { root, at } = local.home(dirs().map(d => d.dir), p); setLocal(root, at);
  return { item: { name, size: s.size, time: s.mtimeMs / 1000, ref: { path: at + '/' + name, pc: true } }, root, at, dirs: dirs() };
}

function handle(name, fn) {
  ipcMain.handle(name, (e, ...a) => { if (!e.senderFrame?.url.startsWith(ORIGIN + '/')) throw new Error('denied'); return fn(...a); });
}
handle('open', async () => {
  const r = await dialog.showOpenDialog(win, { title: '사진 열기', defaultPath: cfg.openDir, properties: ['openFile'],
    filters: [{ name: '사진과 RAW', extensions: [...PHOTO, ...RAW] }, { name: '모든 파일', extensions: ['*'] }] });
  if (r.canceled) return null;
  setCfg({ openDir: path.dirname(r.filePaths[0]) });
  return bring(r.filePaths[0]);
});
handle('folder', folder);
handle('choose-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: '내보낼 폴더 고르기', defaultPath: folder(), properties: ['openDirectory', 'createDirectory'] });
  if (!r.canceled) setCfg({ saveDir: r.filePaths[0] });
  return folder();
});
handle('save', async (name, data) => { saved = await saveNew(folder(), name, Buffer.from(data)); return path.basename(saved); });
handle('reveal', () => { if (saved) shell.showItemInFolder(saved); });

/* PC에 있는 작업 폴더들. 사용자가 창에서 고른 폴더 안만 다룬다. dir은 마지막으로 보던 작업 폴더이고, on이 false면 시놀로지 작업 폴더를 쓰는 중이다 */
const dirs = () => cfg.local?.dirs || (cfg.local?.dir ? [{ dir: cfg.local.dir, at: cfg.local.at }] : []); // 0.6.0은 하나만 기억했다
const mine = p => local.any(dirs().map(d => d.dir), p);
const localInfo = () => { const l = dirs(), dir = cfg.local?.dir || ''; return { dirs: l, dir, at: l.find(d => d.dir === dir)?.at || dir, on: !!cfg.local?.on, saveDir: !!cfg.saveDir }; };
const setLocal = (dir, at) => { const l = dirs(), d = { dir, at }; setCfg({ local: { dirs: l.some(x => x.dir === dir) ? l.map(x => x.dir === dir ? d : x) : [...l, d], dir, on: true } }); };
handle('local-info', localInfo);
handle('local-pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: '작업 폴더 추가', defaultPath: cfg.local?.dir ? local.real(cfg.local.dir) : app.getPath('pictures'), properties: ['openDirectory'] });
  if (r.canceled) return null;
  const dir = local.show(r.filePaths[0]); setLocal(dir, dirs().find(d => d.dir === dir)?.at || dir); return localInfo();
});
handle('local-at', (dir, at) => { if (!dirs().some(d => d.dir === dir)) throw new Error('denied'); local.within(dir, at); setLocal(dir, String(at)); });
// 목록에서만 뺀다. 폴더와 사진은 건드리지 않는다
handle('local-drop', dir => { const now = cfg.local?.dir === dir; setCfg({ local: { dirs: dirs().filter(d => d.dir !== dir), dir: now ? '' : cfg.local?.dir || '', on: !now && !!cfg.local?.on } }); });
handle('local-on', on => { if (cfg.local) setCfg({ local: { ...cfg.local, on: !!on } }); });
handle('local-scan', dir => local.scan(mine(dir)));
handle('local-thumb', (p, big) => local.thumb(mine(p), nativeImage, big));
handle('local-part', (p, at, n) => local.part(mine(p), at, n));
handle('local-open', p => readPhoto(mine(p)));
handle('local-save', async (name, data, dir) => { saved = await saveNew(mine(dir), name, Buffer.from(data)); return path.basename(saved); });
// 이동과 휴지통. 실패한 까닭이 화면까지 전해지도록 {ok}나 {error}로 돌려준다
const tried = fn => async (...a) => { try { return { ok: await fn(...a) }; } catch (e) { const error = local.why(e); if (error === 'failed') console.error(e); return { error }; } };
let dest = ''; // 창에서 고른 옮길 폴더. 작업 폴더 밖이어도 된다
handle('local-dest', async (n, at) => {
  const r = await dialog.showOpenDialog(win, { title: `${+n}장을 옮길 폴더`, buttonLabel: '여기로 이동', defaultPath: dest ? local.real(dest) : mine(at), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : dest = local.show(r.filePaths[0]);
});
handle('local-move', tried((p, dir) => local.move(mine(p), dest && dir === dest ? local.real(dest) : mine(dir))));
handle('local-put', tried((name, data, dir, time) => local.put(name, Buffer.from(data), mine(dir), time)));
handle('local-trash', tried(p => local.trash(mine(p), shell)));
// 탐색기에서 끌어다 놓은 사진. 경로는 화면이 아니라 preload.js가 놓은 파일에서 알아낸다
const dropped = p => { if (typeof p !== 'string' || !path.isAbsolute(p) || !local.isPhoto(p)) throw new Error('denied'); return path.resolve(p); };
handle('local-take', tried((p, dir) => local.copy(dropped(p), mine(dir))));
handle('local-show', dir => shell.openPath(mine(dir)));

// 사용자가 지도 단추를 눌렀을 때만 연다. 좌표는 그 지도 회사로 넘어간다
handle('map', (site, lat, lon) => { const u = mapUrl(site, lat, lon); if (u) return shell.openExternal(u); });

handle('profiles', model => profiles.find(model));

/* 시놀로지. 비밀번호와 세션은 화면에 넘기지 않고, 저장할 때는 윈도우 계정으로 암호화한다 */
const canKeep = () => { try { return safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'); } catch { return false; } };
const nas = nasService({ load: () => cfg.nas, save: n => setCfg({ nas: n }), canKeep, transport, device: 'PhotoJam PC',
  seal: v => safeStorage.encryptString(JSON.stringify(v)).toString('base64'), unseal: v => JSON.parse(safeStorage.decryptString(Buffer.from(v, 'base64'))),
  onProgress: (got, total) => win?.webContents.send('nas-progress', got, total) });
for (const [name, fn] of Object.entries(nas)) handle('nas-' + name, ['save', 'bring'].includes(name) ? (n, data, ...a) => fn(n, Buffer.from(data), ...a) : fn);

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

handle('gpu', v => { if (['high', 'low', 'auto'].includes(v) && v !== (cfg.gpu || 'auto')) setCfg({ gpu: v }); });
handle('restart', () => { if (updated) return require('electron-updater').autoUpdater.quitAndInstall(true, true); app.relaunch(); app.quit(); }); // 받아 둔 새 버전이 있으면 설치하고 다시 켠다

handle('start-file', () => { const p = photoArg(process.argv); return p ? bring(p) : null; });

function createWindow() {
  const b = cfg.bounds || {};
  win = new BrowserWindow({ width: b.width || 1400, height: b.height || 900, minWidth: 760, minHeight: 560, show: false,
    title: '포토잼', backgroundColor: '#1b1b1c', webPreferences: { preload: path.join(__dirname, 'preload.js'), spellcheck: false, sandbox: true, contextIsolation: true,
      backgroundThrottling: false } }); // 창을 내리거나 다른 창에 가려도 내보내기와 AI 계산이 제 속도로 이어지게 한다. 켜 두면 타이머가 1초, 5분 뒤에는 1분에 한 번만 돈다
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
    const p = photoArg(argv); if (p) try { win.webContents.send('file', await bring(p)); } catch (e) { console.error(e); }
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    nativeTheme.themeSource = 'dark'; Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_, what, cb) => cb(what === 'fullscreen')); // F: 사진만 전체 화면으로
    protocol.handle('app', async req => {
      const p = path.normalize(path.join(WWW, decodeURIComponent(new URL(req.url).pathname)));
      if (!p.startsWith(WWW + path.sep)) return new Response('', { status: 403 });
      try { const r = await net.fetch(pathToFileURL(p).href); const h = new Headers(r.headers); h.set('Content-Security-Policy', CSP);
        return new Response(r.body, { status: r.status, headers: h }); }
      catch { return new Response('', { status: 404 }); }
    });
    createWindow();
    watchUpdates();
  });
}

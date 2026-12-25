// 창을 내리거나 다른 창으로 가려도 내보내기가 느려지지 않는지 잰다. Playwright로 띄우면 창이 가려져도 앱이 모르게 되어서 잴 수 없으므로 Electron으로 바로 띄운다.
//   node desktop/test/background.js
if (!process.versions.electron) {
  const r = require('node:child_process').spawnSync(require('electron'), [...(process.platform === 'linux' ? ['--no-sandbox'] : []), __filename], { stdio: 'inherit' }); if (r.error) console.error(r.error); process.exit(r.status ?? 1);
}
const { app, BrowserWindow } = require('electron'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), out = path.join(tmp, '내보낸 곳'), data = path.join(tmp, 'data'); fs.mkdirSync(out); fs.mkdirSync(data);
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ saveDir: out })); app.setPath('userData', data);
for (const [k, v] of [['use-angle', 'swiftshader'], ['enable-unsafe-swiftshader']]) app.commandLine.appendSwitch(k, v);
const wait = ms => new Promise(r => setTimeout(r, ms)), quit = e => { if (e) console.error(e); app.exit(e ? 1 : 0); };
setTimeout(() => quit(new Error('5분이 지나도 끝나지 않았어요')), 300000);

app.once('browser-window-created', (_, win) => win.once('show', () => run(win).then(() => quit(), quit)));
async function run(win) {
  const page = win.webContents, js = s => page.executeJavaScript(s, true);
  const until = async (s, what) => { for (let i = 0; i < 600; i++) { if (await js(s)) return; await wait(100); } throw new Error('기다리다 멈춤: ' + what); };
  // 큰 사진 한 장을 16조각으로 만드는 시간과, 예시 사진 한 장을 내보내는 시간(초)
  const photo = () => js(`(async () => { const t = performance.now(); for (let i = 0; i < 16; i++) await new Promise(r => setTimeout(r)); return (performance.now() - t) / 1000; })()`);
  const send = async () => { const n = fs.readdirSync(out).length, t = Date.now(); await js(`document.getElementById('saveGo').click()`); await until(`document.getElementById('saveInfo').textContent.includes('내보냈어요') && !document.getElementById('saveGo').disabled`, '내보내기'); assert.equal(fs.readdirSync(out).length, n + 1); return (Date.now() - t) / 1000; };
  const measure = async name => { const r = [await photo(), await send()]; console.log(`${name}: 기다림 16번 ${r[0].toFixed(2)}초, 내보내기 ${r[1].toFixed(2)}초`); return r; };
  await until(`!!document.getElementById('fileName')?.textContent && !document.getElementById('msg').textContent`, '예시 사진'); await js(`document.getElementById('save').click()`);
  await measure('보일 때'); const was = await measure('보일 때 다시');
  const same = (r, name) => assert.ok(r[0] < 3 && r[1] < was[1] * 3 + 2, `${name} 느려지면 안 된다: ${r} (보일 때 ${was})`);
  // 창 관리자가 없는 리눅스 시험 환경에서는 최소화가 안 되어 숨긴다
  const linux = process.platform === 'linux', down = () => linux ? win.hide() : win.minimize(), up = () => linux ? win.show() : win.restore();
  down(); await wait(3000); assert.ok(linux || win.isMinimized()); same(await measure('내렸을 때'), '창을 내려도'); up(); await wait(1000);
  const over = new BrowserWindow({ frame: false, alwaysOnTop: true, backgroundColor: '#333' }); over.setBounds(win.getBounds()); over.maximize(); await wait(5000); same(await measure('가렸을 때'), '다른 창에 가려도');
  // 이 시험이 정말 느려짐을 잡아내는지: 설정을 되돌리면 느려져야 한다. 가림은 기계에 따라 알아채지 못할 수 있어 적기만 한다
  page.setBackgroundThrottling(true); await wait(3000); console.log('설정을 되돌리고 가렸을 때: 기다림 16번', (await photo()).toFixed(2) + '초'); over.destroy();
  down(); await wait(3000); const slow = await photo(); console.log('설정을 되돌리고 내렸을 때: 기다림 16번', slow.toFixed(2) + '초'); assert.ok(slow > 5, '되돌리면 느려져야 시험이 맞다');
  console.log('창을 내려도 내보내기 확인 완료');
}
require('../main.js');

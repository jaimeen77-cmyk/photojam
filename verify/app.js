// 앱을 띄워 두고 사람처럼 한 번씩 누른다. 누를 때마다 화면 그림을 남긴다. 앱을 처음 보는 검증 에이전트(.claude/agents/first-time-user.md)가 쓴다.
//   node verify/app.js open phone|nas|pc 버전|here 새폴더 시험용사진폴더   띄우고, 새폴더 안에 명령 ./app을 만든다
//   새폴더/app help                                                    할 수 있는 일
const { spawn } = require('node:child_process'), fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const HELP = `그림의 왼쪽 위가 0 0이고, 자리는 그림의 픽셀로 적는다. 명령마다 새 그림이 남는다.
  ./app look                          지금 화면
  ./app tap X Y                       누르기            ./app double X Y      두 번 누르기
  ./app hold X Y                      길게 누르기        ./app hover X Y       마우스 올려 두기 (PC만)
  ./app right X Y                     오른쪽 단추 (PC만)
  ./app drag X1 Y1 X2 Y2 [...]        끌기. 자리를 더 적으면 이어서 끈다
  ./app holddrag X1 Y1 X2 Y2          길게 누른 뒤 끌기 (휴대폰)
  ./app wheel X Y 양                  아래로 굴리기 (음수는 위로). 휴대폰은 손가락으로 밀기
  ./app type "글자"                   지금 칸에 적기      ./app key Control+z   글쇠
  ./app wait 초                       기다리기
  ./app back                          휴대폰의 뒤로 가기   ./app restart         앱을 껐다 켜기
  ./app choose "사진 이름" [...]       파일이나 폴더를 고르는 창이 떴을 때 고르기. 이름만 적어도 된다. 허락을 묻는 창이면 "허용"
  ./app cancel                        그 창을 취소
  ./app files                         내가 고를 수 있는 사진과, 앱이 만들어 낸 파일
  ./app note "말"                     지금 화면과 함께 메모 남기기`;

if (process.argv[2] === 'open') {
  const [kind, version, dir, photos] = process.argv.slice(3); if (!photos) { console.error('사용법: node verify/app.js open phone|nas|pc 버전|here 새폴더 시험용사진폴더'); process.exit(1); }
  const at = path.resolve(dir); if (fs.existsSync(at)) { console.error('이미 있는 폴더예요: ' + at); process.exit(1); } fs.mkdirSync(path.join(at, '그림'), { recursive: true });
  fs.writeFileSync(path.join(at, 'app'), `#!/bin/sh\nexec "${process.execPath}" "${__filename}" do "${at}" "$@"\n`, { mode: 0o755 });
  const log = fs.openSync(path.join(at, '기록.txt'), 'a'), x = kind === 'pc' && process.platform === 'linux' && !process.env.DISPLAY, a = [process.execPath, __filename, 'serve', kind, version, at, path.resolve(photos)];
  const p = spawn(x ? 'xvfb-run' : a[0], x ? ['-a', '-s', '-screen 0 1600x1000x24', ...a] : a.slice(1), { detached: true, stdio: ['ignore', log, log] }); p.unref();
  const t = setInterval(() => { if (fs.existsSync(path.join(at, 'port'))) { clearInterval(t); console.log('준비됐어요: ' + path.join(at, 'app')); process.exit(0); } if (p.exitCode !== null) { console.error(fs.readFileSync(path.join(at, '기록.txt'), 'utf8')); process.exit(1); } }, 300);
} else if (process.argv[2] === 'do') {
  const [dir, ...args] = process.argv.slice(3); if (!args.length || args[0] === 'help') { console.log(HELP); process.exit(0); }
  const q = http.request({ port: +fs.readFileSync(path.join(dir, 'port'), 'utf8'), host: '127.0.0.1', method: 'POST' }, r => { let s = ''; r.setEncoding('utf8'); r.on('data', d => { s += d; }); r.on('end', () => { console.log(s); process.exitCode = r.statusCode === 200 ? 0 : 1; }); });
  q.on('error', () => { console.error('앱이 꺼져 있어요.'); process.exitCode = 1; }); q.end(JSON.stringify(args));
} else if (process.argv[2] === 'serve') serve(...process.argv.slice(3)).catch(e => { console.error(e); process.exit(1); });

async function serve(kind, version, dir, photos) {
  const { stand } = require('./stand.js'); let asked, n = 0;
  const s = await stand({ kind, version, photos, home: path.join(dir, '앱'), ask: a => new Promise(ok => { asked = { ...a, ok: v => { asked = null; ok(v); } }; }) });
  const list = d => fs.readdirSync(d, { withFileTypes: true, recursive: true }).map(e => path.join(e.parentPath, e.name)), sleep = ms => new Promise(ok => setTimeout(ok, ms));
  const touch = async (type, x, y) => { const c = s.cdp && s.cdpOf === s.page ? s.cdp : (s.cdpOf = s.page, s.cdp = await s.page.context().newCDPSession(s.page)); await c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); };
  const phone = kind === 'phone', num = v => { const k = Number(v); if (!Number.isFinite(k)) throw new Error('자리는 숫자로 적어 주세요: ' + v); return k / s.scale; };
  const drag = async (p, hold) => {
    p = p.map(num); if (p.length < 4 || p.length % 2) throw new Error('X1 Y1 X2 Y2로 적어 주세요'); const go = (x, y) => phone ? touch('touchMove', x, y) : s.page.mouse.move(x, y);
    if (phone) await touch('touchStart', p[0], p[1]); else { await s.page.mouse.move(p[0], p[1]); await s.page.mouse.down(); } await sleep(hold ? 900 : 60);
    for (let i = 2; i < p.length; i += 2) for (let k = 1; k <= 12; k++) { await go(p[i - 2] + (p[i] - p[i - 2]) * k / 12, p[i - 1] + (p[i + 1] - p[i - 1]) * k / 12); await sleep(25); }
    await sleep(150); if (phone) await touch('touchEnd'); else await s.page.mouse.up();
  };
  const pcOnly = () => { if (phone) throw new Error('휴대폰에는 없는 동작이에요'); };
  const acts = {
    look: async () => {}, wait: async t => { await sleep(Math.min(60, +t || 1) * 1000); }, note: async () => {},
    tap: async (x, y) => { x = num(x); y = num(y); if (phone) { await touch('touchStart', x, y); await sleep(60); await touch('touchEnd'); } else await s.page.mouse.click(x, y); },
    double: async (x, y) => { x = num(x); y = num(y); if (phone) for (let i = 0; i < 2; i++) { await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); await sleep(80); } else await s.page.mouse.dblclick(x, y); },
    hold: async (x, y) => { x = num(x); y = num(y); if (phone) { await touch('touchStart', x, y); await sleep(900); await touch('touchEnd'); } else { await s.page.mouse.move(x, y); await s.page.mouse.down(); await sleep(900); await s.page.mouse.up(); } },
    hover: async (x, y) => { pcOnly(); await s.page.mouse.move(num(x), num(y)); await sleep(700); }, right: async (x, y) => { pcOnly(); await s.page.mouse.click(num(x), num(y), { button: 'right' }); },
    drag: (...p) => drag(p), holddrag: (...p) => drag(p, true),
    wheel: async (x, y, d) => { d = +d || 300; if (phone) { x = num(x); y = num(y); const to = Math.max(5, Math.min(855, y - d / s.scale)); await touch('touchStart', x, y); for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y + (to - y) * i / 10); await sleep(20); } await touch('touchEnd'); } else { await s.page.mouse.move(num(x), num(y)); await s.page.mouse.wheel(0, d); } },
    type: async t => { await s.page.keyboard.insertText(String(t)); }, key: async k => { await s.page.keyboard.press(k); },
    back: async () => { if (!s.back || !phone) throw new Error('뒤로 가기는 휴대폰에만 있어요'); await s.back(); }, restart: async () => { asked = null; await s.restart(); await sleep(2500); },
    choose: async (...names) => { if (!asked) throw new Error('지금은 고르는 창이 떠 있지 않아요'); if (asked.kind === 'allow') return asked.ok(names[0] === '허용' ? ['허용'] : null);
      const all = [s.place, ...list(s.place)], want = asked.kind === 'folder', l = names.map(n => { const f = all.find(f => (f === n || f.endsWith(path.sep + n)) && fs.statSync(f).isDirectory() === want); if (!f) throw new Error(`고를 수 있는 ${want ? '폴더' : '사진'}가 아니에요: ${n}. ./app files로 이름을 볼 수 있어요`); return f; }); if (!asked.many && l.length > 1) throw new Error('이 창에서는 하나만 고를 수 있어요'); asked.ok(l); await sleep(1200); },
    cancel: async () => { if (!asked) throw new Error('지금은 고르는 창이 떠 있지 않아요'); asked.ok(null); },
    files: async () => {}, close: async () => {},
  };
  let busy = Promise.resolve();
  const act = async args => {
    const [name, ...a] = args, out = []; if (!Object.hasOwn(acts, name)) throw new Error('모르는 명령이에요: ' + name + '\n' + HELP);
    if (asked && !['choose', 'cancel', 'look', 'wait', 'files', 'note', 'restart', 'close'].includes(name)) throw new Error(`"${asked.title}" 창이 앞에 떠 있어요. choose나 cancel을 먼저 해 주세요`);
    if (name === 'close') { await s.close(); setTimeout(() => process.exit(0), 100); return '껐어요'; }
    await acts[name](...a); if (name === 'files') return `고를 수 있는 폴더와 사진 (${path.basename(s.place)}):\n` + list(s.place).filter(f => !s.saved().includes(f)).map(f => '  ' + path.relative(s.place, f)).join('\n') + '\n앱이 만들어 낸 파일:\n' + (s.saved().map(f => `  ${f} (${fs.statSync(f).size.toLocaleString()}바이트)`).join('\n') || '  없음');
    if (!['look', 'note'].includes(name)) await sleep(700);
    const f = path.join(dir, '그림', String(++n).padStart(3, '0') + '-' + name + '.png'); await s.page.screenshot({ path: f, timeout: 60000 }); out.push('그림: ' + f);
    if (asked) out.push(`앞에 창이 떠 있음: "${asked.title}" (${asked.kind === 'allow' ? '허용이나 거부' : asked.kind === 'folder' ? '폴더 하나' : asked.many ? '사진 여러 장' : '사진 하나'}). choose나 cancel로 답하기`);
    out.push(...s.notes.splice(0)); return out.join('\n');
  };
  const server = http.createServer((q, r) => { let b = ''; q.setEncoding('utf8'); q.on('data', d => { b += d; }); q.on('end', () => { busy = busy.then(async () => {
    const args = JSON.parse(b), t = Date.now(); let code = 200, text; try { text = await act(args); } catch (e) { code = 400; text = e.message; }
    console.log(`[${args.join(' ')}] ${((Date.now() - t) / 1000).toFixed(1)}초`, code === 200 ? '' : text); for (const e of s.errors.splice(0)) console.log('  ' + e); r.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' }).end(text); }); }); });
  await sleep(3000); if (s.login) fs.writeFileSync(path.join(dir, '시놀로지 로그인.txt'), `주소: ${s.login.url}\n계정: ${s.login.account}\n비밀번호: ${s.login.password}\n`);
  server.listen(0, '127.0.0.1', () => { fs.writeFileSync(path.join(dir, 'port.tmp'), String(server.address().port)); fs.renameSync(path.join(dir, 'port.tmp'), path.join(dir, 'port')); });
}

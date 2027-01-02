// 안드로이드 앱의 화면을 휴대폰 크기의 크롬에서 띄우기 위한 가짜 휴대폰. phone.js와 verify/app.js가 함께 쓴다. 자바 17 이상이 필요하다.
// 통신은 진짜 NasHttp.java가 하고, 폴더와 휴지통은 tmp 아래의 폴더로 흉내 낸다.
const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), path = require('node:path'), readline = require('node:readline');
const ROOT = path.join(__dirname, '../..');

// www: 앱의 화면 폴더, more: 더 흉내 낼 플러그인
async function phoneHost(tmp, WWW, more = {}) {
  const cache = path.join(tmp, 'cache'), classes = path.join(tmp, 'classes'); fs.mkdirSync(cache);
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
  const store = path.join(tmp, 'store'), real = p => { assert.ok(!p.includes('..')); return path.join(store, p); }, photo = path.join(ROOT, 'web/sample.jpg'); fs.mkdirSync(real('primary/DCIM'), { recursive: true });
  const disk = {
    pick: () => ({ tree: 'content://tree', dir: 'primary/DCIM' }),
    drop: o => { assert.equal(o.tree, 'content://tree'); return {}; },
    scan: o => ({ list: fs.readdirSync(real(o.path), { withFileTypes: true }).map(e => { const s = fs.statSync(path.join(real(o.path), e.name)); return { path: o.path + '/' + e.name, name: e.name, dir: e.isDirectory(), size: s.size, time: s.mtimeMs / 1000 }; }) }),
    media: o => ({ uri: o.path.endsWith('등록 안 됨.jpg') ? '' : 'content://media/' + o.path }), exists: o => ({ yes: fs.existsSync(real(o.path)) }), erase: o => { fs.unlinkSync(real(o.path)); return {}; },
    trash: o => { if (!disk.allow) return { ok: false }; for (const u of o.uris) { const f = real(u.slice(16)), t = f + '.trashed'; o.on ? fs.renameSync(f, t) : fs.renameSync(t, f); } return { ok: true }; },
    thumb: o => ({ data: fs.readFileSync(/\.jpe?g$/i.test(o.path) ? real(o.path) : photo).toString('base64') }),
    part: o => { const b = fs.readFileSync(real(o.path)); return { data: b.subarray(o.at, o.at + o.n).toString('base64') }; },
    open: o => { const f = 'open' + ++n; fs.copyFileSync(real(o.path), path.join(cache, f)); return { file: f }; },
    save: o => { const p = o.path + '/' + o.name; fs.copyFileSync(path.join(cache, o.file), real(p), fs.constants.COPYFILE_EXCL); return { path: p }; },
  };
  const web = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = p.startsWith('/cache/') ? path.join(cache, path.basename(p)) : path.join(WWW, p === '/' ? 'index.html' : p);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(ok => web.listen(0, '127.0.0.1', ok));
  const plugins = { Nas: calls, Folders: disk, ...more };
  const attach = async page => {
    await page.exposeFunction('nativeCall', (plugin, m, o) => { assert.ok(plugins[plugin], plugin); return plugins[plugin][m](o); });
    await page.addInitScript(() => { self.Capacitor = { isNativePlatform: () => true, convertFileSrc: f => '/cache/' + f, addListener: (p, e, f) => { (self.listeners ??= {})[p + '.' + e] = f; },
      nativePromise: async (p, m, o) => { const r = await nativeCall(p, m, o); if (r.reject) throw Object.assign(new Error(r.reject.code), r.reject); return r; } }; });
  };
  return { url: `http://127.0.0.1:${web.address().port}/`, attach, disk, sent, cache, real, close: () => { java.kill(); web.close(); web.closeAllConnections(); } };
}
module.exports = { phoneHost };

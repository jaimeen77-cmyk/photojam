// 시험용 가짜 시놀로지. 공식 File Station 문서와 공개된 Synology Photos 조사 자료의 요청 형식을 엄격하게 검사한다.
const http = require('node:http'), https = require('node:https'), fs = require('node:fs'), path = require('node:path');

// site: 시놀로지에 까는 웹 버전의 화면 폴더(패키지의 ui). DSM처럼 같은 주소의 /webman/3rdparty/photojam/에서 내려준다
const SITE = '/webman/3rdparty/photojam/', TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }; // 나머지는 DSM이 모르는 형식일 수 있어 일부러 알려 주지 않는다
const CSP = "base-uri 'self'; default-src 'self' 'unsafe-eval' data: blob:; connect-src 'self' data: ws: wss: http: https:; font-src 'self' data:; form-action 'self'; frame-ancestors 'self'; img-src 'self' data: blob:; script-src 'self' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'";
// own: {경로: 내용}을 주면 그 사진들만 들어 있고 작은 그림도 그 사진으로 준다(verify/app.js)
function fakeNas({ tls, photo, raw, otp = '', site, own }) {
  const s = { missing: [], account: 'jam', password: 'p&w "1+1"=한글', otp, device: 'dev-1', sid: '', n: 0, clock: 1700000000, times: new Map(), logins: 0, thumbs: [], log: [], tasks: new Map(), links: new Map(), bin: new Map(), albums: new Map(), files: new Map(), dirs: new Set(['/photo', '/photo/보정', '/photo/여행 2026', '/photo/#recycle', '/home']) };
  s.files.set('/photo/보정/있던 사진_포토잼.jpg', Buffer.from('원래 있던 파일'));
  const api = {}; const add = (n, max, json = true) => { api[n] = { minVersion: 1, maxVersion: max, path: 'entry.cgi', ...(json && { requestFormat: 'JSON' }) }; };
  add('SYNO.API.Auth', 7); for (const t of ['SYNO.Foto', 'SYNO.FotoTeam']) for (const a of ['Browse.Folder', 'Browse.Item', 'Thumbnail', 'Download']) add(t + '.' + a, 2);
  add('SYNO.FileStation.Sharing', 3); add('SYNO.Foto.Browse.Album', 5); add('SYNO.Foto.Browse.NormalAlbum', 4); add('SYNO.Foto.Sharing.Passphrase', 1); add('SYNO.FileStation.CopyMove', 3); for (const a of ['List', 'CreateFolder', 'Upload', 'Download', 'Thumb', 'Rename', 'Delete']) add('SYNO.FileStation.' + a, 2);
  const photos = [{ id: 11, name: '있던 사진.jpg', data: photo }, ...(raw ? [{ id: 12, name: path.basename(raw), data: fs.readFileSync(raw) }] : [])];
  if (own) photos.splice(0, photos.length, ...Object.entries(own).filter(([p]) => p.startsWith('/photo/여행 2026/')).map(([p, data], i) => ({ id: 11 + i, name: path.basename(p), data })));
  else for (let i = 0; i < 150; i++) photos.push({ id: 100 + i, name: `IMG_${String(i).padStart(4, '0')}.jpg`, data: photo });
  // Synology Photos의 사진은 실제로는 /photo 아래의 파일이다. 파일이 바뀌어도 사진 목록은 늦게 따라오는 것까지 흉내 낸다
  for (const p of photos) s.files.set('/photo/여행 2026/' + p.name, p.data);
  if (own) { s.files.clear(); for (const [p, data] of Object.entries(own)) s.files.set(p, data); }
  const start = fn => { const id = 'FileStation_' + ++s.n; s.tasks.set(id, { left: 2, fn }); return O({ taskid: id }); };
  const status = id => { const t = s.tasks.get(id); if (!t) return E(599); if (t.left--) return O({ finished: false, progress: 0.5 }); s.tasks.delete(id); return t.fn() || O({ finished: true, progress: 1 }); };
  const item = p => ({ id: p.id, filename: p.name, filesize: p.data.length, folder_id: 5, owner_user_id: 0, time: 1700000000, type: 'photo', additional: { thumbnail: { cache_key: p.id + '_1700', sm: 'ready', m: 'ready', xl: 'ready', unit_id: p.id } } });
  // 처음부터 있던 앨범 하나. 초대한 사람이 있고 누구나 여는 링크도 있다
  s.albums.set(8, { name: '좋아하는 사진', items: [11, 12], key: 'AlbumKey8', shared: true, role: 'view', password: '', until: 0, members: ['mom'] });
  const album = (id, a, more) => ({ id, name: a.name, type: 'normal', item_count: id === 8 ? 2 : a.items.length, owner_user_id: 2, passphrase: a.shared ? a.key : '', shared: a.shared, ...(more?.includes('sharing_info') && { additional: { sharing_info: { enable_password: !!a.password, expiration: a.until, is_expired: false, passphrase: a.key, permission: a.members, privacy_type: a.shared && a.role ? 'public-' + a.role : 'private', sharing_link: a.shared ? 'http://nas.example:5000/mo/sharing/' + a.key : '' } } }) });
  const link = l => ({ id: l.id, url: 'http://nas.example:5000/sharing/' + l.id, link_owner: s.account, path: l.path, name: path.posix.basename(l.path), isFolder: s.dirs.has(l.path), has_password: !!l.password, date_expired: l.until, date_available: '0', status: 'valid' });
  const E = c => ({ error: { code: c }, success: false }), O = data => ({ data, success: true });

  function answer(name, method, version, p, file) {
    const a = api[name]; if (!a) return E(102); if (version > a.maxVersion) return E(104);
    if (name === 'SYNO.API.Auth' && method === 'login') {
      s.logins++; if (p.account !== s.account || p.passwd !== s.password) return E(400);
      if (s.otp && p.device_id !== s.device) { if (!p.otp_code) return E(403); if (p.otp_code !== s.otp) return E(404); }
      s.sid = 'sid-' + ++s.n; s.token = 'tok-' + s.n; s.many?.set(s.sid, s.token); return O({ sid: s.sid, synotoken: s.token, did: s.device });
    }
    if (s.many ? !s.many.has(p._sid) || s.many.get(p._sid) !== p.SynoToken : !s.sid || p._sid !== s.sid || p.SynoToken !== s.token) return E(119); // many: new Map()을 주면 여러 기기가 함께 로그인해 있을 수 있다
    if (name === 'SYNO.API.Auth') { s.sid = ''; return { success: true }; }
    if (name === 'SYNO.FileStation.Upload') {
      if (!file) return E(1802); if (!s.dirs.has(p.path)) return E(408); const f = p.path + '/' + file.name;
      if (s.files.has(f) && p.overwrite === undefined) return E(1805); if (s.denied?.(f)) return E(407); s.times.set(f, ++s.clock); s.files.set(f, s.cut ? file.data.subarray(1) : file.data); s.mtime = p.mtime; return O({ blSkip: false, file: file.name });
    }
    const v = {}; for (const [k, x] of Object.entries(p)) if (!['_sid', 'SynoToken', 'api', 'method', 'version'].includes(k)) { try { v[k] = JSON.parse(x); } catch { return E(120); } }
    const team = name.startsWith('SYNO.FotoTeam');
    switch (name.replace(/^SYNO\.(FotoTeam|Foto|FileStation)\./, '') + '.' + method) {
      case 'Browse.Folder.get': return v.id === 0 || v.id === 1 ? O({ folder: { id: 1, name: '/', parent: 1 } }) : v.id === 5 ? O({ folder: { id: 5, name: '/여행 2026', parent: 1 } }) : E(642);
      case 'Browse.Folder.list': return O({ list: v.offset ? [] : v.id === 0 || v.id === 1 ? [{ id: 5, name: '/여행 2026', parent: 1 }, { id: 6, name: '/빈 폴더', parent: 1 }].slice(0, v.limit) : [] });
      case 'Browse.Album.list': return O({ list: [...s.albums].map(([id, a]) => album(id, a, v.additional)).slice(v.offset, v.offset + v.limit) });
      case 'Browse.Album.get': return O({ list: v.id.filter(i => s.albums.has(i)).map(i => album(i, s.albums.get(i), v.additional)) });
      case 'Browse.Album.delete': v.id.forEach(i => s.albums.delete(i)); return O(undefined);
      case 'Browse.NormalAlbum.create': { if (typeof v.name !== 'string' || !v.item.every(i => photos.some(p => p.id === i))) return E(120); const id = 20 + ++s.n; s.albums.set(id, { name: v.name, items: v.item, key: 'Key' + id, shared: false, role: '', password: '', until: 0, members: [] }); return O({ album: album(id, s.albums.get(id)), error_list: [] }); }
      case 'Sharing.Passphrase.set_shared': { const a = s.albums.get(v.album_id); if (v.policy !== 'album' || !a) return E(120); Object.assign(a, { shared: v.enabled, role: '', password: '', until: 0, members: [] }); return O({ passphrase: a.key, sharing_link: 'http://nas.example:5000/mo/sharing/' + a.key }); }
      case 'Sharing.Passphrase.update': { const a = [...s.albums.values()].find(x => x.key === v.passphrase && x.shared); if (!a) return E(120); for (const p of v.permission || []) { if (p.member.type !== 'public') return E(120); a.role = p.action === 'delete' ? '' : p.role; }
        if (!a.role) a.password = '', a.until = 0; else { if (v.password !== undefined && !s.forget) a.password = v.password; if (v.expiration !== undefined) a.until = v.expiration; } return O(undefined); }
      case 'Sharing.create': { if (typeof v.path !== 'string' || (v.password || '').length > 16 || (v.date_expired && !/^\d{4}-\d\d-\d\d$/.test(v.date_expired))) return E(400); if (!s.files.has(v.path) && !s.dirs.has(v.path)) return O({ links: [{ error: 408, path: v.path }] });
        const l = { id: 'link' + ++s.n, path: v.path, password: s.forget ? '' : v.password || '', until: v.date_expired || '0' }; s.links.set(l.id, l); return O({ links: [{ id: l.id, url: link(l).url, path: l.path, qrcode: '', error: 0 }] }); }
      case 'Sharing.getinfo': return s.links.has(v.id) ? O(link(s.links.get(v.id))) : E(2000);
      case 'Sharing.list': return O({ total: s.links.size, offset: 0, links: [...s.links.values()].map(link) });
      case 'Sharing.delete': return s.links.delete(v.id) ? O(undefined) : E(2000);
      case 'Browse.Item.list': { if (!Array.isArray(v.additional)) return E(120); const l = v.album_id === 8 ? photos.slice(0, 2) : team && v.folder_id === 5 ? photos : []; return O({ list: l.slice(v.offset, v.offset + v.limit).map(item) }); }
      case 'Thumbnail.get': return v.cache_key === v.id + '_1700' && v.type === 'unit' ? own ? photos.find(p => p.id === v.id)?.data || E(120) : photo : E(120);
      case 'Download.download': {
        const q = name.includes('Foto') ? photos.find(x => x.id === v.unit_id?.[0] && team && v.cache_key === x.id + '_1700')?.data : s.files.get(v.path?.[0]); return q || E(120); }
      case 'Thumb.get': s.thumbs.push(v.size); return !s.files.has(v.path) ? E(408) : own ? /\.jpe?g$/i.test(v.path) ? s.files.get(v.path) : E(120) : v.path.includes('/얼굴/') && v.size === 'large' ? s.files.get(v.path)  : s.sizes?.[v.size] || photo; // 얼굴 시험에서만 진짜 그림을 준다
      case 'List.list_share': return O({ offset: 0, total: 2, shares: [{ isdir: true, name: 'photo', path: '/photo' }, { isdir: true, name: 'home', path: '/home' }] });
      case 'List.list': {
        if (s.denied?.(v.folder_path)) return E(407); if (!s.dirs.has(v.folder_path)) return E(408);
        const kids = [...(v.filetype === 'file' ? [] : s.dirs), ...(v.filetype === 'dir' ? [] : s.files.keys())].filter(f => f.startsWith(v.folder_path + '/') && !f.slice(v.folder_path.length + 1).includes('/'));
        const l = kids.map(f => ({ isdir: s.dirs.has(f), name: path.posix.basename(f), path: f, additional: { size: s.files.get(f)?.length, time: { mtime: s.times.get(f) || 1700000000 } } }));
        return O({ offset: v.offset, total: l.length, files: v.limit ? l.slice(v.offset, v.offset + v.limit) : l.slice(v.offset) }); }
      case 'List.getinfo': return Array.isArray(v.path) ? O({ files: v.path.map(f => s.bin.has(f) ? { isdir: false, name: path.posix.basename(f), path: f, additional: { size: s.bin.get(f).length } } : s.files.has(f) ? { isdir: false, name: path.posix.basename(f), path: f, additional: { size: s.files.get(f).length, time: { mtime: s.times.get(f) || 1700000000 } } } : s.dirs.has(f) ? { isdir: true, name: path.posix.basename(f), path: f, additional: { size: 0 } } : { code: 408, path: f }) }) : E(400);
      case 'Rename.rename': { const f = v.path[0], to = path.posix.dirname(f) + '/' + v.name[0]; if (!s.files.has(f)) return { error: { code: 1200, errors: [{ code: 408, path: f }] }, success: false }; if (s.files.has(to)) return { error: { code: 1200, errors: [{ code: 414, path: to }] }, success: false };
        s.files.set(to, s.files.get(f)); s.files.delete(f); return O({ files: [{ isdir: false, name: v.name[0], path: to }] }); }
      case 'CopyMove.start': { if (!Array.isArray(v.path) || v.remove_src !== true) return E(400); const f = v.path[0], to = v.dest_folder_path + '/' + path.posix.basename(f); if (!s.dirs.has(v.dest_folder_path)) return E(1002);
        return start(() => { if (s.files.has(to) && v.overwrite === undefined) return E(1003); s.files.set(to, s.files.get(f)); s.files.delete(f); }); }
      case 'Delete.start': { if (!Array.isArray(v.path)) return E(400); const f = v.path[0]; if (s.bin.has(f)) return start(() => { s.bin.delete(f); }); if (!s.files.has(f)) return E(408); return start(() => { if (s.locked) return E(900); if (!s.binOff) s.bin.set(f.replace(/^\/[^/]+/, '$&/#recycle'), s.files.get(f)); s.files.delete(f); }); // binOff: 휴지통 폴더는 있지만 꺼져 있다
      }
      case 'CopyMove.status': case 'Delete.status': return status(v.taskid);
      case 'CreateFolder.create': { const f = v.folder_path[0] + '/' + v.name[0]; if (s.dirs.has(f) || s.denied?.(f)) return E(1100); s.dirs.add(f); return O({ folders: [{ isdir: true, name: v.name[0], path: f }] }); }
    }
    return E(103);
  }
  const handler = (req, res) => {
    const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
      const u = new URL(req.url, 'http://x'), body = Buffer.concat(parts), type = req.headers['content-type'] || ''; let p = Object.fromEntries(u.searchParams), file;
      if (site && u.pathname.startsWith(SITE)) { const f = path.join(site, path.posix.normalize('/' + decodeURIComponent(u.pathname.slice(SITE.length)))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.missing.push(u.pathname); res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'content-security-policy': CSP }); return fs.createReadStream(f).pipe(res); }
      // 브라우저에 남은 DSM 로그인 쿠키가 앱의 요청에 섞이면 안 된다. 쿠키가 없으니 올릴 때는 로그인 번호가 주소에 있어야 한다
      if (site && (req.headers.cookie || type.startsWith('multipart') && !u.searchParams.get('_sid'))) throw new Error('쿠키나 로그인 번호가 잘못됐다: ' + req.url);
      if (u.pathname === '/webapi/query.cgi') return send(O({ 'SYNO.API.Info': { minVersion: 1, maxVersion: 1, path: 'query.cgi' }, ...api }));
      if (u.pathname !== '/webapi/entry.cgi') { res.writeHead(404); return res.end(); }
      if (type.startsWith('multipart/')) {
        const b = '--' + /boundary=(.+)$/.exec(type)[1]; let at = 0;
        for (;;) {
          const st = body.indexOf(b, at) + b.length; if (body.slice(st, st + 2).toString() === '--') break;
          const he = body.indexOf('\r\n\r\n', st), en = body.indexOf('\r\n' + b, he), h = body.slice(st, he).toString(), n = /name="([^"]*)"/.exec(h)[1], f = /filename="([^"]*)"/.exec(h);
          if (file) return send(E(1802)); // 파일은 마지막 칸이어야 한다
          if (f) file = { name: f[1], data: body.slice(he + 4, en) }; else p[n] = body.slice(he + 4, en).toString(); at = en + 2;
        }
      } else if (body.length) p = { ...p, ...Object.fromEntries(new URLSearchParams(body.toString())) };
      if (/passwd/.test(req.url)) throw new Error('비밀번호가 주소에 들어갔다');
      s.log.push(p.api + '.' + p.method); s.sent = 0; send(answer(p.api, p.method, +p.version, p, file), /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || ''));
    });
    function send(r, part) { if (Buffer.isBuffer(r) && part && !s.whole) { const b = r.subarray(+part[1], +part[2] + 1); s.sent = b.length; if (!b.length) { res.writeHead(416); return res.end(); } res.writeHead(206, { 'content-type': 'application/octet-stream', 'content-length': b.length, 'content-range': `bytes ${part[1]}-${+part[1] + b.length - 1}/${r.length}` }); return res.end(b); } // s.whole: 나눠 주지 않는 NAS
      if (Buffer.isBuffer(r)) { res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': r.length }); res.end(r); } else { res.writeHead(200, { 'content-type': 'application/json; charset="UTF-8"' }); res.end(JSON.stringify(r)); } }
  };
  const server = tls ? https.createServer(tls, handler) : http.createServer(handler);
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ state: s, port: server.address().port, url: `${tls ? 'https' : 'http'}://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } })));
}
// 시놀로지의 기본 상태와 같은 자체 서명 인증서
function selfSigned(dir) {
  const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem');
  require('node:child_process').execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=synology'], { stdio: 'pipe' });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}
module.exports = { fakeNas, selfSigned, SITE };

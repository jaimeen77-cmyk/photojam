// 시놀로지 NAS와 이야기하는 규칙: 로그인, Synology Photos 둘러보기, File Station 폴더 읽기와 저장, 연결 정보 기억하기.
// PC 앱(desktop/synology.js), 안드로이드 앱(web/nas-android.js), 시놀로지에 까는 웹 버전(web/nas-web.js)이 함께 쓴다. 실제 전송은 각 앱이 넘겨주는 transport가 맡는다.
// Synology Photos API는 공식 문서가 없어 공개된 조사 자료를 따랐다. File Station은 공식 문서를 따른다.
(root => {
const utf8 = s => new TextEncoder().encode(s);
// 이름에 경로나 윈도우에서 못 쓰는 글자가 섞여 있어도 폴더 밖으로 나가지 않게 한다
function safeName(name) {
  const s = String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(-180);
  return s || '사진.jpg';
}
class NasError extends Error { constructor(code, extra) { super(String(code)); this.code = code; Object.assign(this, extra); } }

// "192.168.0.10", "nas.synology.me:5001", "https://photo.example.com" 모두 받는다. 적지 않으면 https와 5001을, http://만 적으면 5000을 쓴다.
function parseAddress(s) {
  s = String(s || '').trim(); if (!s) throw new NasError('address');
  const scheme = /^https?:\/\//i.test(s);
  let u; try { u = new URL(scheme ? s : 'https://' + s); } catch { throw new NasError('address'); }
  if (!u.hostname || u.username || u.password) throw new NasError('address');
  if (/(^|\.)quickconnect\.to$/i.test(u.hostname)) throw new NasError('quickconnect');
  if (!scheme) { if (u.port === '5000') u = new URL('http://' + u.host); else if (!/:\d+\/?$/.test(s)) u.port = '5001'; }
  else if (u.protocol === 'http:' && !/:\d+\/?$/.test(s)) u.port = '5000';
  return u.origin;
}

const EXPIRED = new Set([106, 107, 119]);
const str = v => typeof v === 'number' ? String(v) : JSON.stringify(v);

class Nas {
  // auth: {address, account, password, deviceId, pin}
  // transport(base, pin): {send({method, path, headers, body, idle, onProgress}) -> {status, location, type, text(), data}, close()}
  //   body는 Uint8Array나 사진 데이터의 배열. 공인 인증서도 아니고 pin과도 다르면 아무것도 보내지 않고 NasError('cert')로 끝내야 한다.
  constructor(auth, transport, onDevice) {
    this.auth = auth; this.onDevice = onDevice; this.base = parseAddress(auth.address); this.net = transport(this.base, auth.pin);
    this.api = null; this.sid = ''; this.token = ''; this.roots = {};
  }
  close() { this.net.close(); }

  async send(method, path, { headers = {}, body, onProgress, idle = 60000, cut } = {}) {
    const h = { ...headers }; if (this.sid) h.Cookie = 'id=' + this.sid; if (this.token) h['X-SYNO-TOKEN'] = this.token;
    const r = await this.net.send({ method, url: this.base + '/webapi/' + path, headers: h, body, onProgress, idle, cut });
    if (r.status >= 300 && r.status < 400) throw new NasError(/^https:/i.test(r.location || '') && this.base.startsWith('http:') ? 'use-https' : 'redirect');
    if (r.status !== 200 && !(cut && r.status === 206)) throw new NasError('http', { status: r.status });
    return r;
  }
  static json(r) {
    let j; try { j = JSON.parse(r.text()); } catch { throw new NasError('not-synology'); }
    if (!j || typeof j !== 'object' || !('success' in j)) throw new NasError('not-synology');
    if (!j.success) throw new NasError(j.error?.code ?? 100, { api: true, sub: j.error?.errors });
    return j.data ?? {};
  }
  async discover() {
    if (this.api) return;
    const q = 'api=SYNO.API.Info&version=1&method=query&query=all';
    let d; try { d = Nas.json(await this.send('GET', 'query.cgi?' + q, { idle: 15000 })); }
    catch (e) { if (e.code !== 'http') throw e; try { d = Nas.json(await this.send('GET', 'entry.cgi?' + q, { idle: 15000 })); } catch (x) { throw x.code === 'http' ? new NasError('not-synology') : x; } }
    if (!d['SYNO.API.Auth']) throw new NasError('not-synology');
    this.api = d;
  }
  has(name) { return !!this.api?.[name]; }
  form(name, max, method, params) {
    const a = this.api[name]; if (!a) throw new NasError(/^SYNO\.Foto/.test(name) ? 'no-photos' : 'no-filestation');
    const enc = a.requestFormat === 'JSON' && name !== 'SYNO.API.Auth' ? str : v => Array.isArray(v) ? JSON.stringify(v) : String(v);
    const p = new URLSearchParams({ api: name, version: Math.max(a.minVersion || 1, Math.min(max, a.maxVersion || 1)), method });
    const route = p.toString();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) p.set(k, enc(v));
    return { p, route, path: a.path };
  }
  async login(otp) {
    await this.discover();
    if (!this.auth.password) throw new NasError('signed-out'); // 웹 버전은 비밀번호 없이 로그인 번호만 이어 쓴다. 빈 비밀번호로 시도하면 접속이 차단될 수 있다
    this.sid = this.token = '';
    const a = this.auth, { p, route, path } = this.form('SYNO.API.Auth', 7, 'login', { account: a.account, passwd: a.password, format: 'sid',
      enable_syno_token: 'yes', enable_device_token: 'yes', device_name: a.device || 'PhotoJam', otp_code: otp || undefined, device_id: otp ? undefined : a.deviceId || undefined });
    let d;
    try { d = Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: [utf8(p.toString())] })); }
    catch (e) { throw e.api ? new NasError('auth', { auth: e.code }) : e; }
    if (!d.sid) throw new NasError('not-synology');
    this.sid = d.sid; this.token = d.synotoken || ''; this.onSession?.({ account: a.account, sid: this.sid, token: this.token });
    const id = d.did || d.device_id; if (id && id !== a.deviceId) { a.deviceId = id; this.onDevice?.(id); }
  }
  ensure() { if (this.closed) throw new NasError('signed-out'); if (this.sid) return this.api ? undefined : this.discover(); this.logging ??= this.login().finally(() => { this.logging = null; }); return this.logging; }
  // 세션이 끊겼으면 한 번만 다시 로그인하고 이어서 한다
  async retry(fn) {
    await this.ensure(); const sid = this.sid;
    try { return await fn(); }
    catch (e) { if (!e.api || !EXPIRED.has(e.code)) throw e; if (this.sid === sid) this.sid = ''; await this.ensure(); return fn(); }
  }
  auths(p) { p.set('_sid', this.sid); if (this.token) p.set('SynoToken', this.token); return p; }
  call(name, max, method, params = {}) {
    return this.retry(async () => {
      const { p, route, path } = this.form(name, max, method, params);
      return Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: [utf8(this.auths(p).toString())] }));
    });
  }
  binary(name, max, method, params, o) {
    return this.retry(async () => {
      const { p, path } = this.form(name, max, method, params), r = await this.send('GET', path + '?' + this.auths(p), o);
      if (/json|text\//.test(r.type)) { Nas.json(r); throw new NasError('empty'); }
      return r;
    });
  }
  // 연결을 끊은 뒤에는 아직 돌던 요청이 실패해도 다시 로그인하지 않는다
  async logout() {
    this.closed = true; try { await this.logging; } catch {}
    if (this.sid) try { const { p, route, path } = this.form('SYNO.API.Auth', 7, 'logout', {}); await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: [utf8(this.auths(p).toString())], idle: 15000 }); } catch {}
    this.sid = ''; this.close();
  }

  /* 둘러보기. 화면에는 {id,name} 폴더와 {id,name,size,time,thumb} 사진만 넘긴다 */
  async spaces() {
    await this.ensure();
    const s = []; const ok = async (id, api) => { if (!this.has(api)) return; try { await this.call(api, 1, 'list', { offset: 0, limit: 1, id: 0 }); s.push(id); } catch (e) { if (!e.api) throw e; } };
    await ok('mine', 'SYNO.Foto.Browse.Folder'); await ok('team', 'SYNO.FotoTeam.Browse.Folder');
    if (s.includes('mine') && this.has('SYNO.Foto.Browse.Album')) s.push('album');
    if (this.has('SYNO.FileStation.List')) s.push('files');
    return s;
  }
  async rootId(ns) {
    if (this.roots[ns] !== undefined) return this.roots[ns];
    let id = null;
    try { id = (await this.call(ns + '.Browse.Folder', 1, 'get', { id: 0 })).folder?.id ?? null; } catch (e) { if (!e.api) throw e; }
    if (id === null) id = (await this.call(ns + '.Browse.Folder', 1, 'list', { offset: 0, limit: 1, id: 0 })).list?.[0]?.parent ?? null;
    return this.roots[ns] = id;
  }
  async all(name, params, key = 'list') {
    const out = [];
    for (;;) { const l = (await this.call(name, 1, 'list', { ...params, offset: out.length, limit: 1000 }))[key] || []; out.push(...l); if (l.length < 1000) return out; }
  }
  // 폴더와 앨범은 첫 쪽(offset 0)에서만 준다
  async browse(space, id, offset = 0, limit = 100) {
    if (space === 'files') return this.files(id, offset, limit);
    const team = space === 'team', ns = team ? 'SYNO.FotoTeam' : 'SYNO.Foto', byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true });
    let folders = [], where;
    if (space === 'album') {
      if (id == null) return { folders: (await this.all('SYNO.Foto.Browse.Album', {})).map(a => ({ id: a.id, name: a.name, count: a.item_count })), items: [], next: null };
      where = { album_id: id };
    } else {
      if (!offset) folders = (await this.all(ns + '.Browse.Folder', { id: id ?? 0 })).map(f => ({ id: f.id, name: String(f.name).split('/').filter(Boolean).pop() || '/' })).filter(f => f.name !== '/').sort(byName);
      const fid = id ?? await this.rootId(ns); if (fid === null) return { folders, items: [], next: null };
      where = { folder_id: fid, sort_by: 'takentime', sort_direction: 'desc' };
    }
    const l = (await this.call(ns + '.Browse.Item', 1, 'list', { ...where, offset, limit, additional: ['thumbnail'] })).list || [];
    const items = l.filter(i => i.type !== 'video').map(i => { const t = i.additional?.thumbnail || {}, shared = team || i.owner_user_id === 0;
      return { name: i.filename, size: i.filesize, time: i.time, ref: { ns: shared ? 'SYNO.FotoTeam' : 'SYNO.Foto', id: t.unit_id ?? i.id, key: t.cache_key || '', sm: t.sm !== 'broken' && !!t.cache_key, dir: i.folder_id, item: i.id } }; });
    return { folders, items, next: l.length === limit ? offset + limit : null };
  }
  async files(dir, offset, limit) {
    if (!dir) return { folders: (await this.call('SYNO.FileStation.List', 2, 'list_share', { offset: 0, limit: 0 })).shares.map(s => ({ id: s.path, name: s.name })), items: [], next: null };
    const list = (filetype, o, n, sort) => this.call('SYNO.FileStation.List', 2, 'list', { folder_path: dir, filetype, offset: o, limit: n, additional: ['size', 'time'], ...sort });
    const folders = offset ? [] : (await list('dir', 0, 0, { sort_by: 'name', sort_direction: 'asc' })).files.filter(f => !HIDE.test(f.name)).map(f => ({ id: f.path, name: f.name }));
    const l = limit ? (await list('file', offset, limit, { sort_by: 'mtime', sort_direction: 'desc' })).files : [];
    return { folders, next: limit && l.length === limit ? offset + limit : null,
      items: l.filter(f => PHOTO.test(f.name)).map(f => ({ name: f.name, size: f.additional?.size, time: f.additional?.time?.mtime, ref: { path: f.path, sm: true } })) };
  }
  // 작업 폴더 화면용: 폴더 하나의 하위 폴더와 사진을 한 번에 모두 읽는다. side: 이어 쓰기 기록이 있는지
  async scan(dir) {
    const l = (await this.call('SYNO.FileStation.List', 2, 'list', { folder_path: String(dir), filetype: 'all', offset: 0, limit: 0, sort_by: 'name', sort_direction: 'asc', additional: ['size', 'time'] })).files || [];
    return { side: l.some(f => f.isdir && f.name === SIDE), folders: l.filter(f => f.isdir && !HIDE.test(f.name)).map(f => ({ id: f.path, name: f.name })),
      items: l.filter(f => !f.isdir && (PHOTO.test(f.name) || movie(f.name))).map(f => ({ name: f.name, size: f.additional?.size, time: f.additional?.time?.mtime, ref: { path: f.path, sm: true } })) };
  }
  async thumb(ref, big) { // big: true면 얼굴을 찾을 만큼 큰 그림(긴 변 1280쯤), 'mid'면 중간 그림
    const r = ref.path ? await this.binary('SYNO.FileStation.Thumb', 2, 'get', { path: String(ref.path), size: big === 'mid' ? 'medium' : big ? 'large' : 'small' })
      : await this.binary(space(ref) + '.Thumbnail', 1, 'get', { id: +ref.id, cache_key: String(ref.key), type: 'unit', size: big === 'mid' ? 'm' : big ? 'xl' : 'sm' });
    return r.data;
  }
  async download(ref, onProgress) {
    const r = ref.path ? await this.binary('SYNO.FileStation.Download', 2, 'download', { path: [String(ref.path)], mode: 'download' }, { onProgress })
      : await this.binary(space(ref) + '.Download', 1, 'download', { unit_id: [+ref.id], cache_key: String(ref.key) }, { onProgress });
    return r.data;
  }

  // 파일의 at부터 n바이트만 받는다(촬영 정보용). NAS가 나눠 주지 않으면 그 자리까지만 받고 끊는다
  async part(path, at, n) {
    at = Math.max(0, Math.floor(at)); n = Math.max(1, Math.min(4 << 20, Math.floor(n)));
    const r = await this.binary('SYNO.FileStation.Download', 2, 'download', { path: [String(path)], mode: 'download' }, { headers: { Range: `bytes=${at}-${at + n - 1}` }, cut: at + n });
    const d = typeof Blob !== 'undefined' && r.data instanceof Blob ? new Uint8Array(await r.data.arrayBuffer()) : r.data;
    return r.status === 206 ? d.slice(0, n) : d.slice(at, at + n);
  }

  /* 저장 */
  async mkdir(parent, name) {
    const r = await this.call('SYNO.FileStation.CreateFolder', 2, 'create', { folder_path: [parent], name: [safeName(name)] });
    return r.folders?.[0]?.path || parent + '/' + safeName(name);
  }
  // 이미 있는 이름이면 " (2)"를 붙인다. overwrite를 보내지 않으므로 그 사이 같은 이름이 생겨도 NAS가 거절한다.
  async save(dir, name, data) {
    const s = safeName(name), dot = s.lastIndexOf('.'), base = dot > 0 ? s.slice(0, dot) : s, ext = dot > 0 ? s.slice(dot) : '';
    const list = await this.call('SYNO.FileStation.List', 2, 'list', { folder_path: dir, filetype: 'file', offset: 0, limit: 0 });
    const used = new Set((list.files || []).map(f => f.name.normalize('NFC').toLowerCase()));
    for (let i = 1; i < 10000; i++) {
      const n = base + (i > 1 ? ` (${i})` : '') + ext; if (used.has(n.normalize('NFC').toLowerCase())) continue;
      try { await this.upload(dir, n, data); return n; } catch (e) { if (e.api && (e.code === 1805 || e.code === 414)) continue; throw e; }
    }
    throw new NasError('exists');
  }
  upload(dir, name, data, time, over) { // time: 파일 날짜(밀리초), over: 같은 이름이 있으면 바꾼다. 앱이 스스로 만든 기록에만 쓴다
    return this.retry(async () => {
      const { route, path } = this.form('SYNO.FileStation.Upload', 2, 'upload', {}), b = '----photojam' + [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
      const fields = { ...Object.fromEntries(new URLSearchParams(route)), _sid: this.sid, ...(this.token && { SynoToken: this.token }), path: dir, create_parents: 'false', ...(over && { overwrite: 'true' }), ...(time > 0 && { mtime: String(Math.floor(time)) }) };
      const head = Object.entries(fields).map(([k, v]) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join('')
        + `--${b}\r\nContent-Disposition: form-data; name="file"; filename="${name.replace(/["\r\n]/g, '_')}"\r\nContent-Type: application/octet-stream\r\n\r\n`;
      return Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'multipart/form-data; boundary=' + b }, body: [utf8(head), data, utf8(`\r\n--${b}--\r\n`)], idle: 180000 }));
    });
  }

  // 이 기기에 있던 사진을 같은 이름으로 넣는다. 같은 이름이 있으면 거절하고, 온전히 들어갔는지 확인한다
  async bring(dir, name, data, time) {
    dir = String(dir); name = String(name); const to = dir + '/' + name; if (!goodName(name)) throw new NasError('bad-name');
    if (await this.stat(to)) throw new NasError(414);
    try { await this.upload(dir, name, data, time); } catch (e) { throw e.api && e.code === 1805 ? new NasError(414) : e; }
    if ((await this.stat(to))?.size !== (data.size ?? data.length)) throw new NasError('save-failed');
    return name;
  }

  /* 이어 쓰기 기록(relay.js). 사진이 있는 폴더 안의 숨은 폴더에만 읽고 쓴다. 이름 앞에 계정의 표시를 붙여, 공유 폴더에서 다른 계정의 보정과 섞이지 않게 한다 */
  noteName(name = '') { if (!/^([a-z0-9]{12}(-[a-z0-9]+)?)?$/.test(name)) throw new NasError('bad-name'); let h = 5381n; for (const b of utf8(this.auth.account.toLowerCase())) h = (h * 33n ^ BigInt(b)) & 0xffffffffffffffffn; return h.toString(36) + '-' + name; }
  async notes(dir) {
    const mine = this.noteName(); let l; try { l = (await this.call('SYNO.FileStation.List', 2, 'list', { folder_path: dir + '/' + SIDE, filetype: 'file', offset: 0, limit: 0, additional: ['size', 'time'] })).files || []; } catch (e) { if (e.api && e.code === 408) return []; throw e; }
    return l.filter(f => f.name.startsWith(mine) && f.name.endsWith('.json')).map(f => ({ name: f.name.slice(mine.length, -5), size: f.additional?.size, time: f.additional?.time?.mtime })).filter(f => /^[a-z0-9]{12}(-[a-z0-9]+)?$/.test(f.name));
  }
  async noteRead(dir, name) { const d = await this.download({ path: `${dir}/${SIDE}/${this.noteName(name)}.json` }); return typeof Blob !== 'undefined' && d instanceof Blob ? d.text() : new TextDecoder().decode(d); }
  async noteWrite(dir, name, text) {
    const at = dir + '/' + SIDE, file = this.noteName(name) + '.json', data = utf8(text);
    if (!(await this.stat(at))?.dir) try { await this.call('SYNO.FileStation.CreateFolder', 2, 'create', { folder_path: [dir], name: [SIDE] }); } catch (e) { if (!(await this.stat(at))?.dir) throw e; } // 다른 기기가 먼저 만들었을 수 있다
    await this.upload(at, file, data, 0, true); const f = (await this.call('SYNO.FileStation.List', 2, 'getinfo', { path: [at + '/' + file], additional: ['size', 'time'] })).files?.[0];
    if (f?.additional?.size !== data.length) throw new NasError('save-failed'); return { size: data.length, time: f.additional.time?.mtime };
  }

  /* 정리: 이동, 이름 변경, 삭제. 원본을 건드리므로 공식 File Station API로만 하고, 고른 사진과 같은 파일인지 확인한 뒤에 한다 */
  async stat(path) {
    let f; try { f = (await this.call('SYNO.FileStation.List', 2, 'getinfo', { path: [path], additional: ['size'] })).files?.[0]; } catch (e) { if (e.api && e.code === 408) return null; throw e; }
    if (f?.code && f.code !== 408) throw new NasError(f.code, { api: true });
    return !f || f.code || !(f.isdir || typeof f.additional?.size === 'number') ? null : { dir: !!f.isdir, size: f.additional?.size };
  }
  // Synology Photos의 사진은 공유 공간이면 /photo, 개인 공간이면 /home/Photos 아래에 있다
  async folderOf(item) {
    const r = item.ref; if (r.path) return parent(r.path);
    const ns = space(r), f = r.dir == null ? null : (await this.call(ns + '.Browse.Folder', 1, 'get', { id: +r.dir })).folder?.name;
    if (typeof f !== 'string' || f[0] !== '/') throw new NasError('no-path');
    return ROOT[ns] + f.replace(/\/+$/, '');
  }
  async locate(item) {
    const path = item.ref.path ? String(item.ref.path) : await this.folderOf(item) + '/' + item.name, f = await this.stat(path);
    if (!f && item.ref.path) throw new NasError(408);
    if (!f || f.dir || !(item.size >= 0) || f.size !== item.size) throw new NasError(item.ref.path ? 'changed' : 'no-path');
    return path;
  }
  async rename(item, name) {
    name = String(name); const old = item.name, dot = old.lastIndexOf('.');
    if (!goodName(name) || (dot > 0 && !(name.endsWith(old.slice(dot)) && name.length > old.length - dot))) throw new NasError('bad-name');
    const path = await this.locate(item), to = parent(path) + '/' + name, done = { name, ref: item.ref.path ? { ...item.ref, path: to } : item.ref };
    if (to === path) return done;
    if (await this.stat(to)) throw new NasError(414);
    await this.call('SYNO.FileStation.Rename', 2, 'rename', { path: [path], name: [name] }).catch(inner);
    if ((await this.stat(to))?.size !== item.size) throw new NasError(1200);
    return done;
  }
  // overwrite를 보내지 않으므로 확인한 뒤에 같은 이름이 생겨도 NAS가 거절한다
  async move(item, dir) {
    dir = String(dir); const path = await this.locate(item), to = dir + '/' + path.split('/').pop();
    if (to === path) throw new NasError('same-dir');
    if (await this.stat(to)) throw new NasError(414);
    await this.task('SYNO.FileStation.CopyMove', 3, { path: [path], dest_folder_path: dir, remove_src: true });
    if ((await this.stat(to))?.size !== item.size || await this.stat(path)) throw new NasError(1001);
    return { dir };
  }
  async remove(item) {
    const path = await this.locate(item);
    await this.task('SYNO.FileStation.Delete', 2, { path: [path], recursive: false });
    if (await this.stat(path)) throw new NasError(900);
    return true;
  }
  // NAS가 뒤에서 하는 일을 끝날 때까지 기다린다. 됐는지는 부른 쪽에서 파일을 보고 확인한다
  async task(api, max, params) {
    const { taskid } = await this.call(api, max, 'start', params).catch(inner), end = Date.now() + 600000;
    for (let wait = 100; ; wait = Math.min(wait * 1.5, 1500)) {
      let s; try { s = await this.call(api, max, 'status', { taskid }); } catch (e) { if (e.api && e.code === 599) return; inner(e); } // 599: 이미 끝나 목록에서 빠진 작업
      if (s.finished) return; if (Date.now() > end) throw new NasError('timeout');
      await new Promise(ok => setTimeout(ok, wait));
    }
  }
  /* 공유 링크. 링크를 아는 사람은 누구나 열 수 있으므로, 정한 비밀번호와 만료일이 정말 걸렸는지 다시 읽어 보고 아니면 없앤다.
     Photos의 사진은 공식 문서가 없는 Photos API로 앨범 하나를 만들어 한 링크로, 폴더와 그 밖의 파일은 공식 File Station API로 하나씩 공유한다 */
  // items: 사진이나 {name, folder: true, ref: {path} 또는 {ns, dir}}, o: {until: 'YYYY-MM-DD' 또는 '', password, download}
  async share(items, { until = '', password = '', download = true }) {
    if (until && !/^\d{4}-\d\d-\d\d$/.test(until) || password.length > 16) throw new NasError('share-option');
    const photos = items.filter(i => !i.ref.path && !i.folder), links = [], failed = [];
    // 연결이 끊긴 것이 아니면 나머지는 계속한다. 이미 만든 링크가 있으면 끊겨도 그것은 돌려준다
    const one = async (names, fn) => {
      try { links.push(await fn()); return true; } catch (e) {
        const lost = !(e instanceof NasError) || ['auth', 'signed-out', 'cert', 'network', 'timeout'].includes(e.code); if (lost && !links.length) throw e;
        failed.push({ names, code: e.code }); return !lost;
      }
    };
    if (photos.length && !await one(photos.map(p => p.name), () => this.shareAlbum(photos, { until, password, download }))) return { links, failed };
    for (const i of items) if ((i.ref.path || i.folder) && !await one([i.name], () => this.shareFile(i, { until, password }))) break;
    return { links, failed };
  }
  async shareFile(item, { until, password }) {
    const path = !item.folder ? await this.locate(item) : item.ref.path || await this.folderOf(item);
    const l = (await this.call('SYNO.FileStation.Sharing', 3, 'create', { path, password: password || undefined, date_expired: until || undefined })).links?.[0];
    if (!l || l.error || !l.id || !/^https?:/.test(l.url)) throw new NasError(l?.error || 'share-failed', { api: true });
    try {
      const got = await this.call('SYNO.FileStation.Sharing', 3, 'getinfo', { id: l.id });
      if (password && !got.has_password || until && !+String(got.date_expired || 0).slice(0, 4)) throw new NasError('share-option');
    } catch (e) { await this.unshare({ kind: 'file', id: l.id }).catch(left); throw e; }
    return { kind: 'file', id: l.id, url: l.url, name: item.name, until, password: !!password };
  }
  album(id) { return this.call('SYNO.Foto.Browse.Album', 1, 'get', { id: [+id], additional: ['sharing_info'] }).then(r => r.list?.[0]); }
  async shareAlbum(photos, { until, password, download }) {
    const now = new Date(), two = n => String(n).padStart(2, '0'), name = `포토잼 공유 ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}`;
    const made = await this.call('SYNO.Foto.Browse.NormalAlbum', 1, 'create', { name, item: photos.map(p => +p.ref.item) }), id = made.album?.id; if (id == null) throw new NasError('share-failed');
    try {
      if (made.error_list?.length || (made.album.item_count ?? photos.length) !== photos.length) throw new NasError('share-items');
      const s = await this.call('SYNO.Foto.Sharing.Passphrase', 1, 'set_shared', { policy: 'album', album_id: id, enabled: true }), role = download ? 'download' : 'view', end = until ? Math.floor(new Date(until + 'T23:59:59') / 1000) : 0;
      await this.call('SYNO.Foto.Sharing.Passphrase', 1, 'update', { passphrase: s.passphrase, password, expiration: end, permission: [{ action: 'update', role, member: { type: 'public' } }] });
      const got = (await this.album(id))?.additional?.sharing_info || {}, url = got.sharing_link || s.sharing_link;
      if (got.privacy_type !== 'public-' + role || !!got.enable_password !== !!password || (got.expiration || 0) !== end) throw new NasError('share-option');
      if (!/^https?:/.test(url)) throw new NasError('share-failed');
      return { kind: 'album', id, url, name, until, password: !!password, count: photos.length };
    } catch (e) { await this.dropAlbum(id).catch(left); throw e; }
  }
  // 앨범만 없어지고 안에 있던 사진은 그대로 남는다
  async dropAlbum(id) {
    try { await this.call('SYNO.Foto.Sharing.Passphrase', 1, 'set_shared', { policy: 'album', album_id: +id, enabled: false }); }
    finally { await this.call('SYNO.Foto.Browse.Album', 1, 'delete', { id: [+id] }); }
  }
  // 지금 열려 있는 링크 모두. DSM이나 시놀로지 포토에서 만든 것도 나온다
  async shares() {
    await this.ensure(); const day = s => { const d = new Date(s * 1000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, links = [];
    if (this.has('SYNO.Foto.Sharing.Passphrase')) for (let n = 0; ;) {
      const l = (await this.call('SYNO.Foto.Browse.Album', 2, 'list', { offset: n, limit: 500, sort_by: 'create_time', sort_direction: 'desc', additional: ['sharing_info'] })).list || []; n += l.length;
      for (const a of l) { const s = a.additional?.sharing_info; if (/^public-/.test(s?.privacy_type)) links.push({ kind: 'album', id: a.id, url: s.sharing_link, name: a.name, until: s.expiration ? day(s.expiration) : '', password: !!s.enable_password, count: a.item_count, over: !!s.is_expired }); }
      if (l.length < 500) break;
    }
    if (this.has('SYNO.FileStation.Sharing')) for (const l of (await this.call('SYNO.FileStation.Sharing', 3, 'list', { offset: 0, limit: 0 })).links || [])
      links.push({ kind: 'file', id: l.id, url: l.url, name: l.name || String(l.path).split('/').pop(), path: l.path, until: /^\d{4}/.test(l.date_expired) ? l.date_expired.slice(0, 10) : '', password: !!l.has_password, over: ['expired', 'broken'].includes(l.status) });
    return links;
  }
  async unshare({ kind, id }) {
    if (kind === 'file') { await this.call('SYNO.FileStation.Sharing', 3, 'delete', { id: String(id) }); return true; }
    const a = await this.album(id); if (!a) return true;
    if (a.type === 'normal' && MINE.test(a.name)) await this.dropAlbum(id); // 공유하려고 앱이 만든 앨범은 함께 없앤다
    else { // 원래 있던 앨범은 누구나 여는 링크만 끊고, 따로 초대한 사람은 그대로 둔다
      await this.call('SYNO.Foto.Sharing.Passphrase', 1, 'update', { passphrase: a.additional.sharing_info.passphrase, permission: [{ action: 'delete', member: { type: 'public' } }] });
      if (/^public-/.test((await this.album(id))?.additional?.sharing_info?.privacy_type)) throw new NasError('unshare-failed');
    }
    return true;
  }
  // 지운 사진이 정말 휴지통으로 가는지. 휴지통 폴더는 꺼진 뒤에도 남아 있을 수 있어서, 작은 시험 파일을 만들어 지워 보고 휴지통에서 찾는다.
  // 확인하지 못하면 false를 준다. 시험 파일은 휴지통에서도 치운다
  async bin(items) {
    const at = new Map(); for (const i of items) { const p = String(i.ref.path); at.set('/' + p.split('/')[1], parent(p)); }
    for (const [share, dir] of at) {
      const name = `포토잼 휴지통 확인 ${[...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join('')}.tmp`, path = dir + '/' + name, rest = path.slice(share.length); let found = '';
      const wipe = p => this.task('SYNO.FileStation.Delete', 2, { path: [p], recursive: false });
      try {
        await this.upload(dir, name, utf8('포토잼')); await wipe(path);
        for (const p of share === '/home' ? ['/home/#recycle' + rest, `/homes/#recycle/${this.auth.account}${rest}`] : [share + '/#recycle' + rest]) if (!found && await this.stat(p).catch(e => { if (e.api) return null; throw e; })) found = p;
      } catch (e) { if (!e.api) throw e; }
      if (!found) return false; await wipe(found).catch(() => {});
    }
    return true;
  }
  // 고른 사진이 있는 공유 폴더마다 휴지통이 보이는지. 휴지통을 관리자만 볼 수 있게 해 두면 있어도 안 보인다
  async recycle(items) {
    const shares = new Set(items.map(i => i.ref.path ? '/' + String(i.ref.path).split('/')[1] : i.ref.ns === 'SYNO.FotoTeam' ? '/photo' : '/home'));
    for (const s of shares) { let ok = false; for (const p of s === '/home' ? ['/home', '/homes'] : [s]) try { ok ||= !!(await this.stat(p + '/#recycle'))?.dir; } catch (e) { if (!e.api) throw e; } if (!ok) return false; }
    return true;
  }
}
const space = ref => { if (ref.ns !== 'SYNO.Foto' && ref.ns !== 'SYNO.FotoTeam') throw new NasError('denied'); return ref.ns; };
const ROOT = { 'SYNO.Foto': '/home/Photos', 'SYNO.FotoTeam': '/photo' }, parent = p => String(p).slice(0, String(p).lastIndexOf('/'));
const SIDE = '.photojam', HIDE = /^[@#]|^\.photojam$/; // 이어 쓰기 기록을 두는 폴더, 목록에 보여 주지 않는 폴더
const MINE = /^포토잼 공유 \d{4}-\d\d-\d\d \d\d:\d\d$/, left = () => { throw new NasError('share-left'); };
const goodName = n => !!n.trim() && !/[<>:"/\\|?*\u0000-\u001f]|^[.\s]|[.\s]$/.test(n) && utf8(n).length <= 255;
// 1200, 1000번대는 안에 든 번호가 진짜 이유다. 1003은 같은 이름이 있다는 뜻이다
const inner = e => { const c = e.api && (e.sub?.[0]?.code || e.code); throw c ? new NasError(c === 1003 ? 414 : c, { api: true }) : e; };
// 포토잼이 만든 영상(web/make.js). 카메라로 찍은 영상은 목록에 넣지 않는다. 맥에서 온 이름은 한글이 풀려 있어서 합친 뒤에 본다
const movie = n => /_포토잼( \(\d+\))?\.mp4$/i.test(String(n).normalize('NFC')), plays = n => movie(n) || /_포토잼( \(\d+\))?\.gif$/i.test(String(n).normalize('NFC'));
const PHOTO = /\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;

// 화면이 부르는 기능 전부. 오류의 종류가 화면까지 전해지도록 던지지 않고 {ok} 또는 {error:{code}}로 돌려준다.
// env: {load(), save(nas), canKeep(), seal(값), unseal(글), transport, device, onProgress(받은 양, 전체), session?: {load(), save(로그인 번호 또는 null)}}
function nasService(env) {
  let nas = null, round = 0; // round: 연결을 바꾸거나 끊을 때마다 오른다
  const cfg = () => env.load() || {}, set = o => env.save({ ...cfg(), ...o });
  const works = n => n.works || (n.work ? [n.work] : []); // 작업 폴더들. 0.6.0은 하나만 기억했다
  // on: 연결 정보를 넣어 두었는지. 비밀번호를 저장하지 않았거나 다시 로그인해야 해도 켜져 있고, 연결을 해제하면 꺼진다
  const info = () => { const n = cfg(); return { address: n.address || '', account: n.account || '', dir: n.dir || '', target: n.target || 'pc', place: n.place || null, work: n.work || null, works: works(n), ready: !!(nas || n.secret || env.session?.load()), on: !!(nas || n.secret || n.on || env.session?.load()), canKeep: env.canKeep() }; };
  const keep = async c => { if (env.canKeep()) set({ secret: await env.seal({ password: c.auth.password, deviceId: c.auth.deviceId }) }); };
  const kept = async n => { if (!n.secret || !env.canKeep()) return null; try { return await env.unseal(n.secret); } catch { return null; } };
  let making = null;
  const get = async () => {
    if (nas) return nas;
    making ??= (async () => {
      const r = round, n = cfg(), old = env.session?.load(), s = await kept(n); if (r !== round || !s?.password && !old?.sid) throw new NasError('signed-out');
      const c = new Nas({ address: n.address, account: n.account, pin: n.pin, device: env.device, ...s }, env.transport, () => keep(c).catch(() => {})); c.onSession = v => env.session?.save(v); if (old?.sid) { c.sid = old.sid; c.token = old.token || ''; } return nas = c;
    })().finally(() => { making = null; });
    return making;
  };
  const api = {
    info,
    async login(o) {
      const address = parseAddress(o.address), old = cfg(), same = old.address === address && old.account === o.account, saved = same ? await kept(old) : null;
      const c = new Nas({ address, account: String(o.account), password: String(o.password), deviceId: saved?.deviceId, device: env.device, pin: o.trust || (old.address === address ? old.pin : undefined) }, env.transport);
      try { await c.login(o.otp ? String(o.otp) : ''); } catch (e) { c.close(); throw e; }
      const prev = nas; nas = c; round++; prev?.logout(); c.onSession = v => env.session?.save(v); c.onSession({ account: c.auth.account, sid: c.sid, token: c.token });
      set({ address, account: c.auth.account, pin: c.auth.pin, secret: undefined, on: true, ...(!same && { dir: '', target: 'pc', place: undefined, work: undefined, works: undefined }) });
      if (o.keep) { await keep(c); c.onDevice = () => keep(c).catch(() => {}); }
      return info();
    },
    async logout() { const c = nas || (env.session?.load() ? await get().catch(() => null) : null), n = cfg(); nas = null; round++; env.session?.save(null); env.save({ address: n.address, account: n.account, pin: n.pin, dir: n.dir, place: n.place, work: n.work, works: n.works }); // 같은 계정으로 돌아오면 쓰던 폴더에서 이어 간다
      await c?.logout(); return info(); },
    spaces: async () => (await get()).spaces(),
    browse: async (space, id, offset) => (await get()).browse(space, id, offset),
    scan: async dir => (await get()).scan(dir),
    thumb: async (ref, big) => (await get()).thumb(ref, big),
    part: async (path, at, n) => (await get()).part(path, at, n),
    async open(ref, name) {
      let last = 0; const data = await (await get()).download(ref, (got, total) => { const t = Date.now(); if (t - last > 150) { last = t; env.onProgress(got, total); } });
      return { name: String(name).split(/[\\/]/).pop(), data };
    },
    folders: async dir => (await (await get()).files(dir, 0, 0)).folders,
    mkdir: async (parent, name) => (await get()).mkdir(parent, name),
    folderOf: async item => (await get()).folderOf(item),
    rename: async (item, name) => (await get()).rename(item, name),
    move: async (item, dir) => (await get()).move(item, dir),
    remove: async item => (await get()).remove(item),
    share: async (items, o) => (await get()).share(items, o),
    shares: async () => (await get()).shares(),
    unshare: async link => (await get()).unshare(link),
    bin: async items => (await get()).bin(items),
    bring: async (name, data, dir, time) => (await get()).bring(dir, name, data, time),
    recycle: async items => (await get()).recycle(items),
    notes: async dir => (await get()).notes(String(dir)),
    noteRead: async (dir, name) => (await get()).noteRead(String(dir), String(name)),
    noteWrite: async (dir, name, text) => (await get()).noteWrite(String(dir), String(name), String(text)),
    target(target, dir) { set({ target: ['nas', 'src'].includes(target) ? target : 'pc', ...(dir && { dir: String(dir) }) }); return info(); },
    // 마지막으로 사진을 불러온 곳. 저장하는 폴더(dir)와 따로 기억한다
    place(space, trail) { set({ place: { space: String(space), trail: trail.map(f => ({ id: f.id, name: String(f.name) })) } }); return info(); },
    // 왼쪽에 펼쳐 두는 작업 폴더와, 그 안에서 마지막으로 보던 폴더. 처음 보는 폴더면 목록에 더한다
    work(dir, at) { const w = { dir: String(dir), at: String(at || dir) }, l = works(cfg()); set({ work: w, works: l.some(x => x.dir === w.dir) ? l.map(x => x.dir === w.dir ? w : x) : [...l, w] }); return info(); },
    // 목록에서만 뺀다. NAS의 폴더는 건드리지 않는다
    unwork(dir) { const n = cfg(); set({ works: works(n).filter(x => x.dir !== dir), ...(n.work?.dir === dir && { work: undefined }) }); return info(); },
    // to를 주면 그 폴더에(원본이 있는 폴더), 아니면 정해 둔 저장 폴더에 넣는다
    async save(name, data, to) { const dir = to ? String(to) : cfg().dir; if (!dir) throw new NasError('no-dir'); return (await get()).save(dir, name, data); },
  };
  return Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, async (...a) => {
    try { return { ok: await fn(...a) }; }
    catch (e) {
      if (!(e instanceof NasError)) { console.error(e); return { error: { code: 'unknown' } }; }
      // 저장된 비밀번호가 더는 맞지 않으면 계속 시도하다 계정이 잠기지 않게 잊는다
      if (e.code === 'auth' && k !== 'login') { nas?.close(); nas = null; env.session?.save(null); set({ secret: undefined, on: true }); }
      return { error: { code: e.code, auth: e.auth, status: e.status, fingerprint: e.fingerprint, changed: e.changed } };
    }
  }]));
}
const all = { Nas, NasError, parseAddress, safeName, nasService, movie, plays };
if (typeof module === 'object' && module.exports) module.exports = all; else root.PhotojamSynology = all;
})(globalThis);

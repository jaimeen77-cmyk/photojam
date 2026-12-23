// 시놀로지 NAS와 통신한다: 로그인, Synology Photos 둘러보기, File Station 폴더 읽기와 저장.
// Synology Photos API는 공식 문서가 없어 공개된 조사 자료를 따랐다. File Station은 공식 문서를 따른다.
const http = require('node:http'), https = require('node:https'), tls = require('node:tls'), crypto = require('node:crypto');
const { safeName } = require('./files.js');

class NasError extends Error { constructor(code, extra) { super(String(code)); this.code = code; Object.assign(this, extra); } }

// "192.168.0.10", "nas.synology.me:5001", "https://photo.example.com" 모두 받는다. 적지 않으면 https와 5001을 쓴다.
function parseAddress(s) {
  s = String(s || '').trim(); if (!s) throw new NasError('address');
  const scheme = /^https?:\/\//i.test(s);
  let u; try { u = new URL(scheme ? s : 'https://' + s); } catch { throw new NasError('address'); }
  if (!u.hostname || u.username || u.password) throw new NasError('address');
  if (/(^|\.)quickconnect\.to$/i.test(u.hostname)) throw new NasError('quickconnect');
  if (!scheme) { if (u.port === '5000') u = new URL('http://' + u.host); else if (!/:\d+\/?$/.test(s)) u.port = '5001'; }
  return u.origin;
}

// 시놀로지는 처음에 자체 서명 인증서를 쓴다. 공인 인증서가 아니면 사용자가 허락한 지문과 같을 때만 연결하고,
// 확인이 끝나기 전에는 비밀번호를 포함해 아무것도 보내지 않는다.
class PinAgent extends https.Agent {
  constructor(pin) { super({ keepAlive: true, maxSockets: 6 }); this.pin = pin; }
  createConnection(o, cb) {
    const s = tls.connect({ ...o, servername: o.servername || undefined, rejectUnauthorized: false });
    let done = false; const end = (e, v) => { if (!done) { done = true; cb(e, v); } };
    s.once('secureConnect', () => {
      const fp = s.getPeerCertificate()?.fingerprint256;
      if (s.authorized || (fp && fp === this.pin)) return end(null, s);
      s.destroy(); end(new NasError('cert', { fingerprint: fp || '', changed: !!this.pin }));
    });
    s.once('error', end); s.setTimeout(15000, () => { if (!done) s.destroy(new NasError('timeout')); });
  }
}

const EXPIRED = new Set([106, 107, 119]);
const str = v => typeof v === 'number' ? String(v) : JSON.stringify(v);

class Nas {
  // auth: {address, account, password, deviceId, pin}
  constructor(auth, onDevice) {
    this.auth = auth; this.onDevice = onDevice; this.base = parseAddress(auth.address);
    this.mod = this.base.startsWith('https:') ? https : http;
    this.agent = this.mod === https ? new PinAgent(auth.pin) : new http.Agent({ keepAlive: true, maxSockets: 6 });
    this.api = null; this.sid = ''; this.token = ''; this.roots = {};
  }
  close() { this.agent.destroy(); }

  /* 요청 하나. 응답 본문을 Buffer로 돌려준다 */
  send(method, path, { headers = {}, body, onProgress, idle = 60000 } = {}) {
    return new Promise((ok, no) => {
      const h = { ...headers }; if (this.sid) h.Cookie = 'id=' + this.sid; if (this.token) h['X-SYNO-TOKEN'] = this.token;
      const len = [].concat(body || []).reduce((n, b) => n + b.length, 0); if (body) h['Content-Length'] = len;
      const req = this.mod.request(this.base + '/webapi/' + path, { method, headers: h, agent: this.agent }, res => {
        const parts = [], total = +res.headers['content-length'] || 0; let got = 0;
        res.on('data', d => { parts.push(d); got += d.length; onProgress?.(got, total); });
        res.on('error', no); res.on('aborted', () => no(new NasError('network')));
        res.on('end', () => {
          if (res.statusCode >= 300 && res.statusCode < 400) return no(new NasError(/^https:/i.test(res.headers.location || '') && this.mod === http ? 'use-https' : 'redirect'));
          if (res.statusCode !== 200) return no(new NasError('http', { status: res.statusCode }));
          ok({ data: Buffer.concat(parts), type: String(res.headers['content-type'] || '') });
        });
      });
      req.setTimeout(idle, () => req.destroy(new NasError('timeout')));
      req.on('error', e => no(e instanceof NasError ? e : new NasError(e.code === 'EPROTO' || /wrong version number|SSL/i.test(e.message) ? 'not-https' : 'network', { detail: e.code })));
      for (const b of [].concat(body || [])) req.write(b);
      req.end();
    });
  }
  static json(r) {
    let j; try { j = JSON.parse(r.data.toString('utf8')); } catch { throw new NasError('not-synology'); }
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
    await this.discover(); this.sid = this.token = '';
    const a = this.auth, { p, route, path } = this.form('SYNO.API.Auth', 7, 'login', { account: a.account, passwd: a.password, format: 'sid',
      enable_syno_token: 'yes', enable_device_token: 'yes', device_name: 'PhotoJam PC', otp_code: otp || undefined, device_id: otp ? undefined : a.deviceId || undefined });
    let d;
    try { d = Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: Buffer.from(p.toString()) })); }
    catch (e) { throw e.api ? new NasError('auth', { auth: e.code }) : e; }
    if (!d.sid) throw new NasError('not-synology');
    this.sid = d.sid; this.token = d.synotoken || '';
    const id = d.did || d.device_id; if (id && id !== a.deviceId) { a.deviceId = id; this.onDevice?.(id); }
  }
  ensure() { if (this.sid) return; this.logging ??= this.login().finally(() => { this.logging = null; }); return this.logging; }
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
      return Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: Buffer.from(this.auths(p).toString()) }));
    });
  }
  binary(name, max, method, params, o) {
    return this.retry(async () => {
      const { p, path } = this.form(name, max, method, params), r = await this.send('GET', path + '?' + this.auths(p), o);
      if (/json|text\//.test(r.type)) { Nas.json(r); throw new NasError('empty'); }
      return r;
    });
  }
  async logout() { if (this.sid) try { await this.call('SYNO.API.Auth', 7, 'logout'); } catch {} this.sid = ''; this.close(); }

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
      return { name: i.filename, size: i.filesize, time: i.time, ref: { ns: shared ? 'SYNO.FotoTeam' : 'SYNO.Foto', id: t.unit_id ?? i.id, key: t.cache_key || '', sm: t.sm !== 'broken' && !!t.cache_key } }; });
    return { folders, items, next: l.length === limit ? offset + limit : null };
  }
  async files(dir, offset, limit) {
    if (!dir) return { folders: (await this.call('SYNO.FileStation.List', 2, 'list_share', { offset: 0, limit: 0 })).shares.map(s => ({ id: s.path, name: s.name })), items: [], next: null };
    const list = (filetype, o, n, sort) => this.call('SYNO.FileStation.List', 2, 'list', { folder_path: dir, filetype, offset: o, limit: n, additional: ['size', 'time'], ...sort });
    const folders = offset ? [] : (await list('dir', 0, 0, { sort_by: 'name', sort_direction: 'asc' })).files.filter(f => !/^[@#]/.test(f.name)).map(f => ({ id: f.path, name: f.name }));
    const l = limit ? (await list('file', offset, limit, { sort_by: 'mtime', sort_direction: 'desc' })).files : [];
    return { folders, next: limit && l.length === limit ? offset + limit : null,
      items: l.filter(f => PHOTO.test(f.name)).map(f => ({ name: f.name, size: f.additional?.size, time: f.additional?.time?.mtime, ref: { path: f.path, sm: true } })) };
  }
  async thumb(ref) {
    const r = ref.path ? await this.binary('SYNO.FileStation.Thumb', 2, 'get', { path: String(ref.path), size: 'small' })
      : await this.binary(space(ref) + '.Thumbnail', 1, 'get', { id: +ref.id, cache_key: String(ref.key), type: 'unit', size: 'sm' });
    return r.data;
  }
  async download(ref, onProgress) {
    const r = ref.path ? await this.binary('SYNO.FileStation.Download', 2, 'download', { path: [String(ref.path)], mode: 'download' }, { onProgress })
      : await this.binary(space(ref) + '.Download', 1, 'download', { unit_id: [+ref.id], cache_key: String(ref.key) }, { onProgress });
    return r.data;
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
  upload(dir, name, data) {
    return this.retry(async () => {
      const { route, path } = this.form('SYNO.FileStation.Upload', 2, 'upload', {}), b = '----photojam' + crypto.randomBytes(16).toString('hex');
      const fields = { ...Object.fromEntries(new URLSearchParams(route)), _sid: this.sid, ...(this.token && { SynoToken: this.token }), path: dir, create_parents: 'false' };
      const head = Object.entries(fields).map(([k, v]) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join('')
        + `--${b}\r\nContent-Disposition: form-data; name="file"; filename="${name.replace(/["\r\n]/g, '_')}"\r\nContent-Type: application/octet-stream\r\n\r\n`;
      return Nas.json(await this.send('POST', path + '?' + route, { headers: { 'Content-Type': 'multipart/form-data; boundary=' + b }, body: [Buffer.from(head), data, Buffer.from(`\r\n--${b}--\r\n`)], idle: 180000 }));
    });
  }
}
const space = ref => { if (ref.ns !== 'SYNO.Foto' && ref.ns !== 'SYNO.FotoTeam') throw new NasError('denied'); return ref.ns; };
const PHOTO = /\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
module.exports = { Nas, NasError, parseAddress };

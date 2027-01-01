// PC에 있는 작업 폴더: 폴더 읽기, 작은 그림, 사진 읽기. 화면에는 어디서나 /로 나눈 경로를 넘기고, 고른 작업 폴더 밖은 읽지 않는다
const fs = require('node:fs'), path = require('node:path'), { movie, safeName } = require('./www/synology-core.js');
const PHOTO = /\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const PLAIN = /\.(jpe?g|png|webp|avif|bmp|gif)$/i;
const show = p => p.split(path.sep).join('/').replace(/\/+$/, ''); // D:\ 는 D: 로
const real = p => path.normalize(/^[a-z]:$/i.test(p) || !p ? p + '/' : p);

// 고른 폴더 안의 경로만 실제 경로로 바꿔 준다
function within(root, p) {
  const r = path.resolve(real(root)), f = path.resolve(real(String(p))), rel = path.relative(r, f);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw new Error('denied');
  return f;
}
// 추가한 작업 폴더 가운데 하나 안이면 된다
function any(roots, p) { for (const r of roots) try { return within(r, p); } catch {} throw new Error('denied'); }
const HIDE = /^[.$@#]|^System Volume Information$/; // 목록에 보여 주지 않는 폴더
// 사진이 든 폴더(at)와 그 작업 폴더(root). 추가한 작업 폴더(roots) 안이면 그 가운데 가장 가까운 것이고, 아니면 사진이 든 폴더 자체다
function home(roots, file) {
  const dir = path.dirname(path.resolve(file)); let best = null;
  for (const r of roots) { try { within(r, dir); } catch { continue; }
    const rel = show(path.relative(path.resolve(real(r)), dir)); if (rel.split('/').some(n => HIDE.test(n))) continue;
    if (!best || r.length > best.root.length) best = { root: r, at: rel ? r + '/' + rel : r }; }
  return best || { root: show(dir), at: show(dir) };
}
async function scan(dir) {
  const l = await fs.promises.readdir(dir, { withFileTypes: true }), at = show(dir), folders = [], items = [];
  for (const e of l) if (e.isDirectory() && !HIDE.test(e.name)) folders.push({ id: at + '/' + e.name, name: e.name });
  const files = l.filter(e => e.isFile() && (PHOTO.test(e.name) || movie(e.name)) && !e.name.startsWith('.'));
  for (let i = 0; i < files.length; i += 64) items.push(...(await Promise.all(files.slice(i, i + 64).map(async e => {
    try { const s = await fs.promises.stat(path.join(dir, e.name)); return { name: e.name, size: s.size, time: s.mtimeMs / 1000, ref: { path: at + '/' + e.name, pc: true } }; } catch { return null; } }))).filter(Boolean));
  return { folders, items };
}

// RAW 안에 카메라가 넣어 둔 JPEG를 꺼낸다. TIFF 계열(ARW, RW2, DNG, NEF, CR2 등)만 된다
async function preview(file, big) {
  const f = await fs.promises.open(file);
  try {
    const { size } = await f.stat(), read = async (at, n) => { if (at < 0 || n < 0 || at + n > size) throw new Error('range'); const b = Buffer.alloc(n); await f.read(b, 0, n, at); return b; };
    const h = await read(0, 8), le = h[0] === 0x49; if (!(le && h[1] === 0x49) && !(h[0] === 0x4d && h[1] === 0x4d)) return null;
    const u16 = (b, o) => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = (b, o) => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
    const todo = [u32(h, 4)], seen = new Set(), jpegs = []; let turn = 1;
    while (todo.length && seen.size < 12) {
      const at = todo.shift(); if (!at || seen.has(at)) continue; seen.add(at);
      try {
        const n = u16(await read(at, 2), 0), b = await read(at + 2, n * 12 + 4); let start = 0, len = 0;
        for (let i = 0; i < n; i++) { const o = i * 12, tag = u16(b, o), type = u16(b, o + 2), c = u32(b, o + 4), v = type === 3 ? u16(b, o + 8) : u32(b, o + 8);
          if (tag === 0x112 && seen.size === 1) turn = v; else if (tag === 0x201) start = v; else if (tag === 0x202) len = v; else if (tag === 0x2e && c > 4) { start = v; len = c; }
          else if (tag === 0x14a) { if (c === 1) todo.push(v); else { const s = await read(v, Math.min(c, 8) * 4); for (let k = 0; k < s.length; k += 4) todo.push(u32(s, k)); } } }
        if (start && len) jpegs.push([start, len]); todo.push(u32(b, n * 12));
      } catch (e) { if (e.message !== 'range') throw e; }
    }
    // 너무 작은 것(160px, big이면 640px)보다는 크고, 그중 가장 작은 것
    jpegs.sort((a, b) => a[1] - b[1]); const pick = jpegs.find(j => j[1] > (big ? 60000 : 30000)) || jpegs.at(-1); if (!pick) return null;
    const data = await read(...pick); return data[0] === 0xff && data[1] === 0xd8 ? { data, turn } : null;
  } finally { await f.close(); }
}
// big: true면 큰 그림(JPEG는 원본 그대로), 숫자면 긴 변이 그만한 그림
// {data, turn}: turn은 화면이 돌려야 할 방향(TIFF 값), 0이면 그림에 적힌 대로
async function thumb(file, native, big) {
  if (!PLAIN.test(file)) { const p = await preview(file, big).catch(() => null); if (p) return p; }
  if (process.platform === 'win32' && !(big === true && PLAIN.test(file))) try { const n = big === true ? 1280 : big || 320, i = await native.createThumbnailFromPath(file, { width: n, height: n }); if (!i.isEmpty()) return { data: i.toJPEG(85), turn: 0 }; } catch {}
  return PLAIN.test(file) ? { data: await fs.promises.readFile(file), turn: 0 } : null;
}
// 파일의 at부터 n바이트. 파일이 짧으면 있는 만큼만
async function part(file, at, n) {
  const f = await fs.promises.open(file);
  try { const b = Buffer.alloc(Math.max(1, Math.min(4 << 20, Math.floor(n)))), { bytesRead } = await f.read(b, 0, b.length, Math.max(0, Math.floor(at))); return b.subarray(0, bytesRead); }
  finally { await f.close(); }
}
// 사진을 dir로 옮긴다. 같은 이름이 있으면 옮기지 않고, 새 자리에 온전히 들어간 것을 확인한 뒤에만 원본을 지운다
const fail = code => Object.assign(new Error(code), { code });
async function move(file, dir) {
  const to = path.join(dir, path.basename(file)), was = await fs.promises.stat(file); if (!was.isFile()) throw fail('ENOENT');
  if (path.resolve(path.dirname(file)) === path.resolve(dir)) throw fail('same-dir');
  await (await fs.promises.open(to, 'wx')).close(); // 이름을 먼저 맡아 두어, 그 사이 생긴 파일도 덮어쓰지 않는다
  const undo = async e => { if ((await fs.promises.stat(file).catch(() => null))?.size === was.size) await fs.promises.unlink(to).catch(() => {}); throw e; }; // 원본이 그대로 있을 때만 새 자리를 치운다
  try { await fs.promises.rename(file, to); return path.basename(to); } catch (e) { if (e.code !== 'EXDEV') return undo(e); }
  try { // 다른 드라이브로는 복사하고 확인한 뒤에 원본을 지운다
    await fs.promises.copyFile(file, to); await fs.promises.utimes(to, was.atime, was.mtime); if ((await fs.promises.stat(to)).size !== was.size) throw fail('short');
    await fs.promises.unlink(file); return path.basename(to);
  } catch (e) { return undo(e); }
}
// 사진을 dir에 복사한다. 원본은 건드리지 않는다. 같은 이름이 있으면 복사하지 않고, 덜 복사된 파일은 남기지 않는다
async function copy(file, dir) {
  const to = path.join(dir, path.basename(file)), was = await fs.promises.stat(file); if (!was.isFile()) throw fail('ENOENT');
  if (path.resolve(path.dirname(file)) === path.resolve(dir)) throw fail('same-dir');
  await (await fs.promises.open(to, 'wx')).close();
  try { await fs.promises.copyFile(file, to); await fs.promises.utimes(to, was.atime, was.mtime); if ((await fs.promises.stat(to)).size !== was.size) throw fail('short'); return path.basename(to); }
  catch (e) { await fs.promises.unlink(to).catch(() => {}); throw e; }
}
// 시놀로지에서 받은 사진을 이름 그대로 넣는다. time: 파일 날짜(밀리초)
async function put(name, data, dir, time) {
  name = String(name); if (name !== path.basename(name) || safeName(name) !== name) throw fail('name');
  const to = path.join(dir, name), h = await fs.promises.open(to, 'wx');
  try { await h.writeFile(data); await h.close(); if (time > 0) await fs.promises.utimes(to, new Date(), new Date(time)); if ((await fs.promises.stat(to)).size !== data.length) throw fail('short'); return name; }
  catch (e) { await h.close().catch(() => {}); await fs.promises.unlink(to).catch(() => {}); throw e; }
}
// 휴지통으로 보낸다. 휴지통이 없는 드라이브면 지우지 않고 실패한다(윈도우의 일렉트론이 그렇게 한다)
async function trash(file, shell) {
  if (!(await fs.promises.stat(file)).isFile()) throw fail('ENOENT');
  await shell.trashItem(file).catch(e => { console.error(e.message); throw fail('trash'); });
  if (await fs.promises.stat(file).then(() => true, () => false)) throw fail('trash');
  return true;
}
// 실패한 까닭을 화면에 넘길 말로
const why = e => ({ ENOENT: 'gone', EEXIST: 'exists', EPERM: 'locked', EACCES: 'locked', EBUSY: 'locked', EROFS: 'locked', ENOSPC: 'full', trash: 'trash', name: 'name', 'same-dir': 'same-dir' })[e.code] || 'failed';
const isPhoto = p => PHOTO.test(p);
module.exports = { move, copy, put, trash, why, isPhoto, scan, thumb, part, preview, within, any, home, show, real };

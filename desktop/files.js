// 보정한 사진을 폴더에 쓴다. 이미 있는 파일은 절대 덮어쓰지 않는다.
const fs = require('node:fs/promises'), path = require('node:path');

// 이름에 경로나 윈도우에서 못 쓰는 글자가 섞여 있어도 폴더 밖으로 나가지 않게 한다
function safeName(name) {
  const s = String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(-180);
  return s || '사진.jpg';
}

async function saveNew(dir, name, data) {
  await fs.mkdir(dir, { recursive: true });
  const { name: base, ext } = path.parse(safeName(name));
  for (let i = 1; ; i++) {
    const file = path.join(dir, base + (i > 1 ? ` (${i})` : '') + ext);
    let h;
    try { h = await fs.open(file, 'wx'); } catch (e) { if (e.code === 'EEXIST' && i < 10000) continue; throw e; }
    try { await h.writeFile(data); await h.close(); return file; }
    catch (e) { await h.close().catch(() => {}); await fs.unlink(file).catch(() => {}); throw e; }
  }
}
module.exports = { saveNew, safeName };

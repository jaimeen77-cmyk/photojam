// 보정한 사진을 폴더에 쓴다. 이미 있는 파일은 절대 덮어쓰지 않는다.
const fs = require('node:fs/promises'), path = require('node:path'), { safeName } = require('./www/synology-core.js');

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
module.exports = { saveNew };

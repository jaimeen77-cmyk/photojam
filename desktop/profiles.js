// 이 PC에 깔린 어도비 프로그램(라이트룸, DNG Converter 등)의 카메라 프로필(.dcp)을 찾아 읽기만 한다
const fs = require('node:fs/promises'), path = require('node:path');
const key = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const list = d => fs.readdir(d, { withFileTypes: true }).catch(() => []);

// 앞에 있는 폴더의 프로필이 먼저다. own: 사용자가 직접 넣은 프로필이라 폴더 이름에 규칙이 없다
async function roots(env = process.env) {
  const out = []; if (env.APPDATA) out.push({ dir: path.join(env.APPDATA, 'Adobe', 'CameraRaw', 'CameraProfiles'), own: true });
  for (const p of new Set([env.ProgramW6432, env.ProgramFiles].filter(Boolean))) for (const e of (await list(path.join(p, 'Adobe'))).sort((a, b) => /lightroom classic/i.test(b.name) - /lightroom classic/i.test(a.name))) if (e.isDirectory()) out.push({ dir: path.join(p, 'Adobe', e.name, 'Resources', 'CameraProfiles') });
  if (env.ProgramData) out.push({ dir: path.join(env.ProgramData, 'Adobe', 'CameraRaw', 'CameraProfiles') });
  return out;
}
async function files(dir, depth = 3) {
  const out = []; for (const e of await list(dir)) { const p = path.join(dir, e.name); if (e.isDirectory() && depth) out.push(...await files(p, depth - 1)); else if (e.isFile() && /\.dcp$/i.test(e.name)) out.push(p); } return out;
}
// model: "Sony ILCE-1M2"처럼 회사와 기종. 프로필 안에 적힌 기종은 화면 쪽(web/profile.js)에서 다시 확인한다
async function find(model, env) {
  const m = key(model), got = new Set(); if (!m) return [];
  for (const { dir, own } of await roots(env)) {
    if (own) { for (const f of (await files(dir)).slice(0, 300)) got.add(f); continue; }
    for (const e of await list(path.join(dir, 'Camera'))) if (e.isDirectory() && key(e.name) === m) for (const f of await files(path.join(dir, 'Camera', e.name), 0)) got.add(f);
    for (const e of await list(path.join(dir, 'Adobe Standard'))) if (e.isFile() && /\.dcp$/i.test(e.name) && key(e.name.replace(/ Adobe Standard.*$/i, '')) === m) got.add(path.join(dir, 'Adobe Standard', e.name));
  }
  return (await Promise.all([...got].map(async f => (await fs.stat(f)).size < 8e6 ? fs.readFile(f) : null).map(p => p.catch(() => null)))).filter(Boolean);
}
module.exports = { find };

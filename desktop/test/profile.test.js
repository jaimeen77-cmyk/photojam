// 카메라 프로필(.dcp) 읽기와 PC에서 찾기. 어도비 파일은 저장소에 넣을 수 없으므로 같은 형식의 파일을 직접 만들어 쓴다
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
global.self = global; require('../../web/profile.js'); const { find } = require('../profiles.js');

const PRO = [.7976749, .1351917, .0313534, .2880402, .7118741, .0000857, 0, 0, .82521];
// look(채도 번호, 색조 번호, 밝기 번호) → [색조 이동(도), 채도 배율, 밝기 배율]
function dcp({ name, model, ev = null, curve, look, fm = PRO, cm = [1, 0, 0, 0, 1, 0, 0, 0, 1] }) {
  const tags = [], f32 = a => Buffer.from(Float32Array.from(a).buffer), rat = a => Buffer.concat(a.map(v => { const b = Buffer.alloc(8); b.writeInt32LE(Math.round(v * 1e6), 0); b.writeInt32LE(1e6, 4); return b; })), str = s => Buffer.from(s + '\0'), u32 = a => Buffer.from(Uint32Array.from(a).buffer);
  tags.push([50708, 2, str(model)], [50721, 10, rat(cm)], [50778, 3, Buffer.from([21, 0])], [50936, 2, str(name)]);
  if (curve) tags.push([50940, 11, f32(curve)]); if (fm) tags.push([50964, 10, rat(fm)]);
  if (look) { const [h, s, v] = [6, 2, 2], d = []; for (let z = 0; z < v; z++) for (let y = 0; y < h; y++) for (let x = 0; x < s; x++) d.push(...look(x, y, z)); tags.push([50981, 4, u32([h, s, v])], [50982, 11, f32(d)], [51108, 4, u32([1])]); }
  if (ev !== null) tags.push([51109, 10, rat([ev])]);
  const n = tags.length, ifd = Buffer.alloc(2 + n * 12 + 4), tail = []; let at = 8 + ifd.length; ifd.writeUInt16LE(n, 0);
  tags.forEach(([t, ty, b], i) => { const o = 2 + i * 12; ifd.writeUInt16LE(t, o); ifd.writeUInt16LE(ty, o + 2); ifd.writeUInt32LE(b.length / { 2: 1, 3: 2, 4: 4, 10: 8, 11: 4 }[ty], o + 4); if (b.length <= 4) b.copy(ifd, o + 8); else { ifd.writeUInt32LE(at, o + 8); const q = Buffer.concat([b, Buffer.alloc(b.length % 2)]); tail.push(q); at += q.length; } });
  return Buffer.concat([Buffer.from([0x49, 0x49, 0x52, 0x43, 8, 0, 0, 0]), ifd, ...tail]);
}
module.exports = { dcp };
if (require.main !== module) return;

(async () => {
  const P = PhotoProfile, ab = b => new Uint8Array(b).buffer, near = (a, b, e = 1e-3) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < e, a + ' ≠ ' + b));
  const by = (m, v) => [0, 1, 2].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
  const buf = ab(dcp({ name: 'Camera SH v2', model: 'Sony ILCE-1M2', ev: -.15, curve: [0, 0, .5, .7, 1, 1], look: () => [10, 1, 1] }));
  const h = P.head(buf), p = P.parse(buf); assert.equal(h.name, 'Camera SH v2'); assert.equal(h.model, 'Sony ILCE-1M2'); assert.deepEqual([p.look.h, p.look.s, p.look.v, p.lookEnc], [6, 2, 2, true]);
  // 회색은 회색으로 남고, 카메라 스타일 프로필은 기본 노출 보정이 0이 된다
  const cam = { m: [1.5, -.3, -.2, -.1, 1.5, -.4, 0, -.4, 1.4], mul: [2300, 1024, 1600] }, d = P.develop(p, cam, P.lift([h]));
  near(by(d.from, by(d.to, [.4, .4, .4])), [.4, .4, .4]); near([d.ev], [0]); assert.ok(Math.abs(d.curve[Math.round(Math.sqrt(.5) * 1023)] - .7) < .002); assert.equal(d.curve[0], 0); assert.ok(Math.abs(d.curve[1023] - 1) < 1e-6);
  // 카메라의 색 그대로가 ProPhoto라고 적힌 프로필이면 카메라 값이 그대로 나와야 한다
  near(by(d.to, by(cam.m, [.6, .2, .1])), [.6, .2, .1]);
  // 전용 행렬이나 곡선이 없는 프로필도 회색을 지킨다
  const q = P.develop(P.parse(ab(dcp({ name: 'Adobe Standard', model: 'X', fm: null, cm: [.7, -.2, 0, -.5, 1.3, .2, -.1, .1, .7] }))), cam, .35); near(by(q.from, by(q.to, [.4, .4, .4])), [.4, .4, .4], .01); near([q.ev], [.35]); for (let i = 1; i < 1024; i++) assert.ok(q.curve[i] >= q.curve[i - 1]);
  const L = ['Camera PT', 'Camera SH v2'].map(name => ({ name })); assert.equal(P.find(L, 'Camera PT v2').name, 'Camera PT'); assert.equal(P.find(L, 'Camera SH').name, 'Camera SH v2'); assert.equal(P.find(L, 'Camera ST'), null); assert.equal(P.label('Camera SH v2'), '카메라 SH v2');
  for (const bad of [Buffer.alloc(0), Buffer.from('not a profile'), dcp({ name: 'a', model: 'b' }).subarray(0, 60)]) assert.throws(() => P.parse(ab(bad)));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-dcp-')), put = (f, name, model) => { const p = path.join(tmp, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dcp({ name, model })); };
  const lr = 'pf/Adobe/Adobe Lightroom Classic/Resources/CameraProfiles/'; put(lr + 'Camera/Sony ILCE-9/Sony ILCE-9 Camera Standard.dcp', 'Camera Standard', 'Sony ILCE-9'); put(lr + 'Camera/Sony ILCE-9M2/x.dcp', 'Camera ST', 'Sony ILCE-9M2');
  put(lr + 'Adobe Standard/Sony ILCE-9 Adobe Standard.dcp', 'Adobe Standard', 'Sony ILCE-9'); put(lr + 'Adobe Standard/Sony ILCE-9M2 Adobe Standard.dcp', 'Adobe Standard', 'Sony ILCE-9M2'); put('ro/Adobe/CameraRaw/CameraProfiles/mine/내 색.dcp', '내 색', 'Sony ILCE-9');
  const env = { ProgramFiles: path.join(tmp, 'pf'), ProgramData: path.join(tmp, '없는 폴더'), APPDATA: path.join(tmp, 'ro') };
  assert.deepEqual((await find('Sony ILCE-9', env)).map(b => P.head(ab(b)).name), ['내 색', 'Camera Standard', 'Adobe Standard']); assert.equal((await find('', env)).length, 0); assert.equal((await find('../..', {})).length, 0);
  fs.rmSync(tmp, { recursive: true }); console.log('카메라 프로필 읽기와 찾기 확인 완료');
})().catch(e => { console.error(e); process.exit(1); });

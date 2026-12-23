// PC 작업 폴더: 폴더 밖 막기, 목록, RAW 안의 작은 그림
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { scan, thumb, part, preview, within, any, show } = require('../local.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(40000)]);
test('고른 폴더 밖은 읽지 않는다', () => {
  const r = show(tmp); assert.equal(within(r, r + '/a/b.jpg'), path.join(tmp, 'a', 'b.jpg')); assert.equal(within(r, r), path.resolve(tmp)); assert.ok(within(r, r + '/..사진/a.jpg'));
  for (const p of [r + '/../x', r + 'x/a.jpg', '/', '']) assert.throws(() => within(r, p), /denied/, p);
});
test('추가한 작업 폴더 가운데 하나 안이면 읽는다', () => { assert.equal(any(['/a', '/b'], '/b/c.jpg'), path.resolve('/b/c.jpg')); for (const l of [[], ['/a']]) assert.throws(() => any(l, '/b/c.jpg'), /denied/); });
test('하위 폴더와 사진만 준다', async () => {
  fs.mkdirSync(path.join(tmp, '봄')); fs.mkdirSync(path.join(tmp, '.숨김')); fs.writeFileSync(path.join(tmp, 'a.JPG'), 'abc'); fs.writeFileSync(path.join(tmp, '메모.txt'), 'x');
  const r = await scan(tmp); assert.deepEqual(r.folders, [{ id: show(tmp) + '/봄', name: '봄' }]); assert.deepEqual(r.items.map(i => [i.name, i.size, i.ref]), [['a.JPG', 3, { path: show(tmp) + '/a.JPG', pc: true }]]); assert.ok(r.items[0].time > 1e9);
});
test('RAW에서 카메라가 넣은 그림과 방향을 꺼낸다', async () => {
  const b = Buffer.alloc(8 + 2 + 36 + 4); b.write('II*\0', 0, 'latin1'); b.writeUInt32LE(8, 4); b.writeUInt16LE(3, 8);
  [[0x112, 3, 1, 6], [0x201, 4, 1, b.length], [0x202, 4, 1, jpeg.length]].forEach(([t, k, c, v], i) => { const o = 10 + i * 12; b.writeUInt16LE(t, o); b.writeUInt16LE(k, o + 2); b.writeUInt32LE(c, o + 4); b.writeUInt32LE(v, o + 8); });
  const f = path.join(tmp, 'x.arw'); fs.writeFileSync(f, Buffer.concat([b, jpeg])); const r = await thumb(f); assert.equal(r.turn, 6); assert.deepEqual(r.data, jpeg);
  const big = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(200000)]); // 큰 그림은 둘째 목록에 있다
  const ifd = Buffer.alloc(2 + 24 + 4); ifd.writeUInt16LE(2, 0); [[0x201, b.length + jpeg.length + ifd.length], [0x202, big.length]].forEach(([t, v], i) => { const o = 2 + i * 12; ifd.writeUInt16LE(t, o); ifd.writeUInt16LE(4, o + 2); ifd.writeUInt32LE(1, o + 4); ifd.writeUInt32LE(v, o + 8); });
  const head = Buffer.concat([b, jpeg]); head.writeUInt32LE(head.length, 8 + 2 + 36); fs.writeFileSync(f, Buffer.concat([head, ifd, big])); assert.deepEqual((await thumb(f)).data, jpeg); assert.deepEqual((await thumb(f, null, true)).data, big, '얼굴을 찾을 때는 큰 그림');
  fs.writeFileSync(f, b); await assert.rejects(preview(f), /range/, '잘린 파일'); fs.writeFileSync(f, 'II'); await assert.rejects(preview(f));
});
test('파일의 일부만 읽는다', async () => { const f = path.join(tmp, 'p.jpg'); fs.writeFileSync(f, '0123456789'); assert.equal((await part(f, 0, 4)).toString(), '0123'); assert.equal((await part(f, 8, 100)).toString(), '89'); assert.equal((await part(f, 50, 10)).length, 0); });
if (process.env.PHOTOJAM_RAWS) test('실제 RAW', async () => { for (const n of fs.readdirSync(process.env.PHOTOJAM_RAWS)) { const r = await preview(path.join(process.env.PHOTOJAM_RAWS, n)); assert.ok(r, n); console.log(n, r.turn, r.data.length); } });
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

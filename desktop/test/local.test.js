// PC 작업 폴더: 폴더 밖 막기, 목록, RAW 안의 작은 그림
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { move, copy, put, trash, why, scan, thumb, part, preview, within, any, home, show } = require('../local.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(40000)]);
test('고른 폴더 밖은 읽지 않는다', () => {
  const r = show(tmp); assert.equal(within(r, r + '/a/b.jpg'), path.join(tmp, 'a', 'b.jpg')); assert.equal(within(r, r), path.resolve(tmp)); assert.ok(within(r, r + '/..사진/a.jpg'));
  for (const p of [r + '/../x', r + 'x/a.jpg', '/', '']) assert.throws(() => within(r, p), /denied/, p);
});
test('추가한 작업 폴더 가운데 하나 안이면 읽는다', () => { assert.equal(any(['/a', '/b'], '/b/c.jpg'), path.resolve('/b/c.jpg')); for (const l of [[], ['/a']]) assert.throws(() => any(l, '/b/c.jpg'), /denied/); });
test('하위 폴더와 사진만 준다', async () => {
  fs.mkdirSync(path.join(tmp, '봄')); fs.mkdirSync(path.join(tmp, '.숨김')); fs.writeFileSync(path.join(tmp, 'a.JPG'), 'abc'); fs.writeFileSync(path.join(tmp, '메모.txt'), 'x');
  for (const n of ['a_포토잼.mp4', 'a_포토잼 (2).mp4', '캠코더.mp4']) fs.writeFileSync(path.join(tmp, n), 'v'); assert.deepEqual((await scan(tmp)).items.map(i => i.name).filter(n => /mp4$/.test(n)).sort(), ['a_포토잼 (2).mp4', 'a_포토잼.mp4']); for (const n of fs.readdirSync(tmp)) if (/mp4$/.test(n)) fs.rmSync(path.join(tmp, n)); // 포토잼이 만든 영상만 보인다
  const r = await scan(tmp); assert.deepEqual(r.folders, [{ id: show(tmp) + '/봄', name: '봄' }]); assert.deepEqual(r.items.map(i => [i.name, i.size, i.ref]), [['a.JPG', 3, { path: show(tmp) + '/a.JPG', pc: true }]]); assert.ok(r.items[0].time > 1e9);
});
test('RAW에서 카메라가 넣은 그림과 방향을 꺼낸다', async () => {
  const b = Buffer.alloc(8 + 2 + 36 + 4); b.write('II*\0', 0, 'latin1'); b.writeUInt32LE(8, 4); b.writeUInt16LE(3, 8);
  [[0x112, 3, 1, 6], [0x201, 4, 1, b.length], [0x202, 4, 1, jpeg.length]].forEach(([t, k, c, v], i) => { const o = 10 + i * 12; b.writeUInt16LE(t, o); b.writeUInt16LE(k, o + 2); b.writeUInt32LE(c, o + 4); b.writeUInt32LE(v, o + 8); });
  const f = path.join(tmp, 'x.arw'); fs.writeFileSync(f, Buffer.concat([b, jpeg])); const r = await thumb(f); assert.equal(r.turn, 6); assert.deepEqual(r.data, jpeg);
  const big = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(200000)]); // 큰 그림은 둘째 목록에 있다
  const ifd = Buffer.alloc(2 + 24 + 4); ifd.writeUInt16LE(2, 0); [[0x201, b.length + jpeg.length + ifd.length], [0x202, big.length]].forEach(([t, v], i) => { const o = 2 + i * 12; ifd.writeUInt16LE(t, o); ifd.writeUInt16LE(4, o + 2); ifd.writeUInt32LE(1, o + 4); ifd.writeUInt32LE(v, o + 8); });
  const head = Buffer.concat([b, jpeg]); head.writeUInt32LE(head.length, 8 + 2 + 36); fs.writeFileSync(f, Buffer.concat([head, ifd, big])); assert.deepEqual((await thumb(f)).data, jpeg); assert.deepEqual((await thumb(f, null, true)).data, big, '얼굴을 찾을 때는 큰 그림'); assert.deepEqual((await thumb(f, null, 800)).data, big, '크게 보는 목록에서도');
  fs.writeFileSync(f, b); await assert.rejects(preview(f), /range/, '잘린 파일'); fs.writeFileSync(f, 'II'); await assert.rejects(preview(f));
});
test('밖에서 연 사진의 작업 폴더를 찾는다', () => {
  const p = (...a) => path.join(tmp, ...a), s = (...a) => show(p(...a));
  assert.deepEqual(home([], p('가', '1.arw')), { root: s('가'), at: s('가') }); assert.deepEqual(home([s('가')], p('가', '1.arw')), { root: s('가'), at: s('가') });
  assert.deepEqual(home([s('가'), s('가', '나')], p('가', '나', '다', '1.arw')), { root: s('가', '나'), at: s('가', '나', '다') }, '가장 가까운 작업 폴더');
  assert.deepEqual(home([s('가')], p('가나', '1.arw')), { root: s('가나'), at: s('가나') }, '이름의 앞만 같은 폴더'); assert.deepEqual(home([s('가')], p('가', '.숨김', '1.arw')), { root: s('가', '.숨김'), at: s('가', '.숨김') }, '목록에 안 나오는 폴더');
});
test('파일의 일부만 읽는다', async () => { const f = path.join(tmp, 'p.jpg'); fs.writeFileSync(f, '0123456789'); assert.equal((await part(f, 0, 4)).toString(), '0123'); assert.equal((await part(f, 8, 100)).toString(), '89'); assert.equal((await part(f, 50, 10)).length, 0); });
test('옮길 때 덮어쓰지 않고, 실패하면 원본이 남는다', async () => {
  const a = path.join(tmp, '옮김 1'), b = path.join(tmp, '옮김 2'), f = path.join(a, 'm.jpg'), to = path.join(b, 'm.jpg'), old = new Date(1600000000000), P = fs.promises, { rename, copyFile, unlink } = P; fs.mkdirSync(a); fs.mkdirSync(b);
  const put = () => { fs.writeFileSync(f, '원본'); fs.utimesSync(f, old, old); }, is = (p, t) => assert.equal(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null, t), code = c => e => why(e) === c;
  put(); await move(f, b); is(f, null); is(to, '원본'); put(); fs.writeFileSync(to, '다른 사진'); await assert.rejects(move(f, b), code('exists')); is(f, '원본'); is(to, '다른 사진'); fs.unlinkSync(to);
  await assert.rejects(move(f, a), code('same-dir')); is(f, '원본'); await assert.rejects(move(path.join(a, '없음.jpg'), b), code('gone')); assert.deepEqual(fs.readdirSync(b), []);
  const err = c => async () => { throw Object.assign(new Error(c), { code: c }); };
  try {
    P.rename = err('EPERM'); await assert.rejects(move(f, b), code('locked')); is(f, '원본'); is(to, null);
    P.rename = err('EXDEV'); P.copyFile = async (x, y) => fs.writeFileSync(y, '원'); await assert.rejects(move(f, b), code('failed'), '덜 복사되면 원본을 지우지 않는다'); is(f, '원본'); is(to, null);
    P.copyFile = copyFile; let once = true; P.unlink = async p => { if (p === f && once) { once = false; return err('EBUSY')(); } return unlink(p); }; await assert.rejects(move(f, b), code('locked')); is(f, '원본'); is(to, null);
    P.unlink = unlink; await move(f, b); is(f, null); is(to, '원본'); assert.equal(fs.statSync(to).mtimeMs, old.getTime(), '날짜가 그대로다');
    // 옮긴 뒤에 답만 끊긴 경우: 하나 남은 파일을 지우지 않는다
    fs.unlinkSync(to); put(); P.rename = async (x, y) => { await rename(x, y); return err('EIO')(); }; await assert.rejects(move(f, b)); is(f, null); is(to, '원본');
  } finally { Object.assign(P, { rename, copyFile, unlink }); }
  await assert.rejects(trash(to, { trashItem: err('x') }), code('trash')); is(to, '원본'); await assert.rejects(trash(to, { trashItem: async () => {} }), code('trash')); await trash(to, { trashItem: unlink }); is(to, null);
});
test('시놀로지에서 받은 사진을 이름 그대로 넣고 덮어쓰지 않는다', async () => {
  const d = path.join(tmp, '받음'), f = path.join(d, '새.jpg'), old = 1600000000000; fs.mkdirSync(d); assert.equal(await put('새.jpg', Buffer.from('사진'), d, old), '새.jpg'); assert.equal(fs.readFileSync(f, 'utf8'), '사진'); assert.equal(fs.statSync(f).mtimeMs, old);
  await assert.rejects(put('새.jpg', Buffer.from('다른'), d, old), e => why(e) === 'exists'); assert.equal(fs.readFileSync(f, 'utf8'), '사진'); for (const n of ['../밖.jpg', 'a/b.jpg', 'a:b.jpg', '']) await assert.rejects(put(n, Buffer.from('x'), d, old), e => why(e) === 'name'); assert.deepEqual(fs.readdirSync(d), ['새.jpg']);
});
test('복사할 때 원본을 건드리지 않고 덮어쓰지 않는다', async () => {
  const a = path.join(tmp, '복사 1'), b = path.join(tmp, '복사 2'), f = path.join(a, 'c.jpg'), to = path.join(b, 'c.jpg'), old = new Date(1600000000000), P = fs.promises, { copyFile } = P; fs.mkdirSync(a); fs.mkdirSync(b); fs.writeFileSync(f, '원본'); fs.utimesSync(f, old, old);
  const is = (p, t) => assert.equal(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null, t), code = c => e => why(e) === c;
  assert.equal(await copy(f, b), 'c.jpg'); is(f, '원본'); is(to, '원본'); assert.equal(fs.statSync(to).mtimeMs, old.getTime(), '날짜가 그대로다');
  fs.writeFileSync(to, '다른 사진'); await assert.rejects(copy(f, b), code('exists')); is(f, '원본'); is(to, '다른 사진'); fs.unlinkSync(to);
  await assert.rejects(copy(f, a), code('same-dir')); is(f, '원본'); await assert.rejects(copy(path.join(a, '없음.jpg'), b), code('gone'));
  try { P.copyFile = async (x, y) => fs.writeFileSync(y, '원'); await assert.rejects(copy(f, b), code('failed')); is(f, '원본'); is(to, null, '덜 복사된 파일은 남기지 않는다'); } finally { P.copyFile = copyFile; }
});
if (process.env.PHOTOJAM_RAWS) test('실제 RAW', async () => { for (const n of fs.readdirSync(process.env.PHOTOJAM_RAWS)) { const r = await preview(path.join(process.env.PHOTOJAM_RAWS, n)); assert.ok(r, n); console.log(n, r.turn, r.data.length); } });
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

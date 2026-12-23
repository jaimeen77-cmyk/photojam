// 시놀로지 통신만 따로 확인한다 (화면 없이)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Nas: Core, parseAddress, transport, nasService } = require('../synology.js'), { fakeNas, selfSigned } = require('./fake-nas.js');
class Nas extends Core { constructor(a, f) { super(a, transport, f); } }
const photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), code = c => e => e.code === c;
const auth = (n, o) => ({ address: n.url, account: n.state.account, password: n.state.password, ...o });
async function setup(t, o = {}) { const n = await fakeNas({ photo, ...o }); t.after(() => n.close()); const c = new Nas(auth(n, o.auth)); t.after(() => c.close()); return [n.state, c, n]; }

test('주소', () => {
  assert.equal(parseAddress('192.168.0.10'), 'https://192.168.0.10:5001'); assert.equal(parseAddress(' jam.synology.me '), 'https://jam.synology.me:5001');
  assert.equal(parseAddress('192.168.0.10:5000'), 'http://192.168.0.10:5000'); assert.equal(parseAddress('nas.example.com:443'), 'https://nas.example.com');
  assert.equal(parseAddress('https://photo.example.com/'), 'https://photo.example.com'); assert.equal(parseAddress('http://nas:5000'), 'http://nas:5000'); assert.equal(parseAddress('http://192.168.0.10/'), 'http://192.168.0.10:5000'); assert.equal(parseAddress('http://nas:80'), 'http://nas'); assert.equal(parseAddress('[fd00::1]'), 'https://[fd00::1]:5001');
  assert.throws(() => parseAddress(''), code('address')); assert.throws(() => parseAddress('a b'), code('address')); assert.throws(() => parseAddress('https://jam.quickconnect.to'), code('quickconnect'));
});
test('인증서를 허락하기 전에는 아무것도 보내지 않는다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'photojam-')), [s, c, n] = await setup(t, { tls: selfSigned(dir) });
  let fp; await assert.rejects(c.login(), e => { fp = e.fingerprint; return e.code === 'cert' && !e.changed && /^([0-9A-F]{2}:){31}/.test(fp); });
  assert.equal(s.log.length, 0); assert.equal(s.logins, 0);
  const ok = new Nas(auth(n, { pin: fp })); t.after(() => ok.close()); await ok.login(); assert.equal(s.logins, 1);
  const bad = new Nas(auth(n, { pin: 'AA' })); t.after(() => bad.close()); await assert.rejects(bad.login(), e => e.code === 'cert' && e.changed); assert.equal(s.logins, 1);
});
test('비밀번호와 2단계 인증', async t => {
  const [s, c, n] = await setup(t, { otp: '123456' });
  await assert.rejects(new Nas(auth(n, { password: 'x' })).login(), e => e.code === 'auth' && e.auth === 400);
  await assert.rejects(c.login(), e => e.auth === 403); await assert.rejects(c.login('000000'), e => e.auth === 404);
  let id; c.onDevice = x => { id = x; }; await c.login('123456'); assert.equal(id, s.device);
  s.sid = ''; assert.equal((await c.browse('files')).folders.length, 2, '끊긴 뒤에도 코드 없이 이어진다');
});
test('둘러보기와 받기', async t => {
  const [, c] = await setup(t);
  assert.deepEqual(await c.spaces(), ['mine', 'team', 'album', 'files']);
  const root = await c.browse('team'); assert.deepEqual(root.folders.map(f => f.name), ['빈 폴더', '여행 2026']); assert.equal(root.next, null);
  const a = await c.browse('team', 5), b = await c.browse('team', 5, a.next); assert.equal(a.items.length, 100); assert.equal(b.items.length, 51); assert.equal(b.next, null);
  assert.deepEqual(await c.download(a.items[0].ref), photo); assert.deepEqual(await c.thumb(a.items[0].ref), photo);
  const al = await c.browse('album'); assert.equal(al.folders[0].count, 2); assert.deepEqual(await c.download((await c.browse('album', 8)).items[1].ref), photo);
  await assert.rejects(c.download({ ns: 'SYNO.Core', id: 1 }), code('denied'));
});
test('저장: 덮어쓰지 않고, 끊기면 다시 로그인한다', async t => {
  const [s, c] = await setup(t), dir = '/photo/보정'; await c.login();
  assert.equal(await c.save(dir, '있던 사진_포토잼.jpg', photo), '있던 사진_포토잼 (2).jpg'); assert.equal(s.files.get(dir + '/있던 사진_포토잼.jpg').toString(), '원래 있던 파일');
  assert.deepEqual(s.files.get(dir + '/있던 사진_포토잼 (2).jpg'), photo);
  s.sid = ''; assert.equal(await c.save(dir, 'a.jpg', photo), 'a.jpg'); assert.equal(s.logins, 2);
  const list = c.call; c.call = async function (...a) { const r = await list.apply(this, a); if (a[2] === 'list') r.files = []; return r; };
  assert.equal(await c.save(dir, 'a.jpg', photo), 'a (2).jpg', '그 사이 생긴 파일도 덮어쓰지 않는다'); c.call = list;
  assert.equal(await c.mkdir('/photo', '새 폴더'), '/photo/새 폴더'); await assert.rejects(c.mkdir('/photo', '새 폴더'), code(1100)); await assert.rejects(c.save('/없음', 'a.jpg', photo), code(408));
});
test('이동, 이름 변경, 삭제: 같은 이름과 다른 파일은 건드리지 않는다', async t => {
  const [s, c] = await setup(t), dir = '/photo/여행 2026/', to = '/photo/보정/'; await c.login();
  const [a, b, d] = (await c.browse('team', 5)).items; assert.equal(await c.folderOf(a), '/photo/여행 2026');
  // 이름 변경
  assert.equal((await c.rename(a, '바꾼 이름.jpg')).name, '바꾼 이름.jpg'); assert.ok(s.files.has(dir + '바꾼 이름.jpg') && !s.files.has(dir + a.name));
  for (const n of ['a/b.jpg', '.jpg', ' .jpg', 'x.png', '..jpg', 'a:b.jpg', '']) await assert.rejects(c.rename(b, n), code('bad-name'), n);
  await assert.rejects(c.rename(b, d.name), code(414)); await assert.rejects(c.rename(a, 'z.jpg'), code('no-path'), '목록이 낡아 파일이 없으면 하지 않는다');
  // 이동. 확인한 뒤에 같은 이름이 생겨도 덮어쓰지 않는다
  await assert.rejects(c.move(b, '/photo/여행 2026'), code('same-dir')); s.files.set(to + b.name, Buffer.from('원래 있던 파일')); await assert.rejects(c.move(b, '/photo/보정'), code(414));
  const stat = c.stat; c.stat = async p => p.startsWith(to) ? null : stat.call(c, p); await assert.rejects(c.move(b, '/photo/보정'), code(414)); await assert.rejects(c.rename({ ...b }, d.name), code(414)); c.stat = stat;
  assert.equal(s.files.get(to + b.name).toString(), '원래 있던 파일'); assert.ok(s.files.has(dir + b.name)); await assert.rejects(c.move(b, '/없음'), code(1002));
  await c.move(d, '/photo/보정'); assert.deepEqual(s.files.get(to + d.name), photo); assert.ok(!s.files.has(dir + d.name));
  // 삭제. 이름이 같아도 크기가 다르면 다른 파일이다
  s.files.set(dir + b.name, Buffer.from('바뀐 파일')); await assert.rejects(c.remove(b), code('no-path')); assert.ok(s.files.has(dir + b.name));
  const f = (await c.browse('files', '/photo/보정')).items.find(i => i.name === d.name); s.locked = true; await assert.rejects(c.remove(f), code(900)); s.locked = false;
  s.sid = ''; assert.equal(await c.remove(f), true); assert.ok(!s.files.has(to + d.name)); await assert.rejects(c.remove(f), code(408));
  assert.equal(await c.recycle([a, f]), true); assert.equal(await c.recycle([a, { ref: { path: '/home/a.jpg' } }]), false);
});
test('작업 폴더: 한 폴더의 하위 폴더와 사진을 한 번에 읽는다', async t => {
  const [s, c] = await setup(t); await c.login(); s.files.set('/photo/메모.txt', Buffer.from('x')); s.files.set('/photo/a.ARW', Buffer.from('raw'));
  const r = await c.scan('/photo'); assert.deepEqual(r.folders.map(f => f.id).sort(), ['/photo/보정', '/photo/여행 2026'].sort()); assert.deepEqual(r.items.map(i => [i.name, i.size, i.ref.path]), [['a.ARW', 3, '/photo/a.ARW']]);
  assert.ok((await c.scan('/photo/여행 2026')).items.length >= 150, '사진이 많아도 나누지 않고 모두 준다'); await assert.rejects(c.scan('/없음'), code(408));
});
test('촬영 정보: 파일의 일부만 받는다. NAS가 나눠 주지 않아도 앞부분만 받고 끊는다', async t => {
  const [s, c] = await setup(t), big = Buffer.alloc(9e6, 7); big.write('앞'); big.write('abc', 100000); s.files.set('/photo/a.ARW', big);
  for (const whole of [false, true]) { s.whole = whole; let got = 0; const send = c.net.send; c.net.send = o => send({ ...o, onProgress: n => { got = n; } });
    assert.deepEqual(await c.part('/photo/a.ARW', 0, 65536), big.subarray(0, 65536)); assert.equal((await c.part('/photo/a.ARW', 100000, 3)).toString(), 'abc'); assert.ok(got < 1e6, '통째로 받지 않는다: ' + got); c.net.send = send;
    s.files.set('/photo/b.jpg', Buffer.from('짧다')); assert.equal((await c.part('/photo/b.jpg', 0, 65536)).toString(), '짧다'); await assert.rejects(c.part('/photo/없음.jpg', 0, 10), code(120)); }
  s.sid = ''; assert.equal((await c.part('/photo/a.ARW', 100000, 3)).toString(), 'abc', '끊겼으면 다시 로그인한다');
});
test('휴지통이 정말 켜져 있는지 지워 보고 확인하고, 넣을 때 덮어쓰지 않는다', async t => {
  const [s, c] = await setup(t), before = [...s.files.keys()], l = [{ ref: { path: '/photo/여행 2026/IMG_0001.jpg' } }]; assert.equal(await c.bin(l), true); assert.deepEqual([...s.files.keys()], before); assert.equal(s.bin.size, 0, '시험 파일을 남기지 않는다');
  s.binOff = true; assert.equal(await c.recycle(l), true); assert.equal(await c.bin(l), false, '폴더만 있고 꺼져 있으면 휴지통이 아니다'); assert.deepEqual([...s.files.keys()], before); assert.equal(await c.bin([{ ref: { path: '/없는/a.jpg' } }]), false); s.binOff = false;
  const b = Buffer.from('새 사진'); assert.equal(await c.bring('/photo/보정', '새.jpg', b, 1600000000123.4), '새.jpg'); assert.deepEqual(s.files.get('/photo/보정/새.jpg'), b); assert.equal(s.mtime, '1600000000123');
  await assert.rejects(c.bring('/photo/보정', '새.jpg', Buffer.from('x')), code(414)); assert.deepEqual(s.files.get('/photo/보정/새.jpg'), b); await assert.rejects(c.bring('/photo/보정', '../a.jpg', b), code('bad-name'));
  s.cut = true; await assert.rejects(c.bring('/photo/보정', '잘림.jpg', b), code('save-failed')); s.cut = false;
});
test('작업 폴더 여러 개: 0.6.0에서 쓰던 폴더를 이어 받고, 더하고 뺀다', async () => {
  let kept = { address: 'https://nas', account: 'jam', work: { dir: '/photo', at: '/photo/봄' } }; const n = nasService({ load: () => kept, save: x => { kept = x; }, canKeep: () => false }), dirs = i => i.works.map(w => w.dir);
  assert.deepEqual((await n.info()).ok.works, [{ dir: '/photo', at: '/photo/봄' }]); assert.deepEqual(dirs((await n.work('/home')).ok), ['/photo', '/home']);
  const i = (await n.work('/photo', '/photo/여름')).ok; assert.deepEqual(i.works, [{ dir: '/photo', at: '/photo/여름' }, { dir: '/home', at: '/home' }]); assert.equal(i.work.dir, '/photo');
  assert.deepEqual(dirs((await n.logout()).ok), ['/photo', '/home'], '연결을 끊었다 돌아와도 남는다'); const j = (await n.unwork('/photo')).ok; assert.deepEqual(dirs(j), ['/home']); assert.equal(j.work, null); assert.deepEqual(dirs((await n.unwork('/home')).ok), []);
});
test('공유 링크: 비밀번호와 만료일이 걸리지 않으면 링크를 남기지 않는다', async t => {
  const [s, c] = await setup(t), o = { until: '2030-01-31', password: '비밀 "1"' }; await c.login();
  const [a, b] = (await c.browse('team', 5)).items, folder = { name: '여행 2026', folder: true, ref: { ns: 'SYNO.FotoTeam', dir: 5 } }, file = { name: '있던 사진_포토잼.jpg', size: s.files.get('/photo/보정/있던 사진_포토잼.jpg').length, ref: { path: '/photo/보정/있던 사진_포토잼.jpg' } };
  const r = await c.share([a, folder, b, file], { ...o, download: false }); assert.deepEqual(r.failed, []); assert.deepEqual(r.links.map(l => [l.kind, l.password, l.until]), [['album', true, '2030-01-31'], ['file', true, '2030-01-31'], ['file', true, '2030-01-31']]);
  const al = s.albums.get(r.links[0].id); assert.deepEqual(al.items, [a.ref.item, b.ref.item]); assert.equal(al.role, 'view'); assert.equal(al.password, o.password); assert.equal(new Date(al.until * 1000).getDate(), 31);
  assert.deepEqual([...s.links.values()].map(l => [l.path, l.password]), [['/photo/여행 2026', o.password], ['/photo/보정/있던 사진_포토잼.jpg', o.password]]);
  const l = await c.shares(); assert.equal(l.length, 4); for (const x of l) await c.unshare(x); assert.equal(s.links.size, 0); assert.deepEqual([...s.albums.keys()], [8], '앱이 만든 앨범만 없앤다'); assert.deepEqual(s.albums.get(8).members, ['mom'], '초대한 사람은 그대로'); assert.deepEqual(await c.shares(), []); assert.ok(s.files.has('/photo/여행 2026/' + a.name));
  s.forget = true; const bad = await c.share([a, folder], o); assert.deepEqual(bad.failed.map(f => f.code), ['share-option', 'share-option']); assert.equal(s.links.size, 0); assert.equal(s.albums.size, 1); s.forget = false;
  assert.equal((await c.share([{ ...file, size: 1 }], {})).failed[0].code, 'changed'); await assert.rejects(c.share([a], { password: 'x'.repeat(17) }), code('share-option'));
});
test('연결을 끊으면 돌던 요청이 다시 로그인하지 않는다', async t => {
  const [s, c] = await setup(t); await c.login();
  const work = Array.from({ length: 12 }, () => c.browse('team', 5).catch(e => e.code)); await new Promise(ok => setTimeout(ok, 3)); await c.logout(); await Promise.all(work);
  assert.equal(s.sid, ''); assert.equal(s.logins, 1); await assert.rejects(c.browse('files'), code('signed-out'));
});
test('쓰던 연결을 시놀로지가 막 닫았으면 새 연결로 한 번 더 보낸다', async t => {
  // 연결마다 첫 요청에만 답하고, 둘째 요청이 오면 답 없이 끊는다. dead면 새 연결도 끊는다
  let dead = false, seen = 0; const web = require('node:net').createServer(s => { let n = 0; s.on('error', () => {}); s.on('data', d => { if (!/^POST/.test(d)) return; seen++; if (dead || n++) return s.destroy(); s.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: keep-alive\r\n\r\nok'); }); });
  await new Promise(k => web.listen(0, '127.0.0.1', k)); const url = 'http://127.0.0.1:' + web.address().port, c = transport(url), go = () => c.send({ method: 'POST', url, body: [Buffer.from('a')], idle: 5000 }); t.after(() => { c.close(); web.close(); });
  assert.equal((await go()).text(), 'ok'); await new Promise(k => setTimeout(k, 30)); assert.equal((await go()).text(), 'ok'); assert.equal(seen, 3);
  dead = true; await new Promise(k => setTimeout(k, 30)); await assert.rejects(go(), code('network')); assert.equal(seen, 5, '새 연결까지 끊기면 더 보내지 않는다');
});
test('시놀로지가 아닌 곳과 꺼진 곳', async t => {
  const web = require('node:http').createServer((q, r) => r.end('<html>')); await new Promise(k => web.listen(0, '127.0.0.1', k)); t.after(() => web.close()); const port = web.address().port;
  await assert.rejects(new Nas({ address: 'http://127.0.0.1:' + port }).login(), code('not-synology')); await assert.rejects(new Nas({ address: 'https://127.0.0.1:' + port }).login(), code('not-https'));
  await assert.rejects(new Nas({ address: 'http://127.0.0.1:1' }).login(), code('network'));
});

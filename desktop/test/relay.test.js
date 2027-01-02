// 이어 쓰기(web/relay.js)를 화면 없이 확인한다. 기기마다 저장소를 따로 두고, 가짜 시놀로지 하나를 함께 쓴다
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const Relay = require('../../web/relay.js'), { nasService, transport } = require('../synology.js'), { fakeNas } = require('./fake-nas.js');
const photo = fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')), D = '/photo/여행 2026', A = D + '/IMG_0001.jpg', B = D + '/IMG_0002.jpg', size = photo.length, ZERO = () => ({ exp: 0, sat: 0, cam: '', crop: { x: 0, y: 0, w: 1, h: 1 }, masks: [], log: [] });
const until = async (f, what) => { for (let i = 0; i < 300; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 20)); } throw new Error('끝나지 않음: ' + what); };
// 기기 하나. clock: 이 기기의 시계
async function device(t, n, { account = 'jam', clock = { t: 1000 }, had = [], disk = new Map() } = {}) {
  let cfg = {}; const nas = nasService({ load: () => cfg, save: c => { cfg = c; }, canKeep: () => false, transport, device: 'x', onProgress() {} }), ask = async p => { const r = await p; if (r.error) throw Object.assign(new Error(r.error.code), { nas: r.error }); return r.ok; };
  n.state.account = account; await ask(nas.login({ address: n.url, account, password: n.state.password })); const vals = { edit: new Map(), star: new Map() }, writes = [], d = { vals, writes, clock, disk, on: true, nas };
  for (const [k, key, v] of had) vals[k].set(key, v); const field = k => ({ read: async key => vals[k].get(key), write: async (key, v) => { writes.push([k, key]); v === null ? vals[k].delete(key) : vals[k].set(key, v); } });
  const store = { get: async k => structuredClone(disk.get(k)), put: async (k, v) => { disk.set(k, structuredClone(v)); }, keys: async () => [...disk.keys()] };
  d.relay = Relay({ store, on: () => d.on, now: () => clock.t, wait: 20, api: { list: x => ask(nas.notes(x)), read: (x, y) => ask(nas.noteRead(x, y)), write: (x, y, z) => ask(nas.noteWrite(x, y, z)) }, fields: { edit: { ...Relay.edits(ZERO, { exp: [-4, 4] }), ...field('edit') }, star: { ...Relay.stars, ...field('star') } } });
  await d.relay.start(had.map(h => h[1])); await d.relay.account(account, true);
  d.scan = async () => { const r = await ask(nas.scan(D)); d.relay.folder(D, r.items, r.side); };
  d.edit = (key, p, soft) => { const v = p && { p: { ...ZERO(), ...p }, size }; v ? vals.edit.set(key, v) : vals.edit.delete(key); d.relay.touch(key, 'edit', v, size, soft); }; d.star = (key, v) => { vals.star.set(key, v); d.relay.touch(key, 'star', v, size); };
  d.done = async () => { await d.relay.flush(); await until(() => !d.relay.state.waiting, '올리기'); }; d.exp = key => vals.edit.get(key)?.p.exp; d.look = key => d.relay.look(key, size).then(() => d.relay.look(key, size + 1)).then(() => d.relay.look(key, size)); return d; }
// 로그인 번호가 하나뿐인 가짜 시놀로지라, 나중에 들어온 기기가 앞 기기를 끊는다. 앞 기기는 저절로 다시 로그인한다
async function setup(t) { const n = await fakeNas({ photo }); t.after(() => n.close()); return n; }
const notes = n => [...n.state.files.keys()].filter(f => f.includes('/.photojam/'));

test('보정과 별점이 다른 기기로 간다. 지운 것도, 다시 고친 것도', async t => {
  const n = await setup(t), a = await device(t, n); await a.scan(); a.edit(A, { exp: 1, cam: 'Camera "SH"' }); a.star(A, 4); a.edit(B, { sat: 20 }); await a.done();
  assert.equal(notes(n).length, 1); assert.ok(!n.state.files.get(notes(n)[0]).includes('"sat":0'), '처음 값은 적지 않는다');
  const b = await device(t, n); await b.scan(); await until(() => b.exp(A) === 1 && b.vals.star.get(A) === 4 && b.vals.edit.get(B)?.p.sat === 20, '받기'); assert.deepEqual(b.vals.edit.get(A).p.crop, ZERO().crop); assert.equal(b.vals.edit.get(A).p.cam, 'Camera SH', '화면을 바꿀 수 있는 글자는 뺀다');
  b.clock.t = 2000; b.edit(A, { exp: 2 }); b.edit(B, null); b.star(A, 0); await b.done(); assert.equal(notes(n).length, 2, '기기마다 제 파일에만 쓴다');
  await a.scan(); await until(() => a.exp(A) === 2 && !a.vals.edit.has(B) && a.vals.star.get(A) === 0, '되받기');
  // 시계가 느린 기기에서 고쳐도, 받은 뒤에 고친 것이 이긴다
  a.clock.t = 5; a.edit(A, { exp: 3 }); await a.done(); await b.scan(); await until(() => b.exp(A) === 3, '느린 시계'); const w = b.writes.length; await b.scan(); await b.done(); await new Promise(r => setTimeout(r, 200)); assert.equal(b.writes.length, w, '바뀐 것이 없으면 그대로 둔다');
});
test('끊긴 동안 한 보정은 나중에 올라가고, 나중에 고친 쪽이 남는다', async t => {
  const n = await setup(t), disk = new Map(), a = await device(t, n, { disk }), b = await device(t, n); await a.scan(); await b.scan(); a.edit(A, { exp: 1 }); await a.done(); await b.look(A); assert.equal(b.exp(A), 1);
  n.state.denied = f => f.includes('.photojam'); a.clock.t = 2000; a.edit(A, { exp: 2 }); await a.relay.flush(); await until(() => a.relay.state.trouble, '막힘'); assert.equal(a.relay.state.trouble, 407); assert.equal(a.relay.state.waiting, 1); n.state.denied = null;
  b.clock.t = 1500; b.edit(A, { exp: -1 }); await b.done(); // 먼저 고쳤지만 먼저 올라간 것
  const again = await device(t, n, { disk, clock: { t: 2100 }, had: [['edit', A, a.vals.edit.get(A)]] }); await again.scan(); await again.done(); await b.scan(); await until(() => b.exp(A) === 2, '앱을 다시 켠 뒤 올리기'); assert.equal(again.exp(A), 2); assert.equal(a.relay.state.trouble, 407);
});
test('이 기능이 생기기 전의 보정은 올라가되, 다른 기기의 것을 덮지 않는다', async t => {
  const n = await setup(t), old = exp => ({ p: { ...ZERO(), exp }, size }), a = await device(t, n, { had: [['edit', A, old(1)], ['star', A, 3], ['edit', B, old(1)]] }); await a.scan(); await until(() => notes(n).length, '옛 보정 올리기'); await a.done();
  const b = await device(t, n, { had: [['edit', A, old(2)]] }); await b.scan(); await until(() => b.exp(B) === 1 && b.vals.star.get(A) === 3, '받기'); await b.done(); assert.equal(b.exp(A), 2, '둘 다 있으면 저마다 그대로'); await a.scan(); await a.done(); assert.equal(a.exp(A), 1);
  b.edit(A, { exp: 2.5 }); await b.done(); await a.scan(); await until(() => a.exp(A) === 2.5, '새로 고친 쪽');
  // 열면서 정리된 값(soft)은 사람이 나중에 고친 것을 이기지 못한다
  a.clock.t = 9000; b.clock.t = 3000; b.edit(A, { exp: 3 }); await b.done(); a.edit(A, { exp: 2.51 }, true); await a.done(); await a.scan(); await until(() => a.exp(A) === 3, '정리된 값'); });
test('큰 마스크, 바뀐 파일, 옮긴 사진, 다른 계정, 꺼 둔 기기', async t => {
  const n = await setup(t), a = await device(t, n), b = await device(t, n); await a.scan(); await b.scan(); const mask = [{ id: 'm', parts: [{ data: { z: 'A'.repeat(20000) } }] }];
  a.edit(A, { masks: mask }); await a.done(); assert.equal(notes(n).length, 2); await b.look(A); assert.deepEqual(b.vals.edit.get(A).p.masks, mask); a.star(A, 5); await a.done(); await b.look(A); assert.equal(b.vals.star.get(A), 5); assert.ok(Math.min(...notes(n).map(f => n.state.files.get(f).length)) < 2000, '큰 값은 따로 둔다');
  // 이름이 같아도 다른 파일이면 넣지 않는다
  n.state.files.set(B, Buffer.concat([photo, Buffer.from('x')])); a.edit(B, { exp: 1 }); await a.done(); await b.scan(); await b.done(); await new Promise(r => setTimeout(r, 200)); assert.ok(!b.vals.edit.has(B));
  // 아직 안 보이던 사진은 보일 때 넣는다
  const C = D + '/새 사진.jpg'; a.edit(C, { exp: 1.5 }); await a.done(); await b.scan(); await new Promise(r => setTimeout(r, 200)); assert.ok(!b.vals.edit.has(C)); n.state.files.set(C, photo); await b.scan(); await until(() => b.exp(C) === 1.5, '나중에 보인 사진');
  b.on = false; a.edit(C, { exp: 0.5 }); await a.done(); await b.scan(); await new Promise(r => setTimeout(r, 200)); assert.equal(b.exp(C), 1.5);
  const c = await device(t, n, { account: 'mom' }); await c.scan(); await new Promise(r => setTimeout(r, 200)); assert.equal(c.writes.length, 0, '다른 계정의 보정은 섞이지 않는다');
});
test('기기의 기억을 잃어도 시놀로지의 기록을 지우지 않고, 망가진 기록은 건너뛴다', async t => {
  const n = await setup(t), disk = new Map(), a = await device(t, n, { disk }); await a.scan(); a.edit(A, { exp: 1 }); await a.done(); const me = disk.get('relay-me');
  const b = await device(t, n, { disk: new Map([['relay-me', me]]) }); await b.scan(); b.star(B, 2); await b.done(); assert.equal(b.exp(A), 1); const j = JSON.parse(n.state.files.get(notes(n)[0])); assert.deepEqual(Object.keys(j.photos).sort(), ['IMG_0001.jpg', 'IMG_0002.jpg']);
  const f = notes(n)[0], bad = f.replace(me, 'b'.repeat(12)), put = s => { n.state.files.set(bad, Buffer.from(s)); n.state.times.set(bad, ++n.state.clock); }; for (const s of ['{', 'null', '[]', '{"v":2,"photos":{}}', JSON.stringify({ v: 1, photos: { 'IMG_0001.jpg': { size, edit: { t: 9e12, v: { p: 5 } }, star: { t: 9e12, v: 99 } }, 'IMG_0002.jpg': 3 } })]) { put(s); await b.look(A); assert.equal(b.exp(A), 1, s); assert.ok(!b.vals.star.has(A)); }
  put(JSON.stringify({ v: 1, photos: { 'IMG_0001.jpg': { size, edit: { t: 9e12, v: { p: { exp: 50, sat: 'x', crop: { x: '<' }, cam: '<img>' } } } } } })); await b.look(A); assert.deepEqual(b.vals.edit.get(A).p, { ...ZERO(), exp: 4, cam: 'img' });
});
test('기록 폴더는 목록에 나오지 않고, 이름으로 밖에 나갈 수 없다', async t => {
  const n = await setup(t), a = await device(t, n); await a.scan(); a.edit(A, { exp: 1 }); await a.done(); const r = (await a.nas.scan(D)).ok; assert.ok(r.side); assert.ok(!r.folders.some(f => f.name === '.photojam')); assert.ok(!(await a.nas.folders(D)).ok.length);
  for (const x of ['../x', 'a', 'aaaaaaaaaaaa/..', 'aaaaaaaaaaaa-.']) assert.equal((await a.nas.noteWrite(D, x, '')).error?.code, 'bad-name', x); assert.ok([...n.state.files.keys()].every(f => !f.endsWith('/x.json')));
});
test('두 기기가 같은 사진의 다른 값을 고치면 둘 다 남고, 같은 값은 나중 것이 남는다', async t => {
  const n = await setup(t), ca = { t: 1000 }, cb = { t: 1000 }, a = await device(t, n, { clock: ca }), b = await device(t, n, { clock: cb }); await a.scan(); await b.scan(); const p = d => { const { exp, sat } = d.vals.edit.get(A)?.p || ZERO(); return [exp, sat]; };
  a.edit(A, { exp: 1, sat: 5 }); await a.done(); await b.look(A); assert.deepEqual(p(b), [1, 5]);
  // a가 노출을 되돌리고, 그것을 모르는 b가 채도를 고친다
  ca.t = 2000; a.edit(A, { sat: 5 }); await a.done(); cb.t = 3000; b.edit(A, { exp: 1, sat: 30 }); await b.done(); await b.look(A); await a.scan(); await until(() => p(a)[1] === 30, '합치기'); assert.deepEqual(p(a), [0, 30]); await b.scan(); await until(() => p(b)[0] === 0, '합치기'); assert.deepEqual(p(b), [0, 30]);
  const w = [a.writes.length, b.writes.length]; for (const d of [a, b, a, b]) { await d.look(A); await d.done(); } assert.deepEqual([a.writes.length, b.writes.length], w, '합친 뒤에는 조용하다');
  // 먼저 고친 것이 늦게 도착해도 들어간다
  ca.t = 4000; cb.t = 5000; n.state.denied = f => f.includes('.photojam'); a.edit(A, { exp: 2, sat: 30 }); await a.relay.flush(); await until(() => a.relay.state.trouble, '막힘'); n.state.denied = null; b.edit(A, { sat: 31 }); await b.done(); await a.look(A); await a.done(); await b.look(A); assert.deepEqual(p(a), [2, 31]); assert.deepEqual(p(b), [2, 31]);
  // 큰 값(마스크)과 함께, 그리고 초기화
  const masks = [{ id: 'm', d: 'A'.repeat(20000) }]; ca.t = 6000; cb.t = 7000; a.edit(A, { exp: 2, sat: 31, masks }); await a.done(); b.edit(A, { exp: 2, sat: 40 }); await b.done(); await b.look(A); await a.look(A); for (const d of [a, b]) { assert.deepEqual(p(d), [2, 40]); assert.deepEqual(d.vals.edit.get(A).p.masks, masks); }
  ca.t = 8000; a.edit(A, null); await a.done(); await b.look(A); assert.ok(!b.vals.edit.has(A)); cb.t = 9000; b.edit(A, { exp: 0.5 }); await b.done(); await a.look(A); assert.deepEqual(p(a), [0.5, 0]);
  const c = await device(t, n); await c.scan(); await until(() => c.vals.edit.has(A), '새 기기'); assert.deepEqual(p(c), [0.5, 0]);
});

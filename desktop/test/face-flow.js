// 사람별로 사진 찾기 확인. 진짜 사람 사진 대신 코드로 그린 두 사람으로 찾기, 묶기, 이름, 빼기, 합치기, 옮긴 사진, 지우기를 본다.
const assert = require('node:assert/strict'), { draw } = require('./person-flow.js');

// 코드로 그린 두 사람: A와, 얼굴이 좁고 색안경을 쓴 B
const two = `() => { const A = (${draw})(), cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
  const B = cv(900, 700, x => { x.fillStyle = '#8fa3b5'; x.fillRect(0, 0, 900, 700); x.filter = 'grayscale(1) contrast(1.4) brightness(.6)'; x.drawImage(A, 150, 0, 600, 700); x.filter = 'none'; x.translate(150, 0); x.scale(2 / 3, 1); x.lineWidth = 16; x.fillStyle = '#223c'; for (const q of [390, 510]) { x.beginPath(); x.ellipse(q, 302, 50, 40, 0, 0, 7); x.fill(); x.stroke(); } }); return { A, B, cv }; }`;

async function engine(page) {
  const r = await page.evaluate(async src => {
    const { A, B, cv } = (0, eval)('(' + src + ')')();
    const dim = (c, v) => cv(900, 700, x => { x.filter = `brightness(${v})`; x.drawImage(c, 0, 0); }), both = cv(1300, 700, x => { x.drawImage(A, 0, 0, 650, 506); x.drawImage(B, 650, 100, 650, 506); }), blank = cv(400, 300, x => x.fillRect(0, 0, 400, 300));
    const pics = { 'a1.jpg': A, 'a2.jpg': dim(A, .8), 'b1.jpg': B, 'b2.jpg': dim(B, 1.15), '둘.jpg': both, '빈.jpg': blank, '없음.arw': null }, asked = [];
    const box = document.createElement('div'); document.body.append(box); const wait = ms => new Promise(k => setTimeout(k, ms));
    const make = () => PhotojamFaces({ box, ready: () => true, changed() { }, look: async p => { asked.push(p.name); const c = pics[p.name]; if (!c) throw new Error('no thumb'); return PhotojamFaces.picture(await new Promise(k => c.toBlob(k, 'image/jpeg', .92)), 0); } });
    const list = Object.keys(pics).map((n, i) => ({ key: '/시험/' + n, name: n, size: 100 + i, time: 1000 + i, ref: {} })), hit = f => list.filter(f.test).map(p => p.name).sort().join(), press = t => { const e = [...document.querySelectorAll('button')].find(b => b.textContent === t && (box.contains(b) || b.closest("#whoBox[open]"))); if (!e) throw new Error(t + " 단추가 없다 " + box.innerText + JSON.stringify(out)); e.click(); }, out = {};
    const settle = async f => { await wait(50); while (f.state().running) await wait(50); await wait(100); }, dbs = async () => (await indexedDB.databases()).some(d => d.name === 'photojam-faces');
    let f = make(); await f.feed('/시험/', list); await wait(100); out.before = [asked.length, await dbs()]; // 시작을 누르기 전에는 찾지도 저장하지도 않는다
    press('얼굴 찾기 시작'); for (let i = 0; i < 400 && !f.state().running && !f.state().people.length; i++) await wait(50); await settle(f); // 느린 기계에서는 저장소에 적은 뒤에야 시작한다
    out.found = f.state(); const who = i => box.querySelectorAll('.who')[i];
    who(0).click(); out.one = hit(f); who(1).click(); out.two = hit(f); who(0).click(); out.other = hit(f); who(1).click(); out.none = hit(f);
    who(0).click(); press('이름, 얼굴 고치기'); await wait(100); out.crops = document.querySelectorAll('#whoBox[open] .crops img[src]').length; document.querySelector('#whoBox[open] input').value = '엄마'; press('저장'); await wait(200); f.clear();
    // 다시 켜도 남아 있고, 옮긴 사진은 다시 찾지 않는다
    asked.length = 0; f = make(); const moved = list.map(p => p.name === 'a1.jpg' ? { ...p, key: '/시험/새 폴더/a1.jpg' } : p); await f.feed('/시험/', moved); await settle(f); out.again = [asked.join(), f.state().people.map(p => [p.name, p.n])]; who(0).click(); out.moved = moved.filter(f.test).length;
    // 잘못 묶인 얼굴 빼기, 다시 합치기
    press('이름, 얼굴 고치기'); await wait(100); document.querySelector('#whoBox[open] .crops button').click(); press('고른 얼굴 빼기'); await wait(200); out.split = f.state().people.find(p => p.name === '엄마').n;
    [...document.querySelectorAll('button')].find(b => b.textContent === '한 장뿐인 사람도 보기' && box.contains(b))?.click(); [...box.querySelectorAll('.who')].find(b => b.getAttribute('aria-pressed') === 'false').click(); press('같은 사람으로 합치기'); await wait(200); out.joined = f.state().people.find(p => p.name === '엄마').n; f.clear();
    // 덜 읽은 목록으로는 지우지 않고, 없어진 사진과 뺀 폴더의 얼굴은 지운다
    await f.feed('/시험/', [], true); out.part = f.state().people.length; await f.feed('/시험/', moved.filter(p => !/^b/.test(p.name))); await settle(f); out.gone = f.state().people.map(p => p.n); await f.drop('/시험/'); out.drop = f.state().people.length;
    await f.feed('/시험/', list); await settle(f); out.back = f.state().people.length; press('얼굴 데이터 지우기'); await wait(50); press('지우기'); await wait(400); for (let i = 0; i < 400 && await dbs(); i++) await wait(50); out.wiped = [f.state().on, f.state().people.length, await dbs()]; box.remove(); document.querySelectorAll('#whoBox').forEach(d => d.remove()); return out;
  }, two);
  console.log('얼굴:', JSON.stringify(r));
  assert.deepEqual(r.before, [0, false]); assert.equal(r.found.left, 0); assert.equal(r.found.bad, 1, '그림이 없는 사진은 건너뛴다'); assert.deepEqual(r.found.people.map(p => p.n), [3, 3]);
  assert.deepEqual([r.one, r.other].sort(), ['a1.jpg,a2.jpg,둘.jpg', 'b1.jpg,b2.jpg,둘.jpg']); assert.equal(r.two, '둘.jpg', '함께 나온 사진'); assert.equal(r.none.split(',').length, 7); assert.equal(r.crops, 3);
  assert.equal(r.again[0], '없음.arw', '이미 찾은 사진은 다시 찾지 않는다'); assert.deepEqual(r.again[1], [['엄마', 3], ['', 3]]); assert.equal(r.moved, 3);
  assert.equal(r.split, 2); assert.ok(r.joined > 2, '합치기'); assert.ok(r.part > 0, '덜 읽은 목록'); assert.ok(Math.max(...r.gone) <= 3, '없어진 사진'); assert.equal(r.drop, 0); assert.equal(r.back, 2); assert.deepEqual(r.wiped, [false, 0, false]);
}
// 검색 창의 "사람" 조건: NAS의 사진에서 찾고, 고르면 그 사람의 사진만 보인다
async function nas(page, s, shot, go) {
  const d = '/photo/얼굴', pics = await page.evaluate(src => { const { A, B, cv } = (0, eval)('(' + src + ')')(), url = c => c.toDataURL('image/jpeg', .92).split(',')[1]; return { '가.jpg': url(A), '나.jpg': url(B), '함께.jpg': url(cv(1300, 700, x => { x.drawImage(A, 0, 0, 650, 506); x.drawImage(B, 650, 100, 650, 506); })) }; }, two);
  s.dirs.add(d); for (const [n, b] of Object.entries(pics)) s.files.set(d + '/' + n, Buffer.from(b, 'base64')); await page.click('#gridAgain'); await go('얼굴');
  const total = t => page.waitForFunction(t => document.getElementById('gridInfo').textContent.includes(t), t, { timeout: 60000 }); await total('3장'); await page.click('#findBtn'); await page.click('#find [data-k="f:people"]'); await shot('60-사람 시작'); await page.click('#people button:text-is("얼굴 찾기 시작")');
  await page.waitForFunction(() => document.querySelectorAll('#people .who[title$="2장"] img[src]').length === 2, null, { timeout: 120000 });
  await page.click('#people .who >> nth=0'); await total('찾은 사진 2장'); assert.equal(await page.getAttribute('#people .who >> nth=0', 'aria-pressed'), 'true'); await shot('61-사람 고름');
  await page.click('#people button:text-is("이름, 얼굴 고치기")'); await page.waitForSelector('#whoBox[open] .crops img[src]'); await shot('62-이름'); await page.fill('#whoBox[open] input', '할머니'); // 휴대폰은 글자판이 오르내리며 창이 움직여 "저장" 대신 창 밖이 눌릴 수 있어서 글자판의 완료로 저장한다
  if (await page.evaluate(() => matchMedia('(max-width:699px)').matches)) await page.press('#whoBox[open] input', 'Enter'); else await page.click('#whoBox[open] button:text-is("저장")');
  await page.waitForFunction(() => document.querySelector('#find [data-k="f:people"]').textContent === '사람: 할머니');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않는다'); await page.click('#people .who >> nth=1'); await total('찾은 사진 1장'); await page.click('#findClear'); await total('3장');
  // 고른 사진의 사람이 정보 칸에 나온다
  const tile = page.locator('#grid button', { hasText: '함께.jpg' }); await tile.click(); await page.waitForFunction(() => document.querySelectorAll('#infoMore .who').length === 2); await page.waitForTimeout(300); await shot('63-정보의 사람'); if (await page.evaluate(() => matchMedia('(max-width:699px)').matches)) await page.click('#infoClose');
  // 지우면 저장소까지 없어진다
  await page.click('#people button:text-is("얼굴 데이터 지우기")'); await page.click('#whoBox[open] button:text-is("지우기")'); await page.waitForSelector('#people button:text-is("얼굴 찾기 시작")'); for (let i = 0; await page.evaluate(async () => (await indexedDB.databases()).some(d => d.name === 'photojam-faces')); i++) { assert.ok(i < 200, '저장소가 남아 있다'); await page.waitForTimeout(50); } // 단추가 먼저 바뀌고 저장소는 조금 뒤에 없어진다
  await page.click('#find [data-k="f:people"]'); await page.click('#findBtn'); for (const n of Object.keys(pics)) s.files.delete(d + '/' + n); s.dirs.delete(d); await go('photo'); await page.click('#gridAgain'); console.log('사람별로 찾기 확인 완료');
}
module.exports = { engine, nas };

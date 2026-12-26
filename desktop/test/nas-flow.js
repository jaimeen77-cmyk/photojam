const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), fold = require('./fold.js');
const { fakeNas, selfSigned, SITE } = require('./fake-nas.js'), { nasLibrary } = require('./library-flow.js');
const SHOT = process.env.PHOTOJAM_SHOTS; // 폴더를 주면 화면을 찍어 둔다

// 가짜 시놀로지로 연결, 둘러보기, 열기, 저장, 연결 해제를 화면에서 해 본다. PHOTOJAM_RAW가 있으면 그 RAW를 연다.
// site: 시놀로지에 까는 웹 버전의 화면 폴더. 주소와 인증서를 묻지 않는다. plain이면 http로 연다
async function nasFlow(page, tmp, { host = '127.0.0.1', stored, library, site, plain }) {
  const raw = process.env.PHOTOJAM_RAW, nas = await fakeNas({ site, tls: plain ? undefined : selfSigned(tmp), otp: '123456', raw, photo: fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')) }), s = nas.state, url = nas.url.replace('127.0.0.1', host);
  const shot = n => SHOT && page.screenshot({ path: path.join(SHOT, n + '.png') });
  try {
    if (site) await page.goto(url + SITE + 'index.html');
    if (site) { await page.waitForSelector('#nasId'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); assert.ok(!await page.isVisible('#open') && !await page.isVisible('.nasClose'), '로그인하기 전에는 아무것도 보이지 않는다');
      await page.waitForSelector('#nasId', { timeout: 5000 }); assert.ok(!await page.isVisible('#open')); } // 크롬은 Esc를 두 번 누르면 창을 닫고, 앱이 바로 다시 연다(web/nas.js의 onclose). 그 사이의 짧은 틈을 기다린다
    else { await unset(page); await settings(page); } if (site) { assert.ok(!await page.isVisible('#nasAddr')); if (await page.isVisible('#nasKeep')) await page.check('#nasKeep'); } else await page.fill('#nasAddr', url); await page.fill('#nasId', s.account); await page.fill('#nasPw', s.password); if (!site) await page.fill('#nasDir', '/없는 폴더'); await page.click('#nasGo');
    if (!site) { await page.waitForSelector('#nasCert:not([hidden])'); assert.equal(s.logins, 0, '인증서를 허락하기 전에는 로그인하지 않는다'); await shot('1-인증서'); await page.click('#nasGo'); }
    await page.waitForSelector('#nasOtpRow:not([hidden])'); await shot('2-2단계'); await page.fill('#nasOtp', s.otp); await page.click('#nasGo');
    if (site) await page.waitForSelector('html.in'); else { await page.waitForFunction(() => /없는 폴더: 폴더.*찾지 못했어요/.test(document.getElementById('setNasSay').textContent)); assert.ok(await page.isVisible('#setNasOn') && !await page.isVisible('#nasLogin')); await page.waitForTimeout(200); assert.ok(await page.evaluate(() => { const r = document.getElementById('setNasSay').getBoundingClientRect(), b = document.getElementById('setBox').getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; }), '연결한 결과가 화면에 보인다'); await shot('2-설정에서 연결'); await page.click('#setClose'); assert.equal(await page.locator('#addNas').count(), 1); }
    await page.click('#nasBtn');
    await page.click('#nasTabs [data-space=team]'); await page.click('#nasGrid .f[title="여행 2026"]'); await page.waitForSelector('#nasGrid .p img'); await page.waitForTimeout(300); await shot('3-사진');
    assert.ok(await page.evaluate(() => { const b = [...document.querySelectorAll('#nasGrid .p')].map(x => x.getBoundingClientRect()), n = b.findIndex(r => r.top > b[0].top); return b[n].top >= b[0].bottom; }), '사진 칸이 겹치지 않는다');
    await page.locator('#nasGrid').evaluate(g => { g.scrollTop = g.scrollHeight; }); await page.waitForFunction(() => document.querySelectorAll('#nasGrid .p').length > 100);
    const name = raw ? path.basename(raw) : '있던 사진.jpg';
    await page.locator('#nasGrid .p', { hasText: name }).click(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name, { timeout: 90000 }); await page.waitForTimeout(500); await shot('4-열림');
    await fold.only(page, 'basic'); await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await page.click('#save'); await page.selectOption('#target', 'nas');
    await page.click('#nasGrid .f[title=photo]'); await page.waitForSelector('#nasGrid .f[title=보정]'); await shot('5-폴더'); await page.fill('#nasNewName', '새 폴더'); await page.click('#nasMake'); await page.waitForFunction(() => document.querySelector('#nasPath button:last-child').textContent === '새 폴더'); assert.ok(s.dirs.has('/photo/새 폴더')); await page.click('#nasPath button:nth-child(2)');
    await page.click('#nasGrid .f[title=보정]'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3); await page.click('#nasPick');
    await page.waitForFunction(() => document.getElementById('dir').textContent === '/photo/보정');
    s.sid = ''; // 세션이 끊겨도 저장된다
    if (site && plain) { // http에서는 비밀번호를 기억하지 않으므로 다시 로그인하고 이어서 저장한다
      await page.click('#saveGo'); await page.waitForFunction(() => /다시 연결해 주세요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 });
      await page.click('#dirPick'); await page.fill('#nasPw', s.password); await page.click('#nasGo'); await page.waitForFunction(() => !document.getElementById('nasOtpRow').hidden || document.getElementById('nasBox').dataset.view === 'browse'); if (await page.isVisible('#nasOtp')) { await page.fill('#nasOtp', s.otp); await page.click('#nasGo'); }
      await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3); await page.click('#nasPick');
    }
    await page.click('#saveGo'); await page.waitForFunction(() => /내보냈어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 }); await shot('6-저장');
    const want = raw ? name.replace(/\.[^.]+$/, '') + '_포토잼.jpg' : '있던 사진_포토잼 (2).jpg', b = s.files.get('/photo/보정/' + want); assert.ok(b?.length > 50000 && b[0] === 0xff && b[1] === 0xd8, want);
    assert.equal(s.files.get('/photo/보정/있던 사진_포토잼.jpg').toString(), '원래 있던 파일');
    const { text, must, secret } = await stored();
    assert.ok(!text.includes(JSON.stringify(s.password).slice(1, -1)) && !text.includes(s.device), '비밀번호를 그대로 저장하지 않는다'); if (must) assert.ok(secret, '로그인 정보가 암호화되어 저장된다');
    await page.click('#saveCancel');
    // 불러온 폴더와 저장한 폴더를 따로 기억한다. 앱을 다시 켠 것처럼 화면을 새로 불러와도 그대로다
    const at = p => page.waitForFunction(p => [...document.querySelectorAll('#nasPath button')].map(b => b.textContent).join('/') === p, p);
    const places = async () => { await page.click('#nasBtn'); await at('공유 공간/여행 2026'); await page.waitForSelector('#nasGrid .p'); await page.click('#nasMain .nasClose'); await page.click('#save'); await page.click('#dirPick'); await at('모든 폴더/photo/보정'); await page.click('#nasMain .nasClose'); assert.equal(await page.inputValue('#target'), 'nas'); await page.click('#saveCancel'); };
    await places();
    if (secret || site) {
      await page.reload(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name); await places();
      s.dirs.delete('/photo/보정'); await page.click('#save'); await page.click('#dirPick'); await at('모든 폴더'); await page.waitForSelector('#nasGrid .f[title=photo]'); s.dirs.add('/photo/보정'); await page.click('#nasMain .nasClose'); await page.click('#saveCancel'); // 기억한 폴더가 지워졌으면 맨 위에서
    }
    await tidy(page, s, shot);
    await links(page, s, shot);
    await nasLibrary(page, s, shot, !!secret || !!site);
    await library(s); // 이 기기의 폴더. 시놀로지에 연결된 채로 두 곳을 오간다
    await page.click('#nasBtn'); await page.click('#nasOut'); await page.waitForSelector('#nasId'); if (site) { await page.waitForSelector('html:not(.in)'); assert.ok(!await page.isVisible('#open')); assert.equal(s.sid, ''); console.log('시놀로지 확인 완료:', want, secret ? '(로그인 유지)' : '(탭을 닫으면 로그인 끝)'); return; } assert.equal(s.sid, ''); await page.click('#nasLogin .nasClose'); assert.equal(await page.locator('#tree .nm[title^="/photo"]').count(), 0, '연결을 끊으면 시놀로지 폴더는 보이지 않는다'); if (await page.isVisible('#grid')) await page.click('#libBtn');
    await page.click('#save'); assert.equal(await page.inputValue('#target'), 'pc'); await page.click('#saveCancel');
    await unset(page); await again(page, s, shot);
    assert.deepEqual(s.missing, []);
    console.log('시놀로지 확인 완료:', want, secret ? '(로그인 저장됨)' : '(로그인 저장 안 함)');
  } finally { nas.close(); }
}
// 연결 정보를 넣기 전에는 위쪽 단추도, 왼쪽 폴더 목록의 시놀로지도 없다
async function unset(page) { assert.ok(!await page.isVisible('#nasBtn')); assert.equal(await page.locator('#addNas').count(), 0); assert.equal(await page.locator('#addPc').count(), 1); }
const settings = async page => { await page.evaluate(() => [...document.querySelectorAll('.setOpen')].find(b => b.offsetParent).click()); await page.waitForSelector('#setNas:not([hidden])'); };
// 설정에서 경로까지 넣어 다시 연결하면 그 폴더가 왼쪽에 나오고, 폴더를 더하거나 연결을 해제할 수 있다
async function again(page, s, shot) {
  const has = d => page.waitForFunction(d => !!document.querySelector(`#tree .nm[title="${d}"]`), d), gone = () => page.waitForSelector('#setNasOn', { state: 'hidden' }); s.dirs.add('/photo/보정');
  await settings(page); assert.equal(await page.inputValue('#nasId'), s.account); assert.equal(await page.inputValue('#nasPw'), ''); await page.fill('#nasPw', s.password); await page.fill('#nasDir', 'photo/보정/'); await shot('2-설정'); await page.click('#nasGo'); await page.waitForSelector('#nasOtpRow:not([hidden])'); await page.fill('#nasOtp', s.otp); await page.click('#nasGo');
  await page.waitForSelector('#setNasOn', { state: 'visible' }); await has('/photo/보정'); await page.fill('#setNasDir', '/volume1/photo/여행 2026'); await page.press('#setNasDir', 'Enter'); await has('/photo/여행 2026'); await page.waitForFunction(() => /보정.*여행 2026/.test(document.getElementById('setNasDirs').textContent)); assert.equal(await page.textContent('#setNasSay'), '');
  await page.click('#setNasFind'); await page.waitForSelector('#nasGrid .f[title=photo]'); await page.click('#nasMain .nasClose'); assert.ok(await page.isVisible('#setNasOn'));
  await page.click('#setNasOut'); await gone(); assert.equal(s.sid, ''); assert.ok(await page.isVisible('#nasLogin')); await page.click('#setClose'); await unset(page); assert.equal(await page.locator('#tree .nm[title^="/photo"]').count(), 0);
}
// 여러 장 골라 이동, 이름 변경, 삭제
async function tidy(page, s, shot) {
  const dir = '/photo/여행 2026/', to = '/photo/보정/', tile = n => page.locator(`#nasGrid .p[title^="${n}"]`), asks = () => page.evaluate(() => document.getElementById('nasAsk').open);
  const note = t => page.waitForFunction(t => document.getElementById('nasNote').textContent.includes(t), t).catch(async e => { throw new Error(t + ' 대신 ' + await page.textContent('#nasNote') + '\n' + e.message); });
  const count = n => page.waitForFunction(n => document.getElementById('nasCount').textContent === n, n), names = () => page.evaluate(() => [...document.querySelectorAll('#nasPath button')].map(b => b.textContent).join('/'));
  await page.click('#nasBtn'); await tile('IMG_0001.jpg').waitFor(); assert.ok(!await page.isVisible('#nasTools'));
  await page.click('#nasSel'); assert.ok(await page.isDisabled('#nasDelete')); for (const n of ['IMG_0001.jpg', 'IMG_0002.jpg', 'IMG_0003.jpg']) await tile(n).click(); await count('3장 선택'); assert.ok(await page.isDisabled('#nasRename')); await page.waitForTimeout(200); await shot('7-선택');
  // 이동. 한 장은 같은 이름이 있어 그대로 남는다
  s.files.set(to + 'IMG_0002.jpg', Buffer.from('원래 있던 파일')); await page.click('#nasMove'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3 && !document.getElementById('nasMsg').textContent.startsWith('불러오는')); assert.equal(await names(), '모든 폴더/photo/여행 2026');
  await page.click('#nasStay'); await count('3장 선택'); assert.equal(await names(), '공유 공간/여행 2026'); // 취소하면 고른 그대로
  await page.click('#nasMove'); await page.click('#nasPath button:nth-child(2)'); await page.waitForSelector('#nasGrid .f[title=보정]'); await shot('8-옮길 폴더'); await page.click('#nasGrid .f[title=보정]'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3); await page.click('#nasPick');
  await note('3장 중 2장을 /photo/보정 폴더로 옮겼어요'); await note('IMG_0002.jpg: 같은 이름이 이미 있어요'); await shot('9-옮김'); await count('1장 선택'); assert.equal(await tile('IMG_0001.jpg').count(), 0);
  assert.ok(s.files.has(to + 'IMG_0001.jpg') && !s.files.has(dir + 'IMG_0001.jpg') && s.files.has(dir + 'IMG_0002.jpg')); assert.equal(s.files.get(to + 'IMG_0002.jpg').toString(), '원래 있던 파일');
  // 이름 변경. 남은 한 장이 골라져 있다
  await page.click('#nasRename'); assert.equal(await page.inputValue('#askName'), 'IMG_0002'); assert.equal(await page.textContent('#askExt'), '.jpg'); await page.fill('#askName', 'a/b'); await page.click('#askGo'); assert.ok(await asks()); await page.fill('#askName', '바다'); await shot('10-이름'); await page.click('#askGo');
  await note('이름을 바꿨어요'); await tile('바다.jpg').waitFor(); assert.ok(s.files.has(dir + '바다.jpg') && !s.files.has(dir + 'IMG_0002.jpg'));
  // 삭제는 두 번 묻고, 어느 쪽에서 취소해도 지우지 않는다
  await page.click('#nasSel'); await tile('바다.jpg').click(); await tile('IMG_0004.jpg').click(); const before = s.files.size, again = () => page.waitForFunction(() => document.getElementById('askTitle').textContent.startsWith('정말') && document.getElementById('nasAsk').open);
  await page.click('#nasDelete'); await shot('11-삭제'); await page.click('#askNo'); await page.click('#nasDelete'); await page.click('#askGo'); await again(); assert.ok(await page.isDisabled('#askGo'), '연달아 눌러도 지워지지 않는다'); assert.match(await page.textContent('#askText'), /휴지통이 있어요/); await page.click('#askNo'); await page.waitForTimeout(200);
  assert.equal(s.files.size, before); assert.ok(!s.log.some(l => l.includes('Delete'))); await count('2장 선택');
  await page.click('#nasDelete'); await page.click('#askGo'); await again(); await page.waitForTimeout(900); await shot('12-정말 삭제'); await page.click('#askGo'); await note('2장을 삭제했어요'); assert.equal(s.files.size, before - 2); assert.ok(!s.files.has(dir + '바다.jpg') && !s.files.has(dir + 'IMG_0004.jpg'));
  // 사진 목록이 늦게 따라와도 지운 사진은 다시 보이지 않는다. 모두 선택은 아직 안 보이던 사진까지 고른다
  await page.click('#nasPath button:first-child'); await page.click('#nasGrid .f[title="여행 2026"]'); await tile('IMG_0005.jpg').waitFor(); assert.equal(await tile('IMG_0004.jpg').count(), 0);
  await page.click('#nasSel'); await page.click('#nasAll'); const left = [...s.files.keys()].filter(f => f.startsWith(dir)).length; await count(left + '장 선택'); await page.click('#nasAll'); await count('사진을 골라 주세요'); await page.click('#nasSel');
  // 모든 폴더에서도 같다
  await page.click('#nasTabs [data-space=files]'); await page.click('#nasGrid .f[title=photo]'); await page.click('#nasGrid .f[title=보정]'); await tile('IMG_0001.jpg').waitFor(); await page.click('#nasSel'); await tile('IMG_0001.jpg').click(); await page.click('#nasRename'); await page.fill('#askName', 'IMG_0003'); await page.click('#askGo'); await note('같은 이름이 이미 있어요');
  await page.click('#nasRename'); await page.fill('#askName', '산'); await page.press('#askName', 'Enter'); await tile('산.jpg').waitFor(); assert.ok(s.files.has(to + '산.jpg')); await page.click('#nasMain .nasClose');
}
// 사진 여러 장과 폴더를 공유하고, 목록에서 끊는다
async function links(page, s, shot) {
  const tile = n => page.locator(`#nasGrid [title^="${n}"]`), title = t => page.waitForFunction(t => document.getElementById('linkTitle').textContent === t, t), rows = n => page.waitForFunction(n => document.querySelectorAll('#linkList li').length === n, n);
  await page.click('#nasBtn'); await page.click('#nasTabs [data-space=team]'); await tile('여행 2026').waitFor(); await page.click('#nasSel'); await tile('여행 2026').click(); assert.ok(await page.isDisabled('#nasDelete'), '폴더는 지울 수 없다'); await page.waitForTimeout(200); await shot('13-폴더 선택'); await page.click('#nasSel');
  await tile('여행 2026').click(); await tile('IMG_0005.jpg').waitFor(); await page.click('#nasSel'); await tile('IMG_0005.jpg').click(); await tile('IMG_0006.jpg').click(); await page.click('#nasShare'); assert.equal(await page.inputValue('#linkDays'), '7'); await page.fill('#linkPw', 'pw 1'); await shot('14-공유'); await page.click('#linkGo');
  await title('공유 링크를 만들었어요'); await rows(1); await shot('15-링크'); assert.equal(s.albums.size, 2); const a = [...s.albums.values()].pop(); assert.equal(a.items.length, 2); assert.equal(a.password, 'pw 1'); assert.equal(a.role, 'download'); assert.ok(a.until > Date.now() / 1000 + 6 * 86400);
  await page.click('#linkList button:first-child'); await page.waitForFunction(() => document.querySelector('#linkList button').textContent === '복사했어요'); if (await page.locator('#linkList button').count() === 3 && !await page.evaluate(() => /; wv\)/.test(navigator.userAgent))) await page.click('#linkList button:nth-child(2)'); await page.click('#linkClose');
  await page.click('#nasTabs [data-space=files]'); await tile('photo').click(); await tile('보정').waitFor(); await page.click('#nasSel'); await tile('보정').click(); await page.click('#nasShare'); await page.selectOption('#linkDays', '0'); await page.click('#linkGo'); await title('공유 링크를 만들었어요'); assert.deepEqual([...s.links.values()].map(l => [l.path, l.until]), [['/photo/보정', '0']]); await page.click('#linkClose');
  await page.click('#nasShares'); await rows(3); await shot('16-공유 목록'); for (const n of [2, 1]) { await page.locator('#linkList li').last().locator('.danger').click(); await page.click('#askGo'); await rows(n); } assert.equal(s.links.size, 0);
  await page.locator('#linkList li').first().locator('.danger').click(); await page.click('#askNo'); await page.waitForTimeout(100); await rows(1); await page.click('#linkClose'); await page.click('#nasMain .nasClose');
}
module.exports = { nasFlow };

const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { fakeNas, selfSigned } = require('./fake-nas.js');
const SHOT = process.env.PHOTOJAM_SHOTS; // 폴더를 주면 화면을 찍어 둔다

// 가짜 시놀로지로 연결, 둘러보기, 열기, 저장, 연결 해제를 화면에서 해 본다. PHOTOJAM_RAW가 있으면 그 RAW를 연다.
async function nasFlow(page, tmp, { host = '127.0.0.1', stored }) {
  const raw = process.env.PHOTOJAM_RAW, nas = await fakeNas({ tls: selfSigned(tmp), otp: '123456', raw, photo: fs.readFileSync(path.join(__dirname, '../../web/sample.jpg')) }), s = nas.state, url = nas.url.replace('127.0.0.1', host);
  const shot = n => SHOT && page.screenshot({ path: path.join(SHOT, n + '.png') });
  try {
    await page.click('#nasBtn'); await page.fill('#nasAddr', url); await page.fill('#nasId', s.account); await page.fill('#nasPw', s.password); await page.click('#nasGo');
    await page.waitForSelector('#nasCert:not([hidden])'); assert.equal(s.logins, 0, '인증서를 허락하기 전에는 로그인하지 않는다'); await shot('1-인증서'); await page.click('#nasGo');
    await page.waitForSelector('#nasOtpRow:not([hidden])'); await shot('2-2단계'); await page.fill('#nasOtp', s.otp); await page.click('#nasGo');
    await page.click('#nasTabs [data-space=team]'); await page.click('#nasGrid .f[title="여행 2026"]'); await page.waitForSelector('#nasGrid .p img'); await page.waitForTimeout(300); await shot('3-사진');
    assert.ok(await page.evaluate(() => { const b = [...document.querySelectorAll('#nasGrid .p')].map(x => x.getBoundingClientRect()), n = b.findIndex(r => r.top > b[0].top); return b[n].top >= b[0].bottom; }), '사진 칸이 겹치지 않는다');
    await page.locator('#nasGrid').evaluate(g => { g.scrollTop = g.scrollHeight; }); await page.waitForFunction(() => document.querySelectorAll('#nasGrid .p').length > 100);
    const name = raw ? path.basename(raw) : '있던 사진.jpg';
    await page.locator('#nasGrid .p', { hasText: name }).click(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name, { timeout: 90000 }); await page.waitForTimeout(500); await shot('4-열림');
    await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await page.click('#save'); await page.selectOption('#target', 'nas');
    await page.click('#nasGrid .f[title=photo]'); await page.waitForSelector('#nasGrid .f[title=보정]'); await shot('5-폴더'); await page.fill('#nasNewName', '새 폴더'); await page.click('#nasMake'); await page.waitForFunction(() => document.querySelector('#nasPath button:last-child').textContent === '새 폴더'); assert.ok(s.dirs.has('/photo/새 폴더')); await page.click('#nasPath button:nth-child(2)');
    await page.click('#nasGrid .f[title=보정]'); await page.waitForFunction(() => document.querySelectorAll('#nasPath button').length === 3); await page.click('#nasPick');
    await page.waitForFunction(() => document.getElementById('dir').textContent === '/photo/보정');
    s.sid = ''; // 세션이 끊겨도 저장된다
    await page.click('#saveGo'); await page.waitForFunction(() => /저장했어요/.test(document.getElementById('saveInfo').textContent), null, { timeout: 90000 }); await shot('6-저장');
    const want = raw ? name.replace(/\.[^.]+$/, '') + '_포토잼.jpg' : '있던 사진_포토잼 (2).jpg', b = s.files.get('/photo/보정/' + want); assert.ok(b?.length > 50000 && b[0] === 0xff && b[1] === 0xd8, want);
    assert.equal(s.files.get('/photo/보정/있던 사진_포토잼.jpg').toString(), '원래 있던 파일');
    const { text, must, secret } = await stored();
    assert.ok(!text.includes(JSON.stringify(s.password).slice(1, -1)) && !text.includes(s.device), '비밀번호를 그대로 저장하지 않는다'); if (must) assert.ok(secret, '로그인 정보가 암호화되어 저장된다');
    await page.click('#saveCancel');
    // 불러온 폴더와 저장한 폴더를 따로 기억한다. 앱을 다시 켠 것처럼 화면을 새로 불러와도 그대로다
    const at = p => page.waitForFunction(p => [...document.querySelectorAll('#nasPath button')].map(b => b.textContent).join('/') === p, p);
    const places = async () => { await page.click('#nasBtn'); await at('공유 공간/여행 2026'); await page.waitForSelector('#nasGrid .p'); await page.click('#nasMain .nasClose'); await page.click('#save'); await page.click('#dirPick'); await at('모든 폴더/photo/보정'); await page.click('#nasMain .nasClose'); assert.equal(await page.inputValue('#target'), 'nas'); await page.click('#saveCancel'); };
    await places();
    if (secret) {
      await page.reload(); await page.waitForFunction(n => document.getElementById('fileName').textContent === n, name); await places();
      s.dirs.delete('/photo/보정'); await page.click('#save'); await page.click('#dirPick'); await at('모든 폴더'); await page.waitForSelector('#nasGrid .f[title=photo]'); s.dirs.add('/photo/보정'); await page.click('#nasMain .nasClose'); await page.click('#saveCancel'); // 기억한 폴더가 지워졌으면 맨 위에서
    }
    await page.click('#nasBtn'); await page.click('#nasOut'); await page.waitForSelector('#nasAddr'); assert.equal(s.sid, ''); await page.click('#nasLogin .nasClose');
    await page.click('#save'); assert.equal(await page.inputValue('#target'), 'pc'); await page.click('#saveCancel');
    console.log('시놀로지 확인 완료:', want, secret ? '(로그인 저장됨)' : '(로그인 저장 안 함)');
  } finally { nas.close(); }
}
module.exports = { nasFlow };

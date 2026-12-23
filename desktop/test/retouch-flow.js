// 지우개와 AI 노이즈 제거 확인. engine: 지우고 되돌린 픽셀과 실제 모델의 노이즈 제거. pc, phone: 화면에서 칠하고, 취소하고, 다시 연다.
const assert = require('node:assert/strict');

async function engine(page) {
  const r = await page.evaluate(async () => {
    const W = 420, H = 300, F = { x: 0, y: 0, w: 1, h: 1 }, P = o => ({ exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, rot: 0, flip: 0, angle: 0, crop: F, ...o });
    const E = new PhotoEngine(document.createElement('canvas')), out = {}, px = o => E.read(P(o), W, H), diff = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
    // 고른 배경에 노이즈를 뿌리고 가운데에 빨간 공을 둔다. 어둡게 기록된 RAW처럼 16비트로 넣는다
    let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, g = () => rnd() + rnd() + rnd() - 1.5, raw = new Uint16Array(W * H * 3), clean = [0, 0, 0];
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++, i++) raw[i] = Math.max(0, ((Math.hypot(x - 210, y - 150) < 22 ? [.6, .1, .1][c] : [.2, .28, .36][c] + x / W * .1) + g() * .03) * 65535);
    E.setRaw16(raw, W, H); out.base = E.base; let fail = ''; const er = new PhotoErase(E, { small: true, busy() {}, done() {}, fail(e, x) { fail = String(x); } });
    const first = px(), at = (p, x, y, n = 12) => { const a = [0, 0, 0]; for (let j = y - n; j < y + n; j++) for (let i = x - n; i < x + n; i++) for (let c = 0; c < 3; c++) a[c] += p[(j * W + i) * 4 + c] / (4 * n * n); return a; };
    const dev = (p, x, y, n = 12) => { const m = at(p, x, y, n); let v = 0; for (let j = y - n; j < y + n; j++) for (let i = x - n; i < x + n; i++) v += (p[(j * W + i) * 4 + 1] - m[1]) ** 2; return Math.sqrt(v / (4 * n * n)); };
    const spot = { id: 'spot1', r: 30 / W, p: [.5, .5, .502, .5] }; await er.want([spot]); out.fail = fail;
    const gone = px(); out.ball = at(first, 210, 150); out.hole = at(gone, 210, 150); out.near = [0, 1, 2].map(c => (at(gone, 150, 150)[c] + at(gone, 270, 150)[c]) / 2); out.grain = [dev(gone, 210, 150), dev(gone, 120, 150)];
    out.far = diff(first.slice(0, W * 80 * 4), gone.slice(0, W * 80 * 4));
    er.hide(true); out.hidden = diff(first, px()); er.hide(false); out.shown = diff(gone, px());
    await PhotoDenoise.run(E, (...a) => er.before('under', ...a), { tile: 256 }); E.touchRes(); er.layAll(); E.touchRes();
    const soft = px({ ai: 100 }); out.soft = [dev(soft, 210, 150), dev(soft, 120, 150)]; out.keep = at(soft, 120, 150).map((v, c) => v - at(gone, 120, 150)[c]); out.off = diff(gone, px({ ai: 0 }));
    const blob = await PhotoDenoise.pack(E, (...a) => er.before('res', ...a)); await er.want([]); out.undone = diff(first, px()); const bare = px({ ai: 100 });
    await PhotoDenoise.unpack(E, blob); E.touchRes(); out.cache = diff(bare, px({ ai: 100 })); out.gl = E.gl.getError(); return out;
  });
  console.log('지우개와 AI 노이즈 제거:', JSON.stringify(r));
  assert.equal(r.fail, ''); assert.ok(r.base > .2, '어두운 RAW');
  assert.ok(r.ball[0] - r.ball[2] > 60, '지우기 전에는 빨간 공이 있다'); r.hole.forEach((v, c) => assert.ok(Math.abs(v - r.near[c]) < 12, '주변 색으로 채운다'));
  assert.ok(r.grain[0] > r.grain[1] * .5 && r.grain[0] < r.grain[1] * 1.6, '채운 곳의 노이즈가 주변과 비슷하다'); assert.equal(r.far, 0, '다른 곳은 그대로다');
  assert.ok(r.hidden <= 1 && r.shown <= 1 && r.undone <= 1, '원본 비교와 실행 취소는 원본으로 돌아온다'); assert.ok(r.soft[0] < r.grain[1] * .5 && r.soft[1] < r.grain[1] * .5, '노이즈가 줄어든다');
  r.keep.forEach(v => assert.ok(Math.abs(v) < 3, '밝기와 색은 그대로다')); assert.ok(r.off <= 1); assert.ok(r.cache <= 1, '기억해 둔 결과가 같다'); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

const calm = page => page.waitForFunction(() => !document.getElementById('eraseInfo').textContent, null, { timeout: 90000 });
async function stroke(page) { const b = await (await page.$('#view')).boundingBox(), go = (x, y) => page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 3 });
  await go(.45, .4); await page.mouse.down(); await go(.49, .42); await page.mouse.up(); await page.waitForTimeout(150); }
async function pc(page) {
  await page.keyboard.press('e'); assert.equal(await page.getAttribute('#eraseBtn', 'aria-pressed'), 'true'); await stroke(page); assert.equal(await page.isEnabled('#eraseUndo'), true); await calm(page);
  await page.click('#eraseUndo'); assert.equal(await page.isEnabled('#eraseUndo'), false); await page.click('#undo'); assert.equal(await page.isEnabled('#eraseUndo'), true); await calm(page);
  await page.keyboard.press('r'); assert.equal(await page.getAttribute('#eraseBtn', 'aria-pressed'), 'false', '자르기를 켜면 지우개가 꺼진다'); await page.keyboard.press('r'); assert.equal(await page.getAttribute('#tabs [data-t=edit]', 'aria-pressed'), 'true', '다시 누르면 보정 탭으로');
  await page.click('#aiGo'); assert.ok(await page.isVisible('#aiStop')); await page.waitForTimeout(500); await page.click('#aiStop'); await page.waitForFunction(() => document.getElementById('aiN').value === '0' && !document.getElementById('aiGo').hidden, null, { timeout: 20000 });
  await page.click('#resetAll'); await page.keyboard.press('e'); assert.equal(await page.isEnabled('#eraseUndo'), false); await page.keyboard.press('Escape');
  await page.click('#licBtn'); await page.waitForFunction(() => /NAFNet/.test(document.getElementById('licText').textContent)); await page.click('#licBox .main');
}
async function phone(page) {
  await page.tap('#tabs [data-t=erase]'); assert.ok(await page.isVisible('#eraseSize')); await stroke(page); assert.equal(await page.isEnabled('#eraseUndo'), true); await calm(page); await page.tap('#eraseClear');
  await page.tap('#tabs [data-t=edit]'); await page.tap('#secs [data-sec=detail]'); assert.ok(await page.isVisible('#aiGo')); await page.tap('#secs [data-sec=light]'); assert.equal(await page.evaluate(() => document.body.classList.contains('erasing')), false);
}
module.exports = { engine, pc, phone };

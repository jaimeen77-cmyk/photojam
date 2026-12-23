// 오른쪽 탭과 적목현상 확인. engine: 빨간 눈동자를 찾아 눈동자만 고치는지 픽셀로 본다. pc, phone: 탭을 옮기고 화면에서 눈을 고친다.
const assert = require('node:assert/strict'), path = require('node:path');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });

// 살색 바탕에 눈 두 개(흰자, 갈색 홍채, 빨간 눈동자, 흰 반사점)와 붉은 입술을 그린다. 페이지 안에서 부른다
const face = `(W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), dot = (f, a, b, r, q = r) => { x.fillStyle = f; x.beginPath(); x.ellipse(a, b, r, q, 0, 0, 7); x.fill(); };
  x.fillStyle = '#d9a58c'; x.fillRect(0, 0, W, H); for (const e of [.35, .65]) { dot('#eee6e2', W * e, H * .4, W * .07, W * .035); dot('#6b4630', W * e, H * .4, W * .032); dot('#d02828', W * e, H * .4, W * .018); dot('#fff', W * e - W * .006, H * .4 - W * .006, W * .004); } dot('#b8484c', W * .5, H * .75, W * .1, W * .025); return c; }`;

async function engine(page) {
  const r = await page.evaluate(async face => {
    const W = 1200, H = 800, src = eval(face)(W, H), E = new PhotoEngine(document.createElement('canvas')), out = {}; E.setImage(src);
    const Z = o => ({ exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, ...o });
    const px = P => E.read(P, W, H), at = (p, x, y) => [...p.slice((y * W + x) * 4, (y * W + x) * 4 + 3)], find = (u, v, R = 90) => PhotoRedEye.find(E, u, v, R), eye = (f, o) => ({ id: 'a', size: 50, dark: 50, ...f, ...o });
    out.eye = find(.36, .41); out.wide = find(.36, .41, 200); out.skin = find(.5, .15); out.lip = find(.5, .75);
    const a = px(Z()), P = Z({ eyes: [eye(out.eye)] }), b = px(P); out.pupil = [at(a, 428, 326), at(b, 428, 326)]; out.glint = [at(a, 413, 313), at(b, 413, 313)];
    let far = 0, other = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])), t = Math.hypot(x - 420, y - 320); if (t > 34) far = Math.max(far, d); else if (t > 26) other = Math.max(other, d); }
    out.far = far; out.iris = other; out.light = at(px(Z({ eyes: [eye(out.eye, { dark: 0 })] })), 428, 326);
    // 선명도와 노이즈 줄이기를 함께 써도, 돌리고 잘라도 같은 눈이 고쳐진다
    out.mix = at(px({ ...P, shp: 60, nl: 40, nc: 40, srad: 1, sdet: 25, nd: 50 }), 428, 326);
    const Q = { ...P, rot: 1, crop: { x: .1, y: .1, w: .8, h: .8 } }, s = E.outSize(Q), q = E.read(Q, s.w, s.h), [u, v] = E.fromSrc(Q, 428.5 / W, 326.5 / H), i = (Math.floor(v * s.h) * s.w + Math.floor(u * s.w)) * 4; out.turn = [...q.slice(i, i + 3)];
    // 어둡게 기록된 RAW
    const d = src.getContext('2d').getImageData(0, 0, W, H).data, raw = new Uint16Array(W * H * 3); for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) raw[i * 3 + c] = d[i * 4 + c] * 257 * .35;
    E.setRaw16(raw, W, H); out.raw = find(.64, .4); out.rawFix = out.raw && at(px(Z({ eyes: [eye(out.raw)] })), Math.round(.65 * W) + 8, 326); out.gl = E.gl.getError(); E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  }, face);
  console.log('적목현상:', JSON.stringify(r)); const red = c => c[0] - Math.max(c[1], c[2]);
  for (const f of [r.eye, r.wide]) assert.ok(f && Math.abs(f.x - .35) < .003 && Math.abs(f.y - .4) < .004 && Math.abs(f.rx - .018) < .004 && Math.abs(f.ry - .018) < .004, '눈동자 자리 ' + JSON.stringify(f));
  assert.equal(r.skin, null, '살에는 눈이 없다'); assert.equal(r.lip, null, '입술은 눈이 아니다');
  assert.ok(red(r.pupil[0]) > 100 && red(r.pupil[1]) < 6 && r.pupil[1][0] < 60, '눈동자 ' + r.pupil); assert.ok(r.glint[1][0] > 235, '반사점이 남는다 ' + r.glint); assert.equal(r.far, 0, '다른 곳은 그대로'); assert.ok(r.iris < 20, '홍채는 거의 그대로 ' + r.iris);
  assert.ok(r.light[0] > r.pupil[1][0] && red(r.light) < 6); for (const k of ['mix', 'turn', 'rawFix']) assert.ok(r[k] && red(r[k]) < 12, k + ' ' + r[k]); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

// 그린 얼굴을 열고 눈의 화면 자리를 돌려준다
async function open(page) {
  const data = await page.evaluate(face => eval(face)(1200, 800).toDataURL('image/png').split(',')[1], face);
  await page.setInputFiles('#file', { name: '얼굴.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }); await page.waitForFunction(() => document.getElementById('fileName').textContent === '얼굴.png' && !document.getElementById('msg').textContent, null, { timeout: 30000 }); await page.waitForTimeout(300);
  return page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), side = 12, bot = 66, k = Math.min((s.width - 2 * side) / 1200, (s.height - side - bot) / 800), x = s.x + (s.width - 1200 * k) / 2, y = s.y + side + (s.height - side - bot) / 2 - 400 * k; return [.35, .65].map(e => [x + 1200 * k * e, y + 320 * k]); });
}
const eyes = page => page.locator('#eyeLayer path').count(), on = (page, t) => page.getAttribute(`#tabs [data-t=${t}]`, 'aria-pressed');

async function pc(page) {
  // 탭 하나에 칸 하나. 빈 칸의 탭은 숨는다
  for (const b of await page.locator('#tabs button').all()) { const t = await b.getAttribute('data-t'), some = await page.evaluate(t => document.querySelector(`.pane[data-p=${t}]`).childElementCount > 0, t); assert.equal(await b.isVisible(), some, t); if (!some) continue; await b.click(); assert.deepEqual(await page.$$eval('.pane', l => l.filter(p => p.offsetHeight).map(p => p.dataset.p)), [t]); }
  await page.click('#tabs [data-t=edit]'); for (const s of ['light', 'curve', 'color', 'mix', 'grade', 'calib', 'effect', 'detail', 'optics']) assert.ok(await page.isVisible(`[data-s=${s}]`), s); await page.click('#secs [data-sec=detail]'); assert.ok(await page.evaluate(() => { const a = document.querySelector('[data-s=detail]').getBoundingClientRect(), b = document.getElementById('secs').getBoundingClientRect(); return a.top >= b.bottom - 4 && a.top < b.bottom + 60; }), '항목 단추를 누르면 그 자리로 간다'); await page.click('#secs [data-sec=light]'); assert.ok(await page.evaluate(() => { const t = document.getElementById('tabs'); return t.scrollWidth <= t.clientWidth; }), '탭이 넘치지 않는다'); await shot(page, '50-보정 탭');
  const [a, b] = await open(page); await page.click('#tabs [data-t=redeye]'); await page.mouse.click(...a); assert.equal(await eyes(page), 1); assert.ok(await page.isVisible('#eyeSize'));
  await page.mouse.move(...b); await page.mouse.down(); await page.mouse.move(b[0] + 45, b[1] + 20, { steps: 4 }); await page.mouse.up(); assert.equal(await eyes(page), 2, '끌어서 찾기'); await shot(page, '51-적목현상');
  await page.mouse.click(...a); assert.equal(await eyes(page), 2, '고친 눈을 누르면 고르기만 한다'); await page.fill('#eyeDark', '90'); assert.equal(await page.textContent('#eyeDarkN'), '90'); await page.mouse.click(...b); assert.equal(await page.textContent('#eyeDarkN'), '50', '눈마다 따로 조절한다');
  await page.click('#eyeDrop'); assert.equal(await eyes(page), 1); await page.click('#undo'); assert.equal(await eyes(page), 2, '실행 취소'); assert.ok(await page.locator('#tabs [data-t=redeye].has').count());
  await page.click('#eyeClear'); assert.equal(await eyes(page), 0); await page.mouse.click(a[0], a[1] + 90); assert.match(await page.textContent('#msg'), /찾지 못했어요/); await page.keyboard.press('Escape'); assert.equal(await on(page, 'edit'), 'true');
  await page.setInputFiles('#file', path.join(__dirname, '../../web/sample.jpg')); await page.waitForFunction(() => document.getElementById('fileName').textContent === 'sample.jpg' && !document.getElementById('msg').textContent, null, { timeout: 30000 });
}

async function phone(page) {
  await page.tap('#tabs [data-t=edit]'); await page.tap('#secs [data-sec=light]'); await shot(page, '52-휴대폰 보정 탭'); assert.equal(await page.isVisible('[data-s=color]'), false, '고른 항목만 보인다'); await page.tap('#secs [data-sec=color]'); assert.ok(await page.isVisible('#temp')); await page.tap('#secs [data-sec=light]');
  for (const b of await page.$$eval('#tabs button:not([hidden])', l => l.map(b => { const r = b.getBoundingClientRect(); return [b.dataset.t, r.width, r.height, r.right]; }))) assert.ok(b[1] >= 38 && b[2] >= 48 && b[3] <= 361, '탭 크기 ' + b);
  const [a, b] = await open(page); await page.tap('#tabs [data-t=redeye]'); await page.waitForTimeout(200); await page.touchscreen.tap(...a); await page.touchscreen.tap(...b); assert.equal(await eyes(page), 2); await shot(page, '53-휴대폰 적목현상'); await page.tap('#eyeClear'); assert.equal(await eyes(page), 0);
}
module.exports = { engine, pc, phone };

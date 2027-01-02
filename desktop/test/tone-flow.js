// 사진 전체 보정 확인. engine: 자동 보정, 수평 맞추기, 렌즈와 원근, 노이즈, 색수차, 글로우를 픽셀로 본다. pc, phone: 화면의 단추와 막대.
const assert = require('node:assert/strict'), fold = require('./fold.js');

async function engine(page) {
  const r = await page.evaluate(async () => {
    const W = 900, H = 600, make = paint => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); paint(x); return c; };
    const E = new PhotoEngine(document.createElement('canvas')), F = { x: 0, y: 0, w: 1, h: 1 }, Z = o => ({ exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, rot: 0, flip: 0, angle: 0, crop: F, ...o });
    const out = {}, diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }, all = P => E.read(P, W, H);
    // 좌표를 색으로 가진 그림: 셰이더와 toSrc가 같은 곳을 가리키고, fromSrc로 돌아온다
    E.setImage(make(x => { const d = x.createImageData(W, H); for (let i = 0; i < W * H; i++) d.data.set([(i % W) / (W - 1) * 255, Math.floor(i / W) / (H - 1) * 255, 60, 255], i * 4); x.putImageData(d, 0, 0); }));
    out.same = diff(all(Z()), all(Z({ srad: 1, sdet: 25, nd: 50, glr: 50, lens: 1, ca: 1 })));
    E.lens = { d: [.9999, -.1086, .0319, -.0004] }; out.shader = out.back = 0; out.inside = true;
    [[7, 40, -30, 0, 0, 1], [-12, -60, 20, 1, 0, 0], [3, 0, 50, 2, 1, 1], [0, 25, 0, 3, 1, 1], [15, 90, 90, 0, 0, 0]].forEach(([angle, pv, ph, rot, flip, lens], t) => {
      const P = Z({ angle, pv, ph, rot, flip, lens, dist: t * 20 - 40, crop: { x: .1, y: .05, w: .7, h: .8 } }), px = E.read(P, 120, 90);
      for (let k = 0; k < 40; k++) { const X = k * 37 % 120, Y = k * 53 % 90, u = E.toSrc(P, (X + .5) / 120, (Y + .5) / 90), b = E.fromSrc(P, ...u), j = (Y * 120 + X) * 4;
        out.shader = Math.max(out.shader, Math.abs(px[j] - u[0] * 255), Math.abs(px[j + 1] - u[1] * 255)); out.back = Math.max(out.back, Math.abs(b[0] - (X + .5) / 120), Math.abs(b[1] - (Y + .5) / 90)); }
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, 0], [0, .5]]) if (E.toSrc(P, a, b, F).some(v => !(v > -.003 && v < 1.003))) out.inside = false; });
    // 건물처럼 창문이 늘어선 그림을 기울이고 원근을 준 뒤 되찾는다
    const plan = make(x => { x.fillStyle = '#b9aa96'; x.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { x.fillStyle = '#e8e4e0'; x.fillRect(30 + i * 100, 25 + j * 100, 60, 64); x.fillStyle = '#30343c'; x.fillRect(34 + i * 100, 29 + j * 100, 52, 56); } });
    E.setImage(plan); const bend = Z({ angle: 4, pv: 30, ph: 0 }), s = E.outSize(bend), px = E.read(bend, s.w, s.h), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').putImageData(new ImageData(px, s.w, s.h), 0, 0);
    E.setImage(c); out.up = Object.fromEntries(['level', 'vertical', 'auto', 'full'].map(m => [m, PhotoUpright.find(E, Z(), m)]));
    const q = out.up.full, lean = P => { const f = E.frame(P), a = E.fromSrc(P, ...g.slice(0, 2), F), b = E.fromSrc(P, ...g.slice(2), F); return Math.abs(Math.atan2((a[0] - b[0]) * f.w, (a[1] - b[1]) * f.h) * 57.3) % 180; }, g = [.8, .1, .72, .9];
    const one = PhotoUpright.guided(E, Z(), [g]); out.guided = Math.min(lean(Z(one)), 180 - lean(Z(one)));
    // 비스듬히 찍은 건물은 가로선이 멀어지며 기울어 보여도 세로선을 보고 수평을 맞춘다
    out.side = [0, 5].map(angle => { E.setImage(plan); const B = Z({ ph: 45, angle }), s = E.outSize(B), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').putImageData(new ImageData(E.read(B, s.w, s.h), s.w, s.h), 0, 0); E.setImage(c);
      return ['level', 'auto', 'full'].map(m => PhotoUpright.find(E, Z(), m)); });
    // 물체에 끊긴 수평선은 찾고, 곧게 뻗은 길 하나로는 크게 기울이지 않는다
    const sea = (x, t, gap) => { x.fillStyle = '#cfe0ee'; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, H * .6); x.rotate(t * Math.PI / 180); x.fillStyle = '#2b4a5e'; x.fillRect(-W, 0, W * 2, H); x.restore(); if (gap) { x.fillStyle = '#7a5a40'; x.beginPath(); x.ellipse(W * .45, H * .6, 120, 90, 0, 0, 7); x.fill(); } };
    E.setImage(make(x => sea(x, 3, true))); out.sea = PhotoUpright.find(E, Z(), 'level');
    E.setImage(make(x => { x.fillStyle = '#6a8a4a'; x.fillRect(0, 0, W, H); x.fillStyle = '#444'; x.beginPath(); x.moveTo(420, 60); x.lineTo(470, 60); x.lineTo(760, H); x.lineTo(160, H); x.fill(); })); out.road = ['level', 'auto', 'vertical', 'full'].map(m => PhotoUpright.find(E, Z(), m));
    // 숲처럼 선이 제멋대로면 맞추지 않는다
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; E.setImage(make(x => { x.fillStyle = '#354'; x.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { x.strokeStyle = `rgb(${rnd() * 200},${rnd() * 220},60)`; x.lineWidth = 2 + rnd() * 4; x.beginPath(); const a = rnd() * W, b = rnd() * H, t = rnd() * 7; x.moveTo(a, b); x.lineTo(a + Math.cos(t) * 90, b + Math.sin(t) * 90); x.stroke(); } }));
    out.wild = PhotoUpright.find(E, Z(), 'level');
    // 색수차: 빨강을 바깥으로 조금 키운 그림에서 재고 고친다
    const clean = all(Z()), big = new Uint8ClampedArray(clean), k = 1.004; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = (x - W / 2 + .5) / k + W / 2 - .5, Y = (y - H / 2 + .5) / k + H / 2 - .5, i = Math.max(0, Math.min(W - 2, Math.floor(X))), j = Math.max(0, Math.min(H - 2, Math.floor(Y))), u = X - i, v = Y - j, p = (j * W + i) * 4; big[(y * W + x) * 4] = (clean[p] * (1 - u) + clean[p + 4] * u) * (1 - v) + (clean[p + W * 4] * (1 - u) + clean[p + W * 4 + 4] * u) * v; }
    E.setImage(make(x => x.putImageData(new ImageData(big, W, H), 0, 0))); out.ca = [diff(all(Z()), clean), diff(all(Z({ ca: 1 })), clean), E.fringe.r[0] - 1];
    // 노이즈
    const flat = make(x => { const d = x.createImageData(W, H); for (let i = 0; i < W * H; i++) { const b = i % W < W / 2 ? 70 : 170; for (let c = 0; c < 3; c++) d.data[i * 4 + c] = b + (rnd() + rnd() + rnd() - 1.5) * 30; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); });
    const rough = p => { let s = 0, n = 0; for (let y = 20; y < 200; y++) for (let x = 20; x < 200; x++) { const i = (y * W + x) * 4; for (let c = 0; c < 3; c++) { s += (p[i + c] - 70) ** 2; n++; } } return Math.sqrt(s / n); }, edge = p => { let s = 0; for (let y = 20; y < 200; y++) s += p[(y * W + W / 2 + 1) * 4 + 1] - p[(y * W + W / 2 - 2) * 4 + 1]; return s / 180; };
    E.setImage(flat); const n0 = all(Z()), n1 = all(Z({ nl: 50, nd: 50, nc: 50 })); out.noise = [rough(n0), rough(n1), edge(n0), edge(n1)];
    // 글로우는 밝은 곳의 둘레를 밝히고, 조각으로 나눠 저장해도 이어진다
    E.setImage(make(x => { x.fillStyle = '#202020'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.fillRect(400, 250, 100, 100); })); const G = Z({ glow: 80, glr: 50 }), a = all(G), at = (p, x, y) => p[(y * W + x) * 4]; out.glow = [at(all(Z()), 385, 300), at(a, 385, 300), at(a, 20, 20)];
    const saved = await E.render({ ...G, shp: 40, nl: 20, angle: 3, pv: 10 }), sz = [saved.canvas.width, saved.canvas.height]; out.tiles = diff(saved.canvas.getContext('2d').getImageData(0, 0, ...sz).data, E.read({ ...G, shp: 40, nl: 20, angle: 3, pv: 10 }, ...sz));
    // 어둡고 밋밋한 사진을 자동으로 보정하면 밝아지고 대비가 산다
    E.setImage(make(x => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1c1a18'); g.addColorStop(1, '#6a625a'); x.fillStyle = g; x.fillRect(0, 0, W, H); })); const A = PhotoAuto(E, Z()), before = all(Z()), after = all(Z(A)), mean = p => p.reduce((s, v, i) => i % 4 < 3 ? s + v : s, 0) / (W * H * 3); out.auto = [A.exp, mean(before), mean(after)]; out.wb = PhotoAutoWB(E, Z());
    out.gl = E.gl.getError(); E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  });
  assert.equal(r.same, 0, '새 보정값이 없던 때의 기록도 똑같이 보인다'); assert.ok(r.shader < 2 && r.back < 1e-6 && r.inside, `좌표 ${r.shader} ${r.back} ${r.inside}`);
  const { level, vertical, auto, full } = r.up; for (const u of [level, vertical, auto, full]) assert.ok(u && Math.abs(u.angle + 4) < .8, JSON.stringify(r.up)); assert.ok(!level.pv && Math.abs(vertical.pv + 30) < 4 && Math.abs(full.pv + 30) < 4 && auto.pv < -15 && auto.pv > full.pv, JSON.stringify(r.up));
  r.side.forEach((l, i) => l.forEach(u => assert.ok(u && Math.abs(u.angle + [0, 5][i]) < .8, '비스듬한 건물 ' + JSON.stringify(r.side)))); assert.ok(r.sea && Math.abs(r.sea.angle + 3) < .4, '수평선 ' + JSON.stringify(r.sea)); assert.deepEqual(r.road, [null, null, null, null], '길');
  assert.ok(r.guided < .3, '안내선 ' + r.guided); assert.equal(r.wild, null, '기준이 될 선이 없으면 그대로 둔다');
  assert.ok(r.ca[1] < r.ca[0] * .5, '색수차 ' + r.ca); assert.ok(r.noise[1] < r.noise[0] * .5 && r.noise[3] > r.noise[2] * .85, '노이즈 ' + r.noise);
  assert.ok(r.glow[1] > r.glow[0] + 25 && r.glow[2] < 45, '글로우 ' + r.glow); assert.ok(r.tiles < .02, '조각 ' + r.tiles);
  assert.ok(r.auto[0] > .3 && r.auto[2] > r.auto[1] + 15, '자동 ' + r.auto); assert.ok(r.wb.temp < 0, '누런 사진은 차갑게'); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

const value = (page, k) => page.inputValue(`#${k}N`);
async function pc(page) {
  await page.click('#auto'); assert.notDeepEqual([await value(page, 'exp'), await value(page, 'hi'), await value(page, 'vib')], ['0', '0', '0'], '자동'); assert.equal(await page.isDisabled('#lens'), true, 'JPEG에는 렌즈 정보가 없다');
  await page.click('#undo'); assert.equal(await value(page, 'vib'), '0'); assert.equal(await value(page, 'sdet'), '25');
  await page.fill('#sdetN', '60'); await page.press('#sdetN', 'Tab'); await page.click('[data-reset=detail]'); assert.equal(await value(page, 'sdet'), '25', '기본값으로 돌아간다');
  await page.check('#ca'); await page.fill('#glowN', '40'); await page.press('#glowN', 'Tab'); await page.click('[data-reset=optics]'); assert.equal(await page.isChecked('#ca'), false); await page.click('[data-reset=effect]');
  await page.keyboard.press('r'); await page.click('[data-m=guide]'); assert.equal(await page.isVisible('#cropBox'), false);
  const b = await (await page.$('#stage')).boundingBox(), go = (x, y) => page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 5 });
  await go(.4, .25); await page.mouse.down(); await go(.42, .7); await page.mouse.up(); assert.ok(+await value(page, 'angle') > 1, '안내선으로 기울기가 바뀐다'); assert.equal(await page.locator('#guides path').count(), 1);
  await page.click('[data-m=off]'); assert.equal(await value(page, 'angle'), '0'); assert.ok(await page.isVisible('#cropBox')); await page.fill('#pvN', '20'); await page.press('#pvN', 'Tab'); await page.click('#rotR'); assert.deepEqual([await value(page, 'pv'), await value(page, 'ph')], ['0', '20'], '돌리면 원근도 함께 돈다');
  await page.click('[data-reset=crop]'); await page.click('#cropDone'); assert.equal(await page.isVisible('#cropBox'), false);
  // Enter로 자르기 완료: 탭, 비율 단추, 틀, 막대, 숫자 칸을 만진 뒤에도 된다. 이어서 눌러도 자르기로 되돌아가지 않는다
  const inCrop = () => page.isVisible('#cropBox'), crop = () => page.click('#tabs [data-t=crop]'), enter = async why => { await page.keyboard.press('Enter'); assert.equal(await inCrop(), false, 'Enter: ' + why); };
  await crop(); await enter('탭을 누른 뒤'); await page.keyboard.press('Enter'); assert.equal(await inCrop(), false, '한 번 더 눌러도 그대로');
  await crop(); await page.click('#ratios button:nth-child(3)'); await enter('비율을 고른 뒤'); assert.ok(await page.locator('#tabs [data-t=crop].has').count(), '자른 것이 남는다');
  await crop(); await page.click('[data-reset=crop]'); await page.waitForTimeout(300); { const q = await (await page.$('#cropBox')).boundingBox(), x = q.x + q.width, y = q.y + q.height; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 80, y - 40, { steps: 5 }); await page.mouse.up(); } await enter('틀을 끈 뒤'); assert.ok(await page.locator('#tabs [data-t=crop].has').count());
  await crop(); await page.click('#angle', { position: { x: 60, y: 15 } }); await enter('막대를 만진 뒤');
  await crop(); await page.fill('#angleN', '3'); await enter('숫자를 적은 뒤'); assert.equal(await value(page, 'angle'), '3', '적은 숫자가 남는다');
  await crop(); await page.focus('#rotR'); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter'); assert.ok(await inCrop(), 'Tab으로 고른 단추는 그 단추를 누른다');
  await page.click('[data-reset=crop]'); await page.click('#cropDone'); await page.click('#resetAll');
}
async function phone(page) {
  for (const t of ['detail', 'optics', 'crop']) { await (t === 'crop' ? page.tap('#tabs [data-t=crop]') : fold.only(page, t)); assert.ok(await page.isVisible(`section[data-s=${t}] .s >> nth=0`), t); }
  // 자르기: 모서리를 손가락으로 끌고 사진 위의 완료를 누른다. 세워도 눕혀도 완료가 가려지지 않는다
  const seen = () => page.evaluate(() => { const b = document.getElementById('cropOk'), r = b.getBoundingClientRect(); return r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; });
  const shot = async n => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: require('node:path').join(process.env.PHOTOJAM_SHOTS, n + '.png') });
  // 느린 기계에서는 틀이 늦게 그려지므로 자리가 잡힐 때까지 기다린다
  const frame = async () => { let a, b; for (let i = 0; i < 50; i++) { b = await (await page.$('#cropBox')).boundingBox(); if (a && b.width > 100 && JSON.stringify(a) === JSON.stringify(b)) break; a = b; await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))); await page.waitForTimeout(100); } return b; };
  const size = page.viewportSize(), whole = await frame(), touch = await page.context().newCDPSession(page), send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  assert.ok(await seen(), '자르기 완료가 보인다'); const x = whole.x + whole.width, y = whole.y + whole.height;
  await send('touchStart', x, y); for (let i = 1; i <= 5; i++) await send('touchMove', x - 16 * i, y - 8 * i); await send('touchEnd');
  const cut = await frame(); assert.ok(Math.abs(whole.width - cut.width - 80) < 3 && Math.abs(whole.height - cut.height - 40) < 3, '손가락으로 틀이 줄어든다'); await shot('54-휴대폰 자르기');
  await page.setViewportSize({ width: size.height, height: size.width }); await page.waitForTimeout(300); assert.ok(await seen(), '눕혀도 자르기 완료가 보인다'); await shot('55-휴대폰 눕혀 자르기'); await page.setViewportSize(size); await page.waitForTimeout(300);
  await page.fill('#angleN', '2'); await page.press('#angleN', 'Enter'); assert.ok(await page.isVisible('#cropBox'), '휴대폰 자판의 확인은 숫자만 정한다'); await page.fill('#angleN', '0'); await page.press('#angleN', 'Tab');
  await page.tap('#cropOk'); assert.equal(await page.isVisible('#cropBox'), false); assert.equal(await page.isVisible('#cropOk'), false); assert.ok(await page.isVisible('#before')); await shot('56-휴대폰 자른 뒤');
  assert.ok(await page.locator('#tabs [data-t=crop].has').count(), '자른 것이 남는다'); await page.tap('#tabs [data-t=crop]'); await page.tap('[data-reset=crop]');
  await page.tap('[data-m=level]'); await fold.only(page, 'basic'); await page.tap('#auto'); await page.tap('#undo');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않는다');
}
module.exports = { engine, pc, phone };

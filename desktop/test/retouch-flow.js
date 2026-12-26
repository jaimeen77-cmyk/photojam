// 지우개와 AI 노이즈 제거 확인. engine: 지우고 되돌린 픽셀과 실제 모델의 노이즈 제거. pc, phone: 화면에서 여러 번 칠한 뒤 지우기를 눌러 지우고, 취소한다.
const assert = require('node:assert/strict'), fold = require('./fold.js');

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
    const soft = px({ ai: 100 }); out.soft = [dev(soft, 210, 150), dev(soft, 120, 150)]; out.keep = at(soft, 120, 150).map((v, c) => v - at(gone, 120, 150)[c]); out.off = diff(gone, px({ ai: 0 })); out.levels = [0, 25, 50, 75, 100].map(ai => dev(px({ ai }), 120, 150));
    // 노이즈가 적고 어두운 조각: 모델을 그대로 쓰면 격자무늬가 생기던 밝기들. 어느 것이나 원본보다 거칠어지지 않고 밝기가 그대로여야 한다
    { const w = 256, n = w * w, rough = v => { let t = 0; for (let c = 0; c < 3; c++) for (let y = 1; y < w; y++) for (let x = 1; x < w; x++) { const i = (c * w + y) * w + x; t += (v[i] - v[i - 1]) ** 2 + (v[i] - v[i - w]) ** 2; } return Math.sqrt(t / n) * 255; }; out.dark = [];
      for (const lv of [2, 5, 10]) { const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.round(lv + g() * 2)) / 255; const d = await PhotoDenoise.tile(a, w, w), b = a.map((v, i) => v + d[i]); out.dark.push([rough(a), rough(b), d.reduce((s, v) => s + v, 0) / d.length * 255]); }
      const real = photoAI.run;
      // 4픽셀 간격의 옅은 줄은 걷어 내고, 노이즈를 지운 값은 그대로 둔다
      const noise = Float32Array.from({ length: n * 3 }, () => g() * .1); photoAI.run = async (k, { inp }) => ({ o: { data: inp.data.map((v, i) => .5 + (i % 4 ? 0 : .004)) } }); { const d = await PhotoDenoise.tile(noise.map(v => v + .5), w, w); let line = 0, off = 0; for (let i = 0; i < d.length; i++) { line += (i % 4 ? -1 / 3 : 1) * (d[i] + noise[i]); off = Math.max(off, Math.abs(d[i] + noise[i])); } out.line = [line / d.length * 4 / 2 * 255, off]; }
      photoAI.run = async (k, { inp }) => ({ o: { data: inp.data.map((v, i) => v + (i & 1 ? 9 : -9)) } }); out.stuck = (await PhotoDenoise.tile(new Float32Array(n * 3), w, w)).every(v => v === 0);
      // 밝은 조각에서 한 칸만 폭주하면 그 칸만 원본으로 두고, 멀리 있는 곳은 다 지운다
      const lit = noise.map(v => v + .7), odd = i => i % w >= 128 && i % w < 160 && (i / w | 0) % w >= 128 && (i / w | 0) % w < 160; photoAI.run = async (k, { inp }) => ({ o: { data: inp.data.map((v, i) => odd(i) ? NaN : .7) } });
      { const d = await PhotoDenoise.tile(lit, w, w); let left = 0, kept = 0; for (let i = 0; i < d.length; i++) { const x = i % w, y = (i / w | 0) % w; if (odd(i)) kept = Math.max(kept, Math.abs(d[i])); else if (x < 90 || y < 90 || x > 228 || y > 228) left = Math.max(left, Math.abs(d[i] + noise[i])); } out.one = [left, kept, d.every(Number.isFinite)]; } 
      // 밝은 선이 있어도 그 둘레에 4픽셀 간격의 줄이 생기지 않는다. 모델이 선만 조금 어둡게 했을 때
      { const y = i => (i / w | 0) % w, flat = Float32Array.from({ length: n * 3 }, (v, i) => y(i) === 100 ? .9 : .2); photoAI.run = async (k, { inp }) => ({ o: { data: inp.data.map((v, i) => y(i) === 100 ? .8 : v) } }); const d = await PhotoDenoise.tile(flat, w, w); out.ghost = d.reduce((m, v, i) => y(i) === 100 ? m : Math.max(m, Math.abs(v)), 0) * 255; } photoAI.run = real; }
    // 카메라가 만든 JPG처럼 뭉개진 굵은 노이즈: 100까지 올리면 한 번만 지운 것보다 훨씬 많이 줄고, 밝기는 그대로다
    { const w = 256, n = w * w, big = new Float32Array(n * 3), px = new Float32Array(n * 4); let t = Float32Array.from({ length: n }, () => g()); for (const step of [1, w, 1, w]) t = t.map((v, i) => (v * 2 + (t[i - step] || 0) + (t[i + step] || 0)) / 4); const sd = v => { const m = v.reduce((a, b) => a + b, 0) / v.length; return [Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) * 255, m * 255]; }, k = 8 / sd(t)[0];
      for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) big[c * n + i] = Math.round((.45 + t[i] * k) * 255) / 255; const d = await PhotoDenoise.tile(big, w, w), one = sd(big.map((v, i) => v + d[i])), low = await PhotoDenoise.coarse(big, d, w, w), all = sd(big.map((v, i) => v + d[i] + low[i % n])); out.coarse = [sd(big), one, all];
      // 모델이 색을 조금 바꿔도 넓은 곳의 평균은 그대로 두고, 잔 노이즈를 지우는 값은 남긴다
      const v = Float32Array.from({ length: n * 3 }, (x, i) => .01 + (i % 7 - 3) * .01), f = PhotoDenoise.level(v.slice(), w, w); out.level = [f.reduce((a, b) => Math.max(a, Math.abs(b)), 0), f.reduce((m, x, i) => Math.max(m, Math.abs(x - v[i] + .01)), 0)]; }
    const blob = await PhotoDenoise.pack(E, (...a) => er.before('res', ...a)); await er.want([]); out.undone = diff(first, px()); const bare = px({ ai: 100 });
    await PhotoDenoise.unpack(E, blob); E.touchRes(); out.cache = diff(bare, px({ ai: 100 }));
    // 한 물체를 여러 번 칠하면 한 항목으로, 떨어진 곳은 따로. 붓 크기가 달라도 된다. 가까운 두 물체는 서로를 옮겨 오지 않는다
    const l = er.join([{ id: 'a', r: 12 / W, p: [200 / W, .5, 200 / W, .52] }, { id: 'far', r: 6 / W, p: [.1, .1] }, { id: 'b', r: 16 / W, p: [222 / W, .5] }, { id: 'c', r: 12 / W, p: [210 / W, 128 / H, 210 / W, 172 / H] }, { id: 'x', r: 12 / W, p: [190 / W, 135 / H, 230 / W, 165 / H] }, { id: 'y', r: 12 / W, p: [190 / W, 165 / H, 230 / W, 135 / H] }]);
    out.join = l.map(e => [e.id, e.more?.length || 0]); const big = l.find(e => e.id === 'a'); await er.want([big]); const many = px(); out.many = at(many, 210, 150, 20); out.manyFar = diff(first.slice(0, W * 80 * 4), many.slice(0, W * 80 * 4)); await er.want([]); out.manyUndone = diff(first, px());
    // 생성형 지우기: 공이 사라지고, 취소하면 원본으로 돌아온다. 계산하는 도중에 취소하면 끝까지 기다리지 않는다
    await er.want([{ ...spot, id: 'gen1', ai: 1 }]); const gen = px(); out.gen = at(gen, 210, 150); out.genFar = diff(first.slice(0, W * 80 * 4), gen.slice(0, W * 80 * 4)); await er.want([]); out.genUndone = diff(first, px());
    const run = photoAI.run; let cut = false; photoAI.run = (n, i, { signal }) => new Promise((ok, no) => signal.addEventListener('abort', () => { cut = true; no(new DOMException('취소', 'AbortError')); })); er.want([{ ...spot, id: 'gen2', ai: 1 }]); await new Promise(r => setTimeout(r, 300)); await er.want([]); photoAI.run = run; out.cut = cut && !er.on.length && diff(first, px()) <= 1;
    // 줄여서 그린 그림을 늘릴 때 사진의 질감을 되살린다: 줄무늬 사진에서 흐린 그림이 줄무늬를 되찾는다
    { const w = 256, z = 4, a = new Float32Array(w * w * 3), m = new Uint8Array(w * w), b = new Float32Array(64 * 64 * 3).fill(.5), sd = (x0, y0) => { let v = 0; for (let y = y0; y < y0 + 32; y++) for (let x = x0; x < x0 + 32; x++) v += (a[(y * w + x) * 3] - .5) ** 2; return Math.sqrt(v / 1024); };
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = y * w + x, hole = Math.max(Math.abs(x - 128), Math.abs(y - 128)) < 32; m[i] = hole; a.fill(hole ? 0 : .5 + (x & 2 ? .2 : -.2), i * 3, i * 3 + 3); }
      const wk = new Worker('fill-worker.js'), r = await new Promise(ok => { wk.onmessage = e => ok(e.data); wk.postMessage({ a: a.slice(), m, w, h: w, ai: { b, w: 64, h: 64, z } }); }); wk.terminate(); a.set(r.a); out.detail = [sd(112, 112), sd(20, 20)]; }
    const two = raw.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - 280, y - 150) < 22) for (let c = 0; c < 3; c++) two[(y * W + x) * 3 + c] = raw[(y * W + x - 70) * 3 + c];
    E.setRaw16(two, W, H); er.reset(); const pair = er.join([{ id: 'l', r: 29 / W, p: [.5, .5] }, { id: 'r', r: 29 / W, p: [280 / W, .5] }]); out.pair = pair.length; await er.want(pair); const none = px(); out.red = 0; for (let y = 110; y < 190; y++) for (let x = 170; x < 320; x++) { const o = (y * W + x) * 4; if (none[o] > none[o + 2] + 40) out.red++; }
    out.fail2 = fail; out.gl = E.gl.getError(); return out;
  });
  console.log('지우개와 AI 노이즈 제거:', JSON.stringify(r));
  assert.equal(r.fail, ''); assert.ok(r.base > .2, '어두운 RAW');
  assert.ok(r.ball[0] - r.ball[2] > 60, '지우기 전에는 빨간 공이 있다'); r.hole.forEach((v, c) => assert.ok(Math.abs(v - r.near[c]) < 12, '주변 색으로 채운다'));
  assert.ok(r.grain[0] > r.grain[1] * .5 && r.grain[0] < r.grain[1] * 1.6, '채운 곳의 노이즈가 주변과 비슷하다'); assert.equal(r.far, 0, '다른 곳은 그대로다');
  assert.ok(r.hidden <= 1 && r.shown <= 1 && r.undone <= 1, '원본 비교와 실행 취소는 원본으로 돌아온다'); assert.ok(r.soft[0] < r.grain[1] * .5 && r.soft[1] < r.grain[1] * .5, '노이즈가 줄어든다');
  assert.ok(r.levels[0] - r.levels[2] > (r.levels[0] - r.levels[4]) * .8 && r.levels.every((v, i) => !i || v < r.levels[i - 1]), '가운데(50)에서도 노이즈가 거의 지워지고, 올릴수록 더 지워진다 ' + r.levels); assert.ok(r.one[0] < .05 && r.one[1] < .02 && r.one[2], '한 칸이 폭주해도 다른 곳은 지운다 ' + r.one);
  assert.ok(r.ghost < .1, '밝은 선 둘레에 없던 줄이 생기지 않는다 ' + r.ghost);
  assert.ok(r.level[0] > .025 && r.level[1] < .002, '넓은 곳의 색은 그대로다 ' + r.level);
  assert.ok(r.coarse[2][0] < r.coarse[1][0] * .8 && Math.abs(r.coarse[2][1] - r.coarse[0][1]) < 1, '굵은 노이즈도 줄고 밝기는 그대로다 ' + r.coarse);
  r.dark.forEach(([was, now, by]) => assert.ok(now <= was && Math.abs(by) < 2, '어두운 조각에 무늬가 생기지 않는다 ' + [was, now, by])); assert.ok(Math.abs(r.line[0]) < .2 && r.line[1] < .05, '4픽셀 간격의 옅은 줄이 남지 않는다 ' + r.line); assert.ok(r.stuck, '끝내 안 되면 원본 그대로 둔다');
  r.keep.forEach(v => assert.ok(Math.abs(v) < 3, '밝기와 색은 그대로다')); assert.ok(r.off <= 1); assert.ok(r.cache <= 1, '기억해 둔 결과가 같다'); assert.deepEqual(r.join, [['a', 4], ['far', 0]], '닿은 획만 묶는다'); r.many.forEach((v, c) => assert.ok(Math.abs(v - r.near[c]) < 12, '여러 획으로 칠한 공도 지워진다')); assert.equal(r.manyFar, 0); assert.ok(r.manyUndone <= 1); r.gen.forEach((v, c) => assert.ok(Math.abs(v - r.near[c]) < 16, '생성형 지우기로도 공이 지워진다')); assert.equal(r.genFar, 0); assert.ok(r.genUndone <= 1); assert.ok(r.cut, '생성형 지우기를 도중에 취소한다'); assert.ok(r.detail[0] > r.detail[1] * .8 && r.detail[0] < r.detail[1] * 1.2, '질감을 되살린다'); assert.equal(r.pair, 2); assert.equal(r.red, 0, '옆 물체를 옮겨 오지 않는다'); assert.equal(r.fail2, ''); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

const calm = page => page.waitForFunction(() => !document.getElementById('eraseInfo').textContent, null, { timeout: 90000 });
const on = (page, id) => page.isEnabled('#' + id), shot = (page, n) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: require('node:path').join(process.env.PHOTOJAM_SHOTS, n + '.png') });
// 칠한 표시를 숨기고 사진 가운데만 찍는다
async function view(page) { const b = await (await page.$('#view')).boundingBox(), hide = v => page.evaluate(v => { document.getElementById('paint').style.visibility = v; }, v); await page.mouse.move(b.x + 2, b.y + 2); await hide('hidden');
  const p = await page.screenshot({ clip: { x: b.x + b.width * .35, y: b.y + b.height * .3, width: b.width * .35, height: b.height * .3 } }); await hide(''); return p.toString('base64'); }
async function stroke(page, a = [.45, .4], c = [.49, .42]) { const b = await (await page.$('#view')).boundingBox(), go = ([x, y]) => page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 3 });
  await go(a); await page.mouse.down(); await go(c); await page.mouse.up(); await page.waitForTimeout(150); }
// 칠하기만 하면 사진은 그대로이고, 지우기를 눌러야 한꺼번에 지워진다. ok: 그 화면에서 보이는 지우기 단추
async function paint(page, ok, press) {
  assert.ok(await page.isVisible(ok), '지우기가 보인다'); assert.equal(await page.isVisible(ok === '#eraseGo' ? '#eraseOk' : '#eraseGo'), false, '지우기는 하나만 보인다'); assert.equal(await page.isEnabled(ok), false, '칠한 것이 없으면 누를 수 없다');
  const was = await view(page), dot = () => page.locator('#tabs [data-t=erase].has').count(); await stroke(page); await stroke(page, [.6, .5], [.63, .5]); await page.waitForTimeout(400);
  assert.ok(await view(page) === was, '칠하기만 하면 그대로'); assert.equal(await dot(), 0); assert.ok(await page.isEnabled(ok)); await shot(page, ok === '#eraseGo' ? '60-PC 칠한 뒤' : '60-휴대폰 칠한 뒤');
  await page.click('#undo'); await page.click('#eraseUndo'); assert.equal(await page.isEnabled(ok), false, '칠한 것부터 하나씩 뺀다'); await stroke(page); await stroke(page, [.6, .5], [.63, .5]);
  await page.click('#tabs [data-t=edit]'); assert.match(await page.textContent('#msg'), /아직 지우지 않았어요/); await page.click('#save'); assert.match(await page.textContent('#saveInfo'), /아직 지우지 않은/); await page.click('#saveCancel'); await page.click('#tabs [data-t=erase]'); assert.ok(await page.isEnabled(ok), '탭을 옮겨도 칠한 것은 남는다');
  await press(); assert.equal(await page.isEnabled(ok), false); await calm(page); await page.waitForTimeout(300); assert.ok(await view(page) !== was, '지우기를 누르면 지워진다'); assert.equal(await dot(), 1); await shot(page, ok === '#eraseGo' ? '61-PC 지운 뒤' : '61-휴대폰 지운 뒤');
  await page.click('#undo'); assert.equal(await on(page, 'eraseUndo'), false, '한 번에 지운 것은 한 번에 취소된다'); await page.click('#redo'); assert.equal(await on(page, 'eraseUndo'), true); await calm(page);
}
// 생성형 지우기를 고르고 칠해서 지우면 그 방식으로 기록되고, 계산하는 도중에 되돌릴 수 있다
async function gen(page, ok) {
  await page.click('#eraseGen'); assert.equal(await page.getAttribute('#eraseGen', 'aria-pressed'), 'true'); assert.match(await page.textContent('#eraseKindInfo'), /이 기기 안에서/); await stroke(page); await shot(page, ok === '#eraseGo' ? '63-PC 생성형' : '63-휴대폰 생성형'); await page.click(ok);
  await page.waitForFunction(() => /AI가 새로/.test(document.getElementById('eraseInfo').textContent), null, { timeout: 20000 }); await page.click('#eraseClear'); await page.waitForFunction(() => !document.getElementById('eraseInfo').textContent, null, { timeout: 8000 }); assert.equal(await page.isEnabled('#eraseUndo'), false);
  await page.click('#eraseCopy'); assert.equal(await page.getAttribute('#eraseGen', 'aria-pressed'), 'false');
}
async function pc(page) {
  await page.keyboard.press('e'); assert.equal(await page.getAttribute('#eraseBtn', 'aria-pressed'), 'true'); await paint(page, '#eraseGo', () => page.keyboard.press('Enter'));
  await page.click('#eraseClear'); assert.equal(await page.isEnabled('#eraseUndo'), false); await page.click('#undo'); assert.equal(await page.isEnabled('#eraseUndo'), true); await calm(page);
  await page.click('#eraseClear'); await gen(page, '#eraseGo');
  await page.keyboard.press('r'); assert.equal(await page.getAttribute('#eraseBtn', 'aria-pressed'), 'false', '자르기를 켜면 지우개가 꺼진다'); await page.keyboard.press('r'); assert.equal(await page.getAttribute('#tabs [data-t=edit]', 'aria-pressed'), 'true', '다시 누르면 보정 탭으로');
  await page.click('#aiGo'); assert.ok(await page.isVisible('#aiStop')); await page.waitForTimeout(500); await page.click('#aiStop'); await page.waitForFunction(() => document.getElementById('aiN').value === '0' && !document.getElementById('aiGo').checked, null, { timeout: 20000 });
  await page.click('#resetAll'); await page.keyboard.press('e'); assert.equal(await page.isEnabled('#eraseUndo'), false); await page.keyboard.press('Escape');
  await page.click('#licBtn'); await page.waitForFunction(() => /NAFNet/.test(document.getElementById('licText').textContent)); await page.click('#licBox .main');
}
async function phone(page) {
  await page.tap('#tabs [data-t=erase]'); assert.ok(await page.isVisible('#eraseSize')); await paint(page, '#eraseOk', () => page.tap('#eraseOk')); await page.tap('#eraseClear'); await gen(page, '#eraseOk');
  const seen = () => page.evaluate(() => { const b = document.getElementById('eraseOk'), r = b.getBoundingClientRect(); return r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }), size = page.viewportSize();
  await stroke(page); assert.ok(await seen(), '지우기가 가려지지 않는다'); await page.setViewportSize({ width: size.height, height: size.width }); await page.waitForTimeout(300); assert.ok(await seen(), '눕혀도 보인다'); await shot(page, '62-휴대폰 눕혀 지우기'); await page.setViewportSize(size); await page.waitForTimeout(300); await page.tap('#eraseClear');
  await fold.only(page, 'detail'); assert.ok(await page.isVisible('#aiGo')); await fold.only(page, 'basic'); assert.equal(await page.evaluate(() => document.body.classList.contains('erasing')), false);
}
module.exports = { engine, pc, phone };

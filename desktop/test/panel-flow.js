// 보정 탭 확인. engine: 효과, 포인트 색상, AI 선명 효과를 픽셀로 본다. pc, phone: 접었다 펴는 항목, 딸린 막대, 사진 위에서 고르는 도구, 색상환.
const assert = require('node:assert/strict'), path = require('node:path'), fold = require('./fold.js');
const shot = async (page, k) => process.env.PHOTOJAM_SHOTS && page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') });
const value = (page, k) => page.inputValue(`#${k}N`), SECS = ['basic', 'curve', 'mix', 'grade', 'detail', 'optics', 'effect', 'calib'];

async function engine(page) {
  const r = await page.evaluate(async () => {
    const W = 600, H = 400, c = document.createElement('canvas'), out = {}; c.width = W; c.height = H; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H);
    // 저녁 하늘, 건물, 작은 불빛들, 해, 빨강과 녹색 칠
    g.addColorStop(0, '#5a78b4'); g.addColorStop(.6, '#e6be8c'); g.addColorStop(.61, '#28301f'); g.addColorStop(1, '#1c211c'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#20242c'; for (let i = 0; i < 6; i++) x.fillRect(30 + i * 95, 120 + i % 3 * 20, 45, 200);
    x.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(100 + i * 95, 350, 2.5, 0, 7); x.fill(); } x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(420, 60, 16, 0, 7); x.fill(); x.fillStyle = '#c03028'; x.fillRect(200, 20, 40, 40); x.fillStyle = '#309040'; x.fillRect(260, 20, 40, 40);
    const E = new PhotoEngine(document.createElement('canvas')); E.setImage(c); const F = { x: 0, y: 0, w: 1, h: 1 };
    const Z = o => ({ exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, rot: 0, flip: 0, angle: 0, crop: F, ...PhotoEngine.EXTRA, ...PhotoEngine.FXOFF, ...o }), read = P => E.read(P, W, H), base = read(Z());
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; }, at = (p, u, v) => [...p.slice((v * W + u) * 4, (v * W + u) * 4 + 3)];
    const FX = { glow0: { glow: 60, gls: 0 }, glow1: { glow: 60, gls: 1 }, glow2: { glow: 60, gls: 2 }, glow3: { glow: 60, gls: 3 }, glow4: { glow: 60, gls: 4 }, ss: { ss: 60 }, sra: { sra: 60 }, tw: { tw: 60 }, fog: { atm: 60, att: 0 }, layer: { atm: 60, att: 1 }, mist: { atm: 60, att: 2 }, haze: { atm: 60, att: 3 }, ml: { ml: 60 }, my: { my: 60 }, soft: { lga: 60, lgt: 0 }, lum: { lga: 60, lgt: 1 }, orton: { lga: 60, lgt: 2 }, sorton: { lga: 60, lgt: 3 } };
    out.fx = {}; out.save = {};
    for (const k in FX) { const P = Z(FX[k]); out.fx[k] = diff(base, read(P)); const T = { ...P, angle: 4, crop: { x: .05, y: .1, w: .8, h: .8 } }, s = await E.render(T), w = s.canvas.width, h = s.canvas.height; out.save[k] = diff(s.canvas.getContext('2d').getImageData(0, 0, w, h).data, E.read(T, w, h)); }
    E.setImage(c); const first = read(Z({ ml: 60 })); out.first = diff(first, read(Z({ ml: 60 })));
    const L = E.lights(); out.stars = L.stars.length; out.sun = L.sun;
    const bw = at(read(Z({ bw: 1 })), 220, 40); out.bw = Math.max(...bw) - Math.min(...bw); out.crs = 0;
    // 태양광선: 회색 사진의 왼쪽 위에 해를 놓고 해 가까이, 중간, 먼 곳의 밝기를 본다
    { const t = document.createElement('canvas'); t.width = W; t.height = H; const z = t.getContext('2d'); z.fillStyle = '#808080'; z.fillRect(0, 0, W, H); E.setImage(t);
      const lum = sra => { const p = read(Z({ sra, srk: 100, sro: 0, sun: [.1, .15] })); return [[.2, .25], [.45, .5], [.95, .92]].map(([u, v]) => { let s = 0; for (let j = -8; j < 8; j++) for (let i = -8; i < 8; i++) s += at(p, Math.round(W * u) + i, Math.round(H * v) + j)[1]; return s / 256; }); };
      out.rays = [0, 30, 80].map(lum);
      out.reach = [0, 30, 60, 100].map(srk => { const p = read(Z({ sra: 80, srk, sun: [.1, .15] })); let n = 0; for (let i = 1; i < p.length; i += 4) n += p[i]; return n / (W * H); }); // 침투에 따른 전체 밝기
      // 사진 가운데의 해를 한 바퀴 돌며 잰 밝기. 번짐이 크면 이웃한 각도끼리의 차이가 작고, 광선 수가 0이면 어느 쪽이나 밝기가 같다
      const ring = o => { const p = read(Z({ sra: 100, srk: 30, sun: [.5, .5], ...o })), l = []; for (let i = 0; i < 180; i++) l.push(at(p, Math.round(W / 2 + 150 * Math.cos(i * Math.PI / 90)), Math.round(H / 2 + 150 * Math.sin(i * Math.PI / 90)))[1]); return { step: Math.max(...l.map((v, i) => Math.abs(v - l[(i + 2) % 180]))), span: Math.max(...l) - Math.min(...l) }; };
      out.ring = { edge: [0, 50, 100].map(srf => ring({ srf }).step), few: ring({ srn: 0 }).span, some: ring({ srn: 50 }).span, many: ring({ srn: 100 }).span };
      out.whole = [0, 50, 100].map(sro => { const p = read(Z({ sra: 80, sro, sun: [.1, .15] })); return at(p, W * .95, Math.round(H * .92))[1]; }); E.setImage(c); }
    // 포인트 색상은 고른 색만 바꾼다
    const red = E.probe(Z(), 220.5 / W, 40.5 / H), P = Z({ pts: [{ c: PhotoEngine.okLab(red), rgb: red, h: 100, s: 0, l: 0, v: 0, r: 40 }] }), q = read(P); out.point = [at(base, 220, 40), at(q, 220, 40), at(base, 280, 40), at(q, 280, 40)];
    // AI 선명 효과: 흐리게 한 줄무늬가 뚜렷해진다. 슈퍼 해상도: 두 배 크기로 나온다
    const s = document.createElement('canvas'); s.width = 160; s.height = 120; const y = s.getContext('2d'); y.filter = 'blur(1.2px)'; y.fillStyle = '#888'; y.fillRect(-9, -9, 200, 200); y.fillStyle = '#333'; for (let i = 0; i < 12; i++) y.fillRect(8 + i * 13, 10, 5, 100); y.filter = 'none';
    E.setImage(s); const soft = E.read(Z(), 160, 120), sum = p => { let a = 0; for (let v = 20; v < 100; v++) for (let u = 10; u < 150; u++) a += Math.abs(p[(v * 160 + u) * 4] - p[(v * 160 + u + 1) * 4]); return a; }; await PhotoSharpen.run(E, { tile: 128 }); E.touchSharp(); out.ai = [sum(soft), sum(E.read(Z({ ais: 100 }), 160, 120)), diff(soft, E.read(Z(), 160, 120))];
    // 화소가 많은 사진을 화면에 맞춰 넷에 하나로 줄여 보아도 AI 선명 세기와 선명하게가 눈에 띈다. 모델 대신 그대로 두 배로 키워, 겹치는 크기만 본다
    { const f = document.createElement('canvas'); f.width = 2400; f.height = 320; const v = f.getContext('2d'); v.filter = 'blur(4px)'; v.fillStyle = '#888'; v.fillRect(-20, -20, 2500, 400); v.fillStyle = '#555'; for (let i = 0; i < 60; i++) v.fillRect(i * 40, -20, 20, 400);
      const real = photoAI.run, sizes = []; photoAI.run = async (k, { inp: { data, dims: [, , h, w] } }) => { sizes.push(w); const d = new Float32Array(h * w * 12); for (let c = 0, i = 0; c < 3; c++) for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++, i++) d[i] = data[(c * h + (y >> 1)) * w + (x >> 1)]; return { out: { data: d } }; };
      let last = 0; E.setImage(f); try { await PhotoSharpen.run(E, { tile: 480, progress: p => { if (p < last) last = NaN; else last = p; } }); } finally { photoAI.run = real; } E.touchSharp(); const see = o => E.read(Z(o), 600, 80), b = see(); out.view = [PhotoSharpen.levels(8640, 5760), PhotoSharpen.levels(900, 600), last, ...[{ ais: 60 }, { ais: 100 }, { shp: 50 }, { shp: 100 }].map(o => diff(b, see(o)))]; }
    const big = await PhotoSharpen.double(s, { tile: 128 }), small = document.createElement('canvas'); small.width = 160; small.height = 120; const m = small.getContext('2d'); m.drawImage(big, 0, 0, 160, 120); const mean = c => { const p = c.getImageData(0, 0, 160, 120).data; let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i]; return s / (160 * 120); }; out.big = [big.width, big.height, Math.abs(mean(m) - mean(y))];
    out.gl = E.gl.getError(); E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  });
  console.log('효과:', JSON.stringify(r));
  for (const k in r.fx) { assert.ok(r.fx[k] > .15, k + ' 효과가 보인다 ' + r.fx[k]); assert.ok(r.save[k] < .3, k + ' 저장한 사진이 화면과 같다 ' + r.save[k]); }
  assert.equal(r.first, 0, '불빛을 찾는 첫 그림도 같다'); assert.ok(r.stars >= 5, '불빛 ' + r.stars); assert.ok(Math.abs(r.sun[0] - .7) < .06 && Math.abs(r.sun[1] - .15) < .08, '해 ' + r.sun); assert.ok(r.bw <= 1, '흑백');
  const [r0, r1, r2] = r.rays; assert.ok(r1[0] > r1[1] && r1[1] > r1[2] && r2[0] > r2[1] && r2[1] > r2[2], '해에 가까울수록 밝다 ' + JSON.stringify(r.rays));
  assert.ok(r1[0] > r0[0] + 20 && r2[0] > r1[0] + 10, '양이 클수록 해 둘레가 밝다'); assert.ok(r1[2] < r0[2] - 10 && r2[2] < r1[2] - 15, '빛이 안 닿는 곳은 어두워진다');
  assert.ok(r.reach.every((v, i) => !i || v > r.reach[i - 1] + 2), '침투가 클수록 빛이 넓게 닿는다 ' + r.reach);
  const { edge, few, some, many } = r.ring; assert.ok(edge[0] > edge[1] && edge[1] > edge[2] && edge[1] < 40 && edge[2] < 25, '번짐이 클수록 광선의 경계가 부드럽다 ' + edge); assert.ok(few <= 3 && some > 15 && many > 15, '광선 수 0은 줄기 없이 고르게 퍼진 빛 ' + [few, some, many]);
  assert.ok(r.whole[0] < r.whole[1] - 10 && r.whole[1] < r.whole[2] - 10, '전체 모습이 작으면 둘레가 어둡고 크면 밝다 ' + r.whole);
  const d = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))); assert.ok(d(r.point[0], r.point[1]) > 20 && d(r.point[2], r.point[3]) <= 1, '포인트 색상 ' + JSON.stringify(r.point));
  { const [many, one, done, a60, a100, s50, s100] = r.view; assert.deepEqual([many, one], [[3, 2, 1, 0], [0]], '큰 사진은 줄인 크기에서도 한다'); assert.ok(Math.abs(done - 1) < .001, '진행 막대가 끝까지 차례로 찬다 ' + done);
    assert.ok(a60 > 1.5 && a100 > a60 * 1.3 && s50 > 1.5 && s100 > s50 * 1.5, '줄여 보아도 선명해진 것이 보인다 ' + r.view); }
  assert.ok(r.ai[1] > r.ai[0] * 1.6 && r.ai[2] === 0, 'AI 선명 ' + r.ai); assert.ok(r.big[0] === 320 && r.big[1] === 240 && r.big[2] < 4, '슈퍼 해상도 ' + r.big); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
}

// 곡선의 점을 두 번 누르기. 더한 점은 지워지고 양 끝은 처음 자리로 가며, 다른 점은 그대로 둔다
async function curveTwice(page, tool) {
  const dots = () => page.$$eval('#curve circle', l => l.map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')])); await fold.only(page, 'curve'); await page.locator('#curve').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const o = await page.locator('#curve').boundingBox(), at = ([x, y]) => [o.x + x, o.y + y], [p0, p1] = await dots(), near = (a, b, why) => assert.ok(a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < 1), why + ' ' + JSON.stringify([a, b]));
  const mid = [p0[0] + (p1[0] - p0[0]) * .5, p0[1] + (p1[1] - p0[1]) * .7]; await tool.drag(at(p0), [0, -50]); await tool.drag(at(p1), [0, 45]); await tool.drag(at(mid), [0, -20]);
  const moved = await dots(); assert.equal(moved.length, 3); assert.ok(p0[1] - moved[0][1] > 40 && moved[2][1] - p1[1] > 35, '양 끝을 옮긴다 ' + JSON.stringify(moved));
  await page.waitForTimeout(600); await tool.twice(at(moved[0])); near(await dots(), [p0, moved[1], moved[2]], '왼쪽 끝만 돌아간다');
  await page.click('#undo'); near(await dots(), moved, '실행 취소'); await page.waitForTimeout(600); await tool.twice(at(moved[2])); near(await dots(), [moved[0], moved[1], p1], '오른쪽 끝만 돌아간다');
  await page.waitForTimeout(600); await tool.twice(at(moved[1])); near(await dots(), [moved[0], p1], '더한 점은 지워진다'); await page.waitForTimeout(600); await tool.twice(at(moved[0])); near(await dots(), [p0, p1], '곧은 선'); assert.equal(await page.locator('.acc.changed[data-s=curve]').count(), 0, '처음과 같다');
}

async function pc(page) {
  await page.click('#tabs [data-t=edit]'); assert.deepEqual(await page.$$eval('[data-p=edit] .acc', l => l.map(s => s.dataset.s)), SECS); assert.equal(await page.locator('.acc .body:visible').count(), 0, '처음에는 모두 닫혀 있다'); await shot(page, '60-닫힌 항목');
  // 누르는 곳은 왼쪽에 폴더창이 있어 사진이 작아져도 사진 안에 든다
  const b = await page.locator('#stage').boundingBox(), on = (u, v) => [b.x + b.width * u, b.y + b.height * v], drag = async (p, dx, dy) => { await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + dx, p[1] + dy, { steps: 5 }); await page.mouse.up(); };
  for (const s of SECS) { await fold.only(page, s); assert.deepEqual(await page.$$eval('.acc .body', l => l.filter(e => e.offsetHeight).map(e => e.closest('.acc').dataset.s)), [s]); await shot(page, '61-' + s); }
  // 기본: 흑백, 흰색 균형
  await fold.only(page, 'basic'); await page.click('#bw'); assert.equal(await page.getAttribute('#bw', 'aria-pressed'), 'true'); await page.click('#bw');
  await page.selectOption('#wb', 'auto'); assert.equal(await page.inputValue('#wb'), 'auto'); await page.selectOption('#wb', 'orig'); assert.equal(await value(page, 'temp'), '0');
  await page.click('#wbPick'); assert.ok(await page.isVisible('#aim')); await page.mouse.click(...on(.5, .28)); assert.equal(await page.isVisible('#aim'), false, '한 번 고르면 끝난다'); assert.equal(await page.inputValue('#wb'), 'custom'); await page.click('[data-reset=basic]'); assert.equal(await value(page, 'temp'), '0');
  // 곡선과 색상 혼합: 사진에서 끌기
  await fold.only(page, 'curve'); const pts = await page.locator('#curve circle').count(); await page.click('#curveAim'); await drag(on(.5, .4), 0, -50); assert.equal(await page.locator('#curve circle').count(), pts + 1, '누른 밝기에 점이 생긴다'); await page.click('#curveAim'); await page.click('[data-reset=curve]'); assert.equal(await page.locator('#curve circle').count(), pts);
  // 누른 시각을 정해서 보내, 느린 기계에서도 간격이 같다
  { const cdp = await page.context().newCDPSession(page); await curveTwice(page, { drag: (p, d) => drag(p, ...d), twice: async ([x, y]) => { await page.mouse.move(x, y); const t = Date.now() / 1000 - .4;
    for (const [type, clickCount, at] of [['mousePressed', 1, 0], ['mouseReleased', 1, .05], ['mousePressed', 2, .25], ['mouseReleased', 2, .3]]) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount, timestamp: t + at }); } }); await cdp.detach(); }
  // 윈도우는 배경이 투명한 목록을 밝게 펼친다. 펼친 목록의 글자와 배경은 늘 직접 정한 색이어야 한다
  assert.deepEqual(await page.$$eval('select option', l => [...new Set(l.map(o => { const c = getComputedStyle(o); return c.color + ' / ' + c.backgroundColor; }))]), ['rgb(240, 240, 240) / rgb(31, 31, 32)'], '펼친 목록의 글자색');
  await fold.only(page, 'mix'); await page.selectOption('#mixBy', 'lu'); assert.ok(await page.isVisible('#lu0') && await page.isVisible('#lu7') && !await page.isVisible('#hue0')); await page.click('#mixAim'); await drag(on(.2, .68), 0, -60); assert.ok((await page.$$eval('[id^=lu][type=range]', l => l.some(i => +i.value > 0))), '누른 색의 광도가 오른다'); await page.click('#mixAim'); await page.selectOption('#mixBy', 'c');
  // 포인트 색상
  await page.click('#ptPick'); await page.mouse.click(...on(.2, .68)); assert.equal(await page.locator('#ptList button').count(), 1); await page.fill('#pt_sN', '60'); await page.press('#pt_sN', 'Tab'); await page.check('#ptSee'); await shot(page, '62-포인트 색상'); await page.uncheck('#ptSee'); await page.click('#ptDrop'); assert.equal(await page.locator('#ptList button').count(), 0); await page.click('#undo'); assert.equal(await page.inputValue('#pt_sN'), '60', '실행 취소'); await page.click('[data-reset=mix]'); assert.equal(await page.locator('#ptList button').count(), 0);
  // 색상환
  await fold.only(page, 'grade'); assert.equal(await page.locator('.wheel:visible').count(), 3); const w = await page.locator('.wheel[data-z="1"] .disc').boundingBox(), mid = [w.x + w.width / 2, w.y + w.height / 2]; await drag(mid, w.width * .25, 0); await page.click('[data-s=grade] .chips [data-g="1"]'); assert.equal(await page.locator('.wheel:visible').count(), 1); assert.ok(Math.abs(await value(page, 'g1s') - 50) < 4 && await value(page, 'g1h') === '0', '색상환 끌기 ' + await value(page, 'g1s')); await page.click('[data-s=grade] .chips [data-g="-1"]'); await page.click('[data-reset=grade]');
  // 세부 사항: 선명하게에 딸린 막대
  await fold.only(page, 'detail'); for (const k of ['srad', 'sdet', 'smask', 'ais', 'ai', 'rd', 'sr', 'nl', 'nc']) assert.ok(await page.isVisible('#' + k), k); await page.click('#sub_shp >> xpath=preceding-sibling::*[1] >> .more'); assert.equal(await page.isVisible('#srad'), false); assert.equal(await page.isDisabled('#rd'), true, 'RAW가 아니면 쓸 수 없다');
  await page.click('#sharpGo'); assert.ok(await page.isVisible('#sharpStop')); await page.click('#sharpStop'); await page.waitForFunction(() => document.getElementById('aisN').value === '0' && !document.getElementById('sharpGo').hidden, null, { timeout: 20000 });
  // 효과: 해의 자리, 종류
  await fold.only(page, 'effect'); assert.equal(await page.isVisible('#sunPick'), false); await page.click('.s:has(#sra) .more'); await page.click('#sunPick'); await page.mouse.click(...on(.7, .3)); await page.click('#sunPick'); assert.equal(await value(page, 'sra'), '50'); assert.ok(await page.locator('.acc.changed[data-s=effect]').count()); await shot(page, '63-태양광선'); await page.selectOption('#lgt', '2'); await page.fill('#lgaN', '40'); await page.press('#lgaN', 'Tab'); await page.click('[data-reset=effect]'); assert.equal(await value(page, 'sra'), '0'); assert.equal(await page.inputValue('#lgt'), '0');
  await page.click('#resetAll'); assert.equal(await page.locator('.acc.changed').count(), 0); await fold.all(page);
}

async function phone(page) {
  await page.tap('#tabs [data-t=edit]'); await page.waitForTimeout(200); assert.equal(await page.locator('.acc .body:visible').count(), 0, '처음에는 모두 닫혀 있다'); await shot(page, '64-휴대폰 닫힌 항목');
  for (const s of SECS) { await page.tap(`[data-s=${s}] .fold`); await page.waitForTimeout(150); const [a, b, w] = await page.evaluate(s => [document.querySelector(`[data-s=${s}]`).getBoundingClientRect().top, document.getElementById('panel').getBoundingClientRect().top, document.documentElement.scrollWidth], s); if (s !== 'calib') assert.ok(Math.abs(a - b) < 6, `${s}: 편 항목이 위로 온다 ${a} ${b}`); assert.ok(w <= 360, s + ' 옆으로 넘치지 않는다'); await shot(page, '65-휴대폰 ' + s); await page.tap(`[data-s=${s}] .fold`); }
  await fold.only(page, 'detail'); for (const k of ['srad', 'sdet', 'smask']) assert.ok(await page.isVisible('#' + k), k);
  const m = await page.evaluate(() => { const r = document.querySelector('.s:has(#shp)'), a = r.querySelector('.more').getBoundingClientRect(), b = r.querySelector('label').getBoundingClientRect(); return [a.width, a.height, Math.abs(a.y + a.height / 2 - b.y - b.height / 2)]; }); assert.ok(m[0] >= 40 && m[1] >= 38 && m[2] < 4, '세모 단추 ' + m);
  // 누른 시각을 정해서 보내, 느린 기계에서도 간격이 같다. 손가락은 누를 때마다 조금씩 흔들린다
  { const cdp = await page.context().newCDPSession(page), send = (type, p, timestamp) => cdp.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
    await curveTwice(page, { drag: async (p, [dx, dy]) => { await send('touchStart', p); for (let i = 1; i <= 5; i++) await send('touchMove', [p[0] + dx * i / 5, p[1] + dy * i / 5]); await send('touchEnd'); },
      twice: async ([x, y]) => { const t = Date.now() / 1000 - .5; for (const s of [0, .38]) { await send('touchStart', [x, y], t + s); await send('touchMove', [x + 3, y + 4], t + s + .03); await send('touchEnd', null, t + s + .06); } } }); await cdp.detach(); }
  await fold.only(page, 'mix'); await page.tap('#ptPick'); const b = await page.locator('#stage').boundingBox(); await page.touchscreen.tap(b.x + b.width * .3, b.y + b.height * .6); assert.equal(await page.locator('#ptList button').count(), 1); await page.tap('#undo'); assert.equal(await page.locator('#ptList button').count(), 0); await fold.only(page, 'basic');
}
module.exports = { engine, pc, phone };

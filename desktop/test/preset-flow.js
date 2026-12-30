// 사전 설정과 보정 복사 확인. engine: 톤 커브, 색상 혼합, 그레이딩 같은 새 보정을 픽셀로 본다. pc, phone: 라이트룸 파일을 불러와 쓰고, 저장하고, 복사해 붙인다.
const assert = require('node:assert/strict'), path = require('node:path'), zlib = require('node:zlib'), folds = require('./fold.js');

// Adobe처럼 zlib과 85진법으로 접는다
function fold(text) {
  const D = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?`\'|()[]{}@%$#', n = Buffer.alloc(4), t = Buffer.from(text); n.writeUInt32LE(t.length);
  const b = Buffer.concat([n, zlib.deflateSync(t)]); let s = '';
  for (let i = 0; i < b.length; i += 4) { const c = b.subarray(i, i + 4); let v = 0; for (let k = c.length - 1; k >= 0; k--) v = v * 256 + c[k]; for (let k = 0; k <= c.length; k++) { s += D[v % 85]; v = Math.floor(v / 85); } }
  return s;
}
const li = l => `<rdf:Seq>${l.map(t => `<rdf:li>${t}</rdf:li>`).join('')}</rdf:Seq>`;
const xmp = (name, attrs, inner = '') => `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" crs:PresetType="Normal" crs:UUID="${name}" crs:HasSettings="True" ${Object.entries(attrs).map(([k, v]) => `crs:${k}="${String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')}"`).join(' ')}><crs:Name><rdf:Alt><rdf:li xml:lang="x-default">${name}</rdf:li></rdf:Alt></crs:Name>${inner}</rdf:Description></rdf:RDF></x:xmpmeta>`;
const mask = (name, local, items) => `<rdf:li><rdf:Description crs:What="Correction" crs:CorrectionAmount="1" crs:CorrectionActive="true" crs:CorrectionName="${name}" ${local}><crs:CorrectionMasks><rdf:Seq>${items.map(([type, id]) => `<rdf:li crs:What="Mask/Image" crs:MaskActive="true" crs:MaskBlendMode="0" crs:MaskInverted="false" crs:MaskSubType="${type}"${id ? ` crs:MaskSubCategoryID="${id}"` : ''}/>`).join('')}</rdf:Seq></crs:CorrectionMasks></rdf:Description></rdf:li>`;
const FULL = xmp('바다', { ProcessVersion: '15.4', WhiteBalance: 'Custom', IncrementalTemperature: '-12', IncrementalTint: '+4', Exposure2012: '+0.30', Contrast2012: '+10', Texture: '+20', Dehaze: '+15', HueAdjustmentOrange: '+15', LuminanceAdjustmentBlue: '-25', SplitToningShadowHue: '220', SplitToningShadowSaturation: '7', RedHue: '+5', CameraProfile: 'Camera PT', Sharpness: '130' },
  `<crs:ToneCurvePV2012>${li(['0, 6', '128, 140', '255, 255'])}</crs:ToneCurvePV2012><crs:ToneCurvePV2012Red>${li(['0, 0', '255, 255'])}</crs:ToneCurvePV2012Red><crs:Look><rdf:Description crs:Name="Modern 07" crs:Amount="1"/></crs:Look>`);
const OLD = xmp('옛날', { ProcessVersion: '5.7', Exposure: '+0.50', Brightness: '+50', Contrast: '+40', Shadows: '5' });
const MASK = xmp('마스크', { ProcessVersion: '15.4' }, `<crs:MaskGroupBasedCorrections><rdf:Seq>${mask('피사체 밝게', 'crs:LocalExposure2012="0.25" crs:LocalTexture="-0.15"', [[1]])}${mask('얼굴', 'crs:LocalClarity2012="-0.1"', [[3, 2], [3, 4]])}</rdf:Seq></crs:MaskGroupBasedCorrections>`);
const NOISE = xmp('노이즈', { AllowFilters: '1', Table_AB: fold('<x crs:Details="False" crs:SuperResolution="1/1" crs:Denoise="True" crs:DenoiseLumaAmount="70"/>') }, `<crs:FilterList rdf:parseType="Resource"><crs:Filters><rdf:Seq><rdf:li crs:Name="Enhance" crs:CompressedSettings="AB"/></rdf:Seq></crs:Filters></crs:FilterList>`);
const files = l => l.map(([name, text]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) }));

async function engine(page) {
  const r = await page.evaluate(async ([FULL, OLD, MASK, NOISE]) => {
    const W = 80, H = 40, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), ink = ['#808080', '#d04040', '#3060c0', '#404040', '#c0c0c0', '#40a050', '#000000', '#ffffff'];
    ink.forEach((k, i) => { x.fillStyle = k; x.fillRect(i % 4 * 20, (i >> 2) * 20, 20, 20); });
    const E = new PhotoEngine(document.createElement('canvas')); E.setImage(c); const Z = o => ({ rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, ...o });
    const see = o => { const p = E.read(Z(o), W, H); return ink.map((_, i) => [...p.slice(((i >> 2) * 20 + 10) * W * 4 + (i % 4 * 20 + 10) * 4).slice(0, 3)]); }, out = { base: see({}) };
    for (const [k, o] of Object.entries({ curve: { curve: { m: [[0, 20], [128, 160], [255, 255]] } }, red: { curve: { r: [[0, 0], [128, 160], [255, 255]] } }, part: { cvs: 60 }, hue: { hue0: 80 }, gray: { sa0: -100 }, dark: { lu5: -80 }, cool: { g0h: 220, g0s: 60 }, calib: { c0h: 100, c2s: -100 }, haze: { dhz: 60 }, fog: { dhz: -60 } })) out[k] = see(o);
    out.edge = [{ exp: .004 }, { exp: .01 }, { sh: 2 }].map(o => see(o)[0][0]);
    const f = PhotoEngine.spline([[0, 0], [64, 40], [128, 128], [255, 255]]); out.spline = [f(0), f(64 / 255) * 255, f(128 / 255) * 255, f(1)]; out.gl = E.gl.getError(); E.gl.getExtension('WEBGL_lose_context')?.loseContext();
    out.read = await Promise.all([FULL, OLD, MASK, NOISE].map(t => PhotoXmp(t, 'a.xmp'))); out.bad = await PhotoXmp('<a/>').catch(e => e.message); return out;
  }, [FULL, OLD, MASK, NOISE]);
  assert.ok(r.edge.every(v => Math.abs(v - 128) <= 2), '노출을 아주 조금 올려도 검게 깨지지 않는다 ' + r.edge);
  const near = (a, b, t = 3) => a.every((v, i) => Math.abs(v - b[i]) <= t), [G, R, B, D, L] = [0, 1, 2, 3, 4], b = r.base;
  assert.ok(near(r.curve[G], [160, 160, 160], 2) && near(r.curve[6], [20, 20, 20], 1) && near(r.curve[7], [255, 255, 255], 1), '커브 ' + r.curve); assert.ok(near(r.red[G], [160, 128, 128], 2), '빨강 커브 ' + r.red[G]);
  assert.ok(r.part[D][0] > b[D][0] + 8 && near(r.part[L], b[L]), '영역 커브 ' + r.part);
  for (const k of ['hue', 'gray', 'dark']) for (const i of [G, D, L, 6, 7]) assert.ok(near(r[k][i], b[i], 1), '색상 혼합은 회색을 바꾸지 않는다 ' + k);
  assert.ok(r.hue[R][1] > b[R][1] + 15 && near(r.hue[B], b[B], 2), '빨강 색조 ' + r.hue); assert.ok(Math.max(...r.gray[R]) - Math.min(...r.gray[R]) < 4 && near(r.gray[B], b[B], 2)); assert.ok(r.dark[B][2] < b[B][2] - 30 && near(r.dark[R], b[R], 2));
  assert.ok(r.cool[D][2] > r.cool[D][0] + 8 && near(r.cool[7], [255, 255, 255], 2), '그레이딩 ' + r.cool); assert.ok(near(r.calib[G], b[G], 2) && r.calib[R][1] > b[R][1] + 15, '카메라 보정 ' + r.calib);
  assert.ok(r.haze[G][0] < b[G][0] - 10 && r.fog[D][0] > b[D][0] + 10 && near(r.haze[7], [255, 255, 255], 1)); assert.ok(near(r.spline, [0, 40, 128, 1], .01)); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
  const [full, old, mk, noise] = r.read;
  assert.equal(full.name, '바다'); for (const [k, v] of Object.entries({ temp: -12, tint: 4, exp: .3, tex: 20, dhz: 15, hue1: 15, lu5: -25, g0h: 220, g0s: 7, c0h: 5, cam: 'Camera PT' })) assert.equal(full.v[k], v, k);
  assert.deepEqual(full.v.curve, { m: [[0, 6], [128, 140], [255, 255]] }); assert.equal('sat' in full.v, false, '파일에 없는 값은 건드리지 않는다'); assert.ok(full.note.some(t => t.includes('Modern 07')));
  assert.deepEqual([old.v.exp, old.v.con, old.v.bl], [.5, 15, 0]); assert.equal(noise.v.ai, 70); assert.deepEqual(Object.keys(noise.v), ['ai']);
  assert.deepEqual(mk.masks.map(m => [m.name, m.adj, m.parts.map(p => p.op + p.kind + (p.what || ''))]), [['피사체 밝게', { exp: 1, tex: -15 }, ['addaisubject']], ['얼굴', { cla: -10 }, ['addaiperson', 'intcolor']]]); assert.equal(r.bad, 'not-preset');
}

const value = (page, k) => page.inputValue(`#${k}N`), tile = (page, t) => page.locator(`#mine button[title="${t}"]`), said = (page, t) => page.waitForFunction(t => document.getElementById('msg').textContent.includes(t), t);
const go = (page, t) => page.click(`#tabs [data-t=${t}]`);
async function pc(page) {
  await go(page, 'preset');
  await page.setInputFiles('#xmpFile', files([['1.xmp', FULL], ['2.xmp', OLD], ['3.xmp', MASK], ['4.txt', 'x']])); await said(page, '3개를 불러왔어요'); assert.ok((await page.textContent('#msg')).includes('4.txt'));
  await go(page, 'edit'); await page.fill('#satN', '33'); await page.press('#satN', 'Tab'); await go(page, 'preset'); await tile(page, '바다').click(); await page.waitForSelector('#presetInfo:not([hidden])');
  assert.deepEqual([await value(page, 'exp'), await value(page, 'temp'), await value(page, 'shp'), await value(page, 'sat')], ['0.3', '-12', '100', '33'], '파일에 있는 값만 바뀐다'); assert.ok((await page.textContent('#presetNote')).includes('Modern 07')); assert.equal(await tile(page, '바다').getAttribute('aria-pressed'), 'true');
  await go(page, 'edit'); assert.equal(await page.locator('#curve circle').count(), 3); await page.click('[data-s=mix] .chips [data-g="5"]'); assert.equal(await value(page, 'lu5'), '-25'); assert.equal(await page.isVisible('#lu1'), false);
  // 라이트룸의 AI 마스크는 이 사진에서 다시 찾고, 없는 것은 뺀다
  await go(page, 'preset'); await tile(page, '마스크').click(); await page.waitForFunction(() => document.querySelector('#tabs [data-t=mask]').classList.contains('has') && document.getElementById('presetName').textContent === '마스크', null, { timeout: 90000 }); assert.ok((await page.textContent('#msg')).includes('사람'));
  // 복사해서 붙여넣기. 고르지 않은 항목은 그대로 둔다
  await page.keyboard.press('Control+Shift+C'); await page.uncheck('#part_light'); await page.click('#partGo'); await go(page, 'edit'); await page.click('#resetAll'); assert.equal(await page.locator('#tabs .has').count(), 0); await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await go(page, 'preset'); await page.click('#pasteBtn');
  await page.waitForFunction(() => document.getElementById('texN').value === '20', null, { timeout: 60000 }); assert.deepEqual([await value(page, 'exp'), await value(page, 'sat'), await page.locator('#tabs [data-t=mask].has').count()], ['1', '33', 1]); await page.click('#undo'); assert.equal(await value(page, 'tex'), '0', '한 번에 되돌린다'); await page.click('#redo');
  // 저장하고 이름을 바꾸고 지운다
  await page.click('#presetSave'); await page.click('#partGo'); assert.ok(await page.textContent('#partMsg'), '이름이 있어야 한다'); await page.fill('#newName', '내 바다'); await page.check('#part_light'); await page.click('#partGo'); await go(page, 'edit'); await page.click('#resetAll'); await go(page, 'preset'); await tile(page, '내 바다').click(); await page.waitForFunction(() => document.getElementById('texN').value === '20'); assert.equal(await value(page, 'exp'), '1');
  await page.click('#presetEdit'); await page.fill('#newName', '여름'); await page.click('#partGo'); assert.equal(await tile(page, '여름').count(), 1); for (const t of ['여름', '마스크', '옛날', '바다']) { await tile(page, t).click(); await page.waitForFunction(t => document.getElementById('presetName').textContent === t, t, { timeout: 60000 }); await page.click('#presetDel'); assert.equal(await tile(page, t).count(), 1, '한 번 더 묻는다'); await page.click('#presetDel'); assert.equal(await tile(page, t).count(), 0); }
  // 앱에 들어 있는 프리셋: 처음부터 보이고, 고르면 적용되고, 지우면 되살리기 단추가 나온다. 이름을 바꾼 것은 되살려도 두 개가 되지 않는다
  const all = await page.evaluate(() => PhotojamDefaults.map(p => p.name)), mine = () => page.$$eval('#mine button', l => l.map(b => b.title)), drop = async t => { await tile(page, t).click(); await page.waitForFunction(t => document.getElementById('presetName').textContent === t, t); await page.click('#presetDel'); await page.click('#presetDel'); };
  assert.deepEqual((await mine()).sort(), [...all].sort()); assert.ok(all.length > 0 && await page.isHidden('#presetBackRow')); const [x, y] = await page.evaluate(() => PhotojamDefaults.filter(p => !p.masks.length && !p.wb && !p.up && !p.v.ai && p.v.exp).map(p => p.name));
  await tile(page, x).click(); await page.waitForFunction(t => document.getElementById('presetName').textContent === t, x); assert.equal(+await value(page, 'exp'), await page.evaluate(t => +PhotojamDefaults.find(p => p.name === t).v.exp.toFixed(2), x));
  await page.click('#presetEdit'); await page.fill('#newName', '바꾼 이름'); await page.click('#partGo'); await drop(y); assert.equal((await mine()).length, all.length - 1); await page.click('#presetBack'); assert.deepEqual((await mine()).sort(), [...all.filter(t => t !== x), '바꾼 이름'].sort()); assert.ok(await page.isHidden('#presetBackRow'));
  await drop('바꾼 이름'); await page.click('#presetBack'); assert.deepEqual((await mine()).sort(), [...all].sort(), '지우고 되살리면 원래 이름으로 돌아온다');
  // 커브에 지점을 만들고 두 번 눌러 지운다
  await go(page, 'edit'); await page.click('#resetAll'); await page.locator('#curve').scrollIntoViewIfNeeded(); const q = await (await page.$('#curve')).boundingBox(), at = [q.x + q.width / 2, q.y + q.height / 2]; await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0], at[1] - 40, { steps: 4 }); await page.mouse.up(); assert.equal(await page.locator('#curve circle').count(), 3);
  await page.waitForTimeout(400); await page.mouse.dblclick(at[0], at[1] - 40); assert.equal(await page.locator('#curve circle').count(), 2); await page.click('#resetAll');
}

// 적용 강도: 0은 고르기 전, 100은 프리셋 그대로, 200은 두 배. 손으로 고친 값은 건드리지 않는다
const amount = async (page, n) => { await page.fill('#presetAmtN', String(n)); await page.press('#presetAmtN', 'Tab'); }, look = (page, ...k) => page.evaluate(k => k.map(k => document.getElementById(k + 'N').value), k);
async function strength(page) {
  const base = (name, t) => page.locator('#presets button', { hasText: name }).click(t);
  await go(page, 'edit'); await page.click('#resetAll'); await go(page, 'preset'); assert.ok(await page.isDisabled('#presetAmt'), '고른 프리셋이 없으면 쓸 수 없다');
  await go(page, 'edit'); await page.fill('#expN', '1'); await page.press('#expN', 'Tab'); await go(page, 'preset'); await base('선명한 풍경');
  assert.deepEqual([await page.isDisabled('#presetAmt'), await page.textContent('#presetAmtOf'), await page.inputValue('#presetAmtN')], [false, '선명한 풍경', '100']);
  await amount(page, 50); assert.deepEqual(await look(page, 'con', 'hi', 'vib', 'exp'), ['7', '-17', '19', '0.5']); assert.equal(await page.locator('#presets button.on').textContent(), '선명한 풍경', '강도를 바꿔도 고른 표시가 남는다');
  await amount(page, 200); assert.deepEqual(await look(page, 'con', 'hi', 'vib', 'exp'), ['28', '-70', '76', '0']); await amount(page, 0); assert.deepEqual(await look(page, 'con', 'hi', 'vib', 'exp'), ['0', '0', '0', '1'], '0은 고르기 전');
  await page.click('#undo'); assert.deepEqual([await page.inputValue('#presetAmtN'), ...await look(page, 'con')], ['200', '28'], '실행 취소하면 강도도 돌아온다');
  // 끄는 동안에도 바뀌고, 놓으면 기록이 하나만 생긴다. 두 번 누르면 100으로
  await amount(page, 100); await page.locator('#presetAmtRow').scrollIntoViewIfNeeded(); const q = await page.locator('#presetAmt').boundingBox(), y = q.y + q.height / 2; await page.mouse.move(q.x + q.width / 2, y); await page.mouse.down(); await page.mouse.move(q.x + q.width * .3, y, { steps: 5 }); await page.mouse.move(q.x + q.width * .25, y, { steps: 3 }); await page.mouse.up();
  const v = +await page.inputValue('#presetAmtN'); assert.ok(v > 35 && v < 60, '끌어서 줄이기 ' + v); await page.click('#undo'); assert.equal(await page.inputValue('#presetAmtN'), '100'); await page.click('#redo'); await page.dblclick('#presetAmtRow label'); await page.focus('#presetAmt'); await page.keyboard.press('ArrowLeft'); assert.equal(await page.inputValue('#presetAmtN'), '99', '화살표로 1씩'); await page.click('#undo'); assert.equal(await page.inputValue('#presetAmtN'), '100');
  // 손으로 고친 대비는 그대로. 다른 프리셋을 이어서 골라도 0은 처음 고르기 전이다
  await go(page, 'edit'); await page.fill('#conN', '33'); await page.press('#conN', 'Tab'); await go(page, 'preset'); await amount(page, 50); assert.deepEqual(await look(page, 'con', 'vib'), ['33', '19']);
  await base('따뜻한 오후'); await base('따뜻한 오후'); assert.deepEqual([await page.inputValue('#presetAmtN'), ...await look(page, 'temp', 'vib')], ['100', '28', '15']); await amount(page, 0); assert.deepEqual(await look(page, 'temp', 'vib', 'exp', 'con'), ['0', '0', '1', '33']);
  await base('원본'); assert.ok(await page.isDisabled('#presetAmt'));
  // 라이트룸 사전 설정: 곡선과 색 보정도 약해지고, 마스크의 세기도 따라간다
  await page.setInputFiles('#xmpFile', files([['1.xmp', FULL], ['3.xmp', MASK]])); await said(page, '2개를 불러왔어요'); await tile(page, '바다').click(); await page.waitForSelector('#presetInfo:not([hidden])'); await amount(page, 50);
  assert.deepEqual(await look(page, 'temp', 'exp', 'tex', 'hue1', 'g0h', 'g0s'), ['-6', '0.15', '10', '8', '220', '4']); assert.equal(await tile(page, '바다').getAttribute('aria-pressed'), 'true'); await go(page, 'edit'); assert.equal(await page.locator('#curve circle').count(), 3); await go(page, 'preset');
  await amount(page, 0); await go(page, 'edit'); assert.equal(await page.locator('#curve circle').count(), 2); await go(page, 'preset'); await tile(page, '마스크').click(); await page.waitForFunction(() => document.getElementById('presetAmtOf').textContent === '마스크', null, { timeout: 90000 }); await amount(page, 150);
  await go(page, 'mask'); await page.locator('#maskList .mk button').first().click(); assert.equal(await page.inputValue('#m_amtN'), '150', '마스크 세기'); await go(page, 'edit'); await page.click('#resetAll'); await go(page, 'preset'); assert.ok(await page.isDisabled('#presetAmt'));
  for (const t of ['바다', '마스크']) { await tile(page, t).click(); await page.waitForFunction(t => document.getElementById('presetName').textContent === t, t, { timeout: 60000 }); await page.click('#presetDel'); await page.click('#presetDel'); } await go(page, 'edit'); await page.click('#resetAll');
}
async function phone(page) {
  await page.tap('#tabs [data-t=preset]'); await page.setInputFiles('#xmpFile', files([['1.xmp', FULL]])); await tile(page, '바다').tap(); await page.waitForSelector('#presetInfo:not([hidden])'); await amount(page, 50); assert.deepEqual(await look(page, 'temp', 'tex'), ['-6', '10']); assert.ok(await page.evaluate(() => { const r = document.getElementById('presetAmtRow').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), '강도 막대가 화면 안에 있다'); if (process.env.PHOTOJAM_SHOTS) await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '사전설정.png') }); await amount(page, 100);
  await page.tap('#copyBtn'); assert.ok(await page.evaluate(() => { const b = document.getElementById('partBox').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; })); await page.tap('#partGo');
  await folds.only(page, 'mix'); await page.tap('[data-s=mix] .chips [data-g="1"]'); assert.equal(await value(page, 'hue1'), '15'); await folds.only(page, 'curve'); assert.ok(await page.isVisible('#curve')); if (process.env.PHOTOJAM_SHOTS) { await page.locator('#curve').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, '커브.png') }); }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '옆으로 넘치지 않는다');
  await page.tap('#tabs [data-t=preset]'); await page.tap('#presetDel'); await page.tap('#presetDel'); await page.tap('#presets button:first-child'); await folds.only(page, 'basic'); assert.equal(await value(page, 'exp'), '0'); await page.evaluate(() => document.getElementById('resetAll').click());
}
module.exports = { NOISE, engine, pc, strength, phone, FULL, MASK, files };

// 인물수정 확인. 진짜 사람 사진 대신 코드로 그린 얼굴에서 얼굴을 찾고, 항목마다 맞는 자리만 바뀌는지 픽셀로 본다. pc, phone: 탭에서 고르고, 되돌리고, 자리를 맞춘다.
const assert = require('node:assert/strict'), path = require('node:path');
const SIZE = [900, 700], SPOT = { 잡티: [370, 385], 볼: [365, 350], 눈밑: [392, 328], 눈: [392, 302], 입술: [450, 440], 목: [450, 520], 배경: [100, 100], 옷: [450, 640], 이마: [450, 200] };

const draw = () => { const W=900,H=700,c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); x.fillStyle='#8fa3b5'; x.fillRect(0,0,W,H);
 const el=(cx,cy,rx,ry,f)=>{ x.fillStyle=f; x.beginPath(); x.ellipse(cx,cy,rx,ry,0,0,7); x.fill(); };
 const g=(cx,cy,r,a,b)=>{ const q=x.createRadialGradient(cx,cy,r*.1,cx,cy,r); q.addColorStop(0,a); q.addColorStop(1,b); return q; };
 el(450,290,175,215,'#2b1d15'); x.fillStyle='#d29a7c'; x.fillRect(395,440,110,120); x.fillStyle='#34507a'; x.beginPath(); x.moveTo(170,700); x.quadraticCurveTo(230,540,395,530); x.quadraticCurveTo(450,580,505,530); x.quadraticCurveTo(670,540,730,700); x.fill();
 el(450,320,140,185,g(450,310,200,'#efc3a6','#d49b7b')); el(312,325,16,34,'#d9a283'); el(588,325,16,34,'#d9a283');
 for(const s of [-1,1]){ const e=450+s*58; el(e,300,30,20,'#c98f72'); el(e,302,27,12,'#f7f3ef'); el(e,302,11,11.5,'#4a2f1c'); el(e,302,5,5,'#0a0605'); el(e+3,298,2.5,2.5,'#fff'); x.strokeStyle='#2a1710'; x.lineWidth=4; x.beginPath(); x.ellipse(e,303,28,14,0,Math.PI*1.05,Math.PI*1.95); x.stroke(); x.lineWidth=9; x.beginPath(); x.moveTo(e-s*30,268); x.quadraticCurveTo(e+s*8,250,e+s*36,268); x.stroke(); el(e,328,30,9,'rgba(120,80,90,.35)'); }
 x.strokeStyle='rgba(150,90,65,.5)'; x.lineWidth=5; x.beginPath(); x.moveTo(436,300); x.quadraticCurveTo(430,350,424,372); x.stroke(); el(450,372,26,16,'#e2ab8c'); el(438,381,6,4,'#6a3524'); el(462,381,6,4,'#6a3524');
 x.fillStyle='#b4525a'; x.beginPath(); x.moveTo(402,425); x.quadraticCurveTo(436,408,450,415); x.quadraticCurveTo(464,408,498,425); x.quadraticCurveTo(450,462,402,425); x.fill(); x.strokeStyle='#6d2a30'; x.lineWidth=3; x.beginPath(); x.moveTo(404,425); x.quadraticCurveTo(450,434,496,425); x.stroke();
 el(370,385,7,7,'#b05545'); el(535,390,6,6,'#b05545'); el(230, 560, 45, 120, '#d9a080'); el(670, 560, 45, 120, '#d9a080'); return c; };

async function engine(page) {
  const r = await page.evaluate(async ([src, SPOT, [W, H]]) => {
    const face = (0, eval)('(' + src + ')')(), Z = { exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, srad: 1, sdet: 25, smask: 0, nl: 0, nd: 50, nc: 0, fp: 0, fg: 0, glow: 0, glr: 50, rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, masks: [], erase: [], eyes: [], person: null };
    const E = new PhotoEngine(document.createElement('canvas')), out = { px: {} }; E.setImage(face);
    const see = (v, o = {}, P = {}) => { const px = E.read({ ...Z, ...P, person: v && { v, ...o } }, W, H); return Object.fromEntries(Object.entries(SPOT).map(([k, [x, y]]) => { const s = [0, 0, 0]; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) for (let c = 0; c < 3; c++) s[c] += px[((y + j) * W + x + i) * 4 + c] / 25; return [k, s.map(Math.round)]; })); };
    const lay = (r, fix) => { const p = PhotojamPerson.plane(r, fix); E.skin.set(p); return p; };
    const f = await PhotojamPerson.find(E, Z); out.faces = f.faces.length; out.body = f.body; const at = (p, i) => [Math.round(p[i * 2] * W), Math.round(p[i * 2 + 1] * H)]; out.eye = f.faces[0] && at(f.faces[0], 159); out.lip = f.faces[0] && at(f.faces[0], 14);
    
    // 피부를 고르는 모델은 그림의 얼굴 피부를 다 찾지 못하므로, 여기서부터는 그림에서 아는 피부 자리를 쓴다
    const s = { x: W / 2, y: H / 2, s: W, a: 0, n: 256, face: new Uint8Array(65536), body: new Uint8Array(65536) }; for (let j = 0, i = 0; j < 256; j++) for (let k = 0; k < 256; k++, i++) { const x = (k + .5) / 256 * W, y = (j + .5) / 256 * W + (H - W) / 2; if (((x - 450) / 140) ** 2 + ((y - 320) / 185) ** 2 < 1) s.face[i] = 255; else if (Math.abs(x - 450) < 55 && y > 480 && y < 548) s.body[i] = 255; } f.segs = [s];
    out.early = see({ br: 100 }); lay(f); out.none = see(null); out.zero = see({ sm: 0 });
    for (const [k, v] of Object.entries({ bl: 100, dk: 100, br: 60, dim: -60, sm: 100, tx: 100, po: 100, fr: 100, ev: 100, sh: 100, gl: 100 })) out.px[k] = see(k === 'dim' ? { br: v } : { [k]: v });
    out.noBody = see({ br: 60 }, { body: 0 }); lay(f, { 0: [.3, 0, 1, 0] }); out.moved = see({ dk: 100 }); lay(f);
    // 원본 픽셀을 바꾼 뒤에도 피부를 다시 읽는다
    E.touchSrc(); out.again = see({ bl: 100 }); out.gl = E.gl.getError();
    // 눕힌 사진은 돌린 뒤에 찾고, 자리는 원본에 맞는다
    const side = document.createElement('canvas'); side.width = H; side.height = W; const x = side.getContext('2d'); x.translate(0, W); x.rotate(-Math.PI / 2); x.drawImage(face, 0, 0); E.setImage(side); const g = await PhotojamPerson.find(E, Z, 1); out.side = g.faces[0] && [g.faces[0][14 * 2], g.faces[0][14 * 2 + 1]];
    const blank = document.createElement('canvas'); blank.width = blank.height = 300; blank.getContext('2d').fillRect(0, 0, 300, 300); E.setImage(blank); const n = await PhotojamPerson.find(E, Z); out.blank = [n.faces.length, n.body];
    E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  }, [draw.toString(), SPOT, SIZE]);
  const diff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), lum = a => a[0] * .21 + a[1] * .72 + a[2] * .07, n = r.none;
  assert.equal(r.faces, 1); assert.equal(r.body, true); assert.ok(Math.hypot(r.eye[0] - 392, r.eye[1] - 292) < 16, '눈 ' + r.eye); assert.ok(Math.hypot(r.lip[0] - 450, r.lip[1] - 434) < 16, '입 ' + r.lip);
  assert.deepEqual(r.early, n, '찾기 전에는 바뀌지 않는다'); assert.deepEqual(r.zero, n, '값이 0이면 그대로다');
  for (const [k, p] of Object.entries(r.px)) for (const s of ['배경', '옷', '눈', '입술']) assert.ok(diff(p[s], n[s]) <= 2, `${k}: ${s}은 그대로다 ${p[s]} ${n[s]}`);
  const gap = p => diff(p['잡티'], n['볼']); assert.ok(gap(n) > 50 && gap(r.px.bl) < gap(n) * .4, `잡티 제거 ${n['잡티']} ${r.px.bl['잡티']}`); assert.ok(diff(r.px.bl['볼'], n['볼']) < 8, '볼은 그대로다');
  assert.ok(lum(r.px.dk['눈밑']) > lum(n['눈밑']) + 6, `다크서클 ${n['눈밑']} ${r.px.dk['눈밑']}`); assert.ok(diff(r.px.dk['볼'], n['볼']) <= 2);
  for (const s of ['이마', '볼', '목']) { assert.ok(lum(r.px.br[s]) > lum(n[s]) + 5, '밝게 ' + s); assert.ok(lum(r.px.dim[s]) < lum(n[s]) - 5, '어둡게 ' + s); }
  assert.ok(diff(r.noBody['목'], n['목']) <= 2 && lum(r.noBody['이마']) > lum(n['이마']) + 5, '몸 피부 빼기'); assert.ok(diff(r.moved['눈밑'], n['눈밑']) <= 3, '자리를 옮기면 눈 밑도 옮겨진다');
  assert.ok(Math.max(...Object.keys(n).map(k => diff(r.again[k], r.px.bl[k]))) <= 2); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
  assert.ok(r.side && Math.hypot(r.side[0] - 434 / 700, r.side[1] - .5) < .04, '눕힌 사진 ' + r.side); assert.deepEqual(r.blank, [0, false]);
}

const open = (page, what) => page.evaluate(async src => { const c = src && (0, eval)('(' + src + ')')(), b = c ? await new Promise(k => c.toBlob(k, 'image/png')) : await (await fetch('sample.jpg')).blob();
  const d = new DataTransfer(); d.items.add(new File([b], c ? '얼굴.png' : '예시 사진.jpg', { type: b.type })); const i = document.getElementById('file'); i.files = d.files; i.dispatchEvent(new Event('change')); }, what);
const info = (page, re) => page.waitForFunction(s => new RegExp(s).test(document.getElementById('personInfo').textContent), re, { timeout: 90000 });
const shot = async (page, k) => { if (process.env.PHOTOJAM_SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') }); } };
const back = async page => { await open(page, ''); await page.waitForFunction(() => document.getElementById('fileName').textContent === '예시 사진.jpg'); };

async function pc(page) {
  await page.click('#tabs [data-t=person]'); await info(page, '찾지 못했어요'); assert.ok(await page.isDisabled('#p_sm') && await page.isDisabled('#personSets button:text-is("화사하게")'), '사람이 없으면 쓸 수 없다');
  await open(page, draw.toString()); await info(page, '하나를 찾았어요'); assert.ok(await page.isEnabled('#p_dk'));
  await page.click('#personSets button:text-is("프로필 사진")'); assert.equal(await page.inputValue('#p_blN'), '80'); assert.equal(await page.getAttribute('#personSets button:text-is("프로필 사진")', 'aria-pressed'), 'true');
  await page.fill('#p_brN', '35'); await page.press('#p_brN', 'Tab'); await page.click('#undo'); assert.equal(await page.inputValue('#p_brN'), '10', '실행 취소'); await shot(page, '인물-pc');
  await page.click('#personFit'); const h = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(), x = h.x + h.width / 2, y = h.y + h.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y + 10, { steps: 4 }); await page.mouse.up();
  const g = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(); assert.ok(Math.abs(g.x - h.x - 40) < 3 && Math.abs(g.y - h.y - 10) < 3, '끈 만큼 옮겨진다'); assert.equal(await page.inputValue('#p_blN'), '80');
  await page.click('#personFitOff'); const o = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(); assert.ok(Math.abs(o.x - h.x) < 2); assert.ok(await page.isDisabled('#personFitOff')); await page.click('#personFit');
  await page.click('#tabs [data-t=edit]'); await page.click('#resetAll'); await page.click('#tabs [data-t=person]'); assert.equal(await page.inputValue('#p_blN'), '0', '모든 보정 초기화'); await back(page); await page.click('#tabs [data-t=edit]');
}

async function phone(page) {
  await open(page, draw.toString()); await page.waitForFunction(() => document.getElementById('fileName').textContent === '얼굴.png'); await page.tap('#tabs [data-t=person]'); await info(page, '하나를 찾았어요');
  await page.tap('#personSets button:text-is("화사하게")'); assert.equal(await page.inputValue('#p_brN'), '25'); await shot(page, '인물-휴대폰');
  // 손잡이만 움직인다
  await page.locator('#p_sm').scrollIntoViewIfNeeded(); const cdp = await page.context().newCDPSession(page), b = await page.locator('#p_sm').boundingBox(), x = b.x + 10 + (b.width - 20) * .35, y = b.y + b.height / 2, send = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l });
  await send('touchStart', { x, y }); for (let i = 1; i < 7; i++) await send('touchMove', { x: x + i * 12, y }); await send('touchEnd'); assert.ok(+await page.inputValue('#p_smN') > 45, '손가락으로 끌기'); await cdp.detach();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('panel').scrollWidth <= document.getElementById('panel').clientWidth), '옆으로 넘치지 않는다');
  await page.evaluate(() => document.querySelector('#personSets button:last-child').click()); await back(page); await page.tap('#tabs [data-t=edit]');
}
module.exports = { engine, pc, phone, draw };

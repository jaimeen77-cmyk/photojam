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

// 코드로 그린 전신. 배경의 격자로 둘레가 얼마나 휘는지 볼 수 있다
const figure = face=>{ const W=700,H=1100,c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d'); x.fillStyle='#b9c4cc'; x.fillRect(0,0,W,H); x.strokeStyle='#a3afb8'; x.lineWidth=2; for(let i=0;i<W;i+=50){ x.beginPath(); x.moveTo(i,0); x.lineTo(i,H); x.stroke(); } for(let i=0;i<H;i+=50){ x.beginPath(); x.moveTo(0,i); x.lineTo(W,i); x.stroke(); }
 const limb=(a,b,w0,w1,f)=>{ const L=Math.hypot(b[0]-a[0],b[1]-a[1]), nx=-(b[1]-a[1])/L, ny=(b[0]-a[0])/L; const g=x.createLinearGradient(a[0]-nx*w0,a[1]-ny*w0,a[0]+nx*w0,a[1]+ny*w0); g.addColorStop(0,f[1]); g.addColorStop(.5,f[0]); g.addColorStop(1,f[1]); x.fillStyle=g; x.beginPath(); x.moveTo(a[0]+nx*w0,a[1]+ny*w0); x.lineTo(b[0]+nx*w1,b[1]+ny*w1); x.lineTo(b[0]-nx*w1,b[1]-ny*w1); x.lineTo(a[0]-nx*w0,a[1]-ny*w0); x.fill(); x.beginPath(); x.arc(b[0],b[1],w1,0,7); x.fill(); x.beginPath(); x.arc(a[0],a[1],w0,0,7); x.fill(); };
 const sk=['#e6b494','#c98f70'], pt=['#4a5468','#333b4c'], sh=['#e8e4dc','#bdb8ae'];
 limb([385,560],[400,760],42,30,pt); limb([400,760],[405,960],30,19,pt); limb([315,560],[300,760],42,30,pt); limb([300,760],[295,960],30,19,pt); for(const X of [290,410]){ x.fillStyle='#2a2626'; x.beginPath(); x.ellipse(X,985,26,16,0,0,7); x.fill(); }
 limb([432,330],[490,450],22,17,sk); limb([490,450],[520,570],17,12,sk); limb([268,330],[210,450],22,17,sk); limb([210,450],[180,570],17,12,sk); for(const X of [524,176]){ x.fillStyle=sk[0]; x.beginPath(); x.ellipse(X,592,13,22,0,0,7); x.fill(); }
 x.fillStyle=sk[1]; x.fillRect(327,240,46,60); const g=x.createLinearGradient(260,0,440,0); g.addColorStop(0,sh[1]); g.addColorStop(.5,sh[0]); g.addColorStop(1,sh[1]); x.fillStyle=g; x.beginPath(); x.moveTo(325,285); x.quadraticCurveTo(275,295,246,325); x.lineTo(238,385); x.lineTo(280,390); x.quadraticCurveTo(300,470,272,570); x.lineTo(428,570); x.quadraticCurveTo(400,470,420,390); x.lineTo(462,385); x.lineTo(454,325); x.quadraticCurveTo(425,295,375,285); x.quadraticCurveTo(350,310,325,285); x.fill();
 x.strokeStyle='rgba(90,80,70,.4)'; x.lineWidth=5; for(const y of [430,460,495,525]){ x.beginPath(); x.moveTo(305,y); x.quadraticCurveTo(350,y+16,395,y-6); x.stroke(); }
 const f=face; const o=document.createElement('canvas'); o.width=o.height=440; const z=o.getContext('2d'); z.beginPath(); z.ellipse(220,220,176,216,0,0,7); z.clip(); z.drawImage(f,-230,-70); x.imageSmoothingQuality='high'; x.drawImage(o,350-72,105,144,170); return c; };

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
    for (const [k, v] of Object.entries({ bl: 100, dk: 100, br: 100, dim: -100, sm: 100, tx: 100, po: 100, fr: 100, ev: 100, sh: 100, gl: 100 })) out.px[k] = see(k === 'dim' ? { br: v } : { [k]: v });
    // 세기를 낮추기 전의 모습. 낮춘 정도를 이것과 견주어 잰다
    { const max = E.skin.max; E.skin.max = {}; out.full = { bl: see({ bl: 100 }), dk: see({ dk: 100 }), br: see({ br: 100 }), dim: see({ br: -100 }) }; E.skin.max = max;
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(face, 0, 0); x.fillStyle = '#b07a5c'; x.beginPath(); x.arc(535, 350, 3, 0, 7); x.fill(); SPOT.주근깨 = [535, 350]; E.setImage(c); lay(f);
      out.dot = [see(null), see({ fr: 100 })]; E.skin.max = {}; out.dot.push(see({ fr: 100 })); E.skin.max = max; delete SPOT.주근깨; E.setImage(face); lay(f); }
    // 자리 그림이 더 필요한 항목들. 흰머리와 이는 그림에 없으므로 그려 넣는다
    { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(face, 0, 0); x.fillStyle = '#c9c5c0'; x.fillRect(446, 95, 8, 30); s.hair = new Uint8Array(65536); for (let j = 0, i = 0; j < 256; j++) for (let k = 0; k < 256; k++, i++) { const X = (k + .5) / 256 * W, Y = (j + .5) / 256 * W + (H - W) / 2; if (!s.face[i] && ((X - 450) / 175) ** 2 + ((Y - 290) / 215) ** 2 < 1 && Y < 400) s.hair[i] = 255; }
      SPOT.흰머리 = [450, 110]; SPOT.흰자 = [374, 302]; SPOT.눈두덩 = [392, 280]; SPOT.광대 = [345, 372]; E.setImage(c); lay(f); out.off = see({ wh: 100 }); E.skin.set(PhotojamPerson.plane(f, {}, true)); out.plain = see(null); out.more = {};
      const col = { c: { l: '#c0142c', c: '#f58ab0', s: '#4a4248' } }; for (const k of ['wh', 'ir', 'bw', 'te', 'bg', 'fo', 'bd', 'mo', 'sl', 'go', 'mt', 'bb', 'bs', 'bm', 'gr', 'gc', 'ml', 'mg', 'mc', 'ms', 'mi', 'mb', 'mk', 'mh']) out.more[k] = see({ [k]: 100 }, col);
      E.skin.bare = true; out.bare = see({ ml: 100, mc: 100 }, col); E.skin.bare = false;
      const P = { ...Z, person: { v: { ezR: 100 } } }; out.big = see(P.person.v); out.there = E.toSrc(P, 376 / W, 302 / H); out.back = E.fromSrc(P, ...out.there); out.other = E.toSrc(P, 520 / W, 302 / H); E.setImage(face); lay(f); }
    out.noBody = see({ br: 100 }, { body: 0 }); lay(f, { 0: [.3, 0, 1, 0] }); out.moved = see({ dk: 100 }); lay(f);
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
  const gap = p => diff(p['잡티'], n['볼']); assert.ok(gap(n) > 50 && gap(r.full.bl) < gap(n) * .4, `잡티 제거 ${n['잡티']} ${r.full.bl['잡티']}`); assert.ok(diff(r.full.bl['볼'], n['볼']) < 8, '볼은 그대로다');
  assert.ok(lum(r.full.dk['눈밑']) > lum(n['눈밑']) + 6, `다크서클 ${n['눈밑']} ${r.full.dk['눈밑']}`); assert.ok(diff(r.full.dk['볼'], n['볼']) <= 2);
  for (const s of ['이마', '볼', '목']) { assert.ok(lum(r.full.br[s]) > lum(n[s]) + 9, '밝게 ' + s); assert.ok(lum(r.full.dim[s]) < lum(n[s]) - 9, '어둡게 ' + s); }
  // 끝까지 밀었을 때의 세기. 픽셀 값은 정수라 조금 어긋난다
  for (const [k, s, want, tol] of [['bl', '잡티', .2, .05], ['dk', '눈밑', .5, .1], ['br', '목', .3, .06], ['dim', '목', .3, .06]]) { const part = (lum(r.px[k][s]) - lum(n[s])) / (lum(r.full[k][s]) - lum(n[s])); if (process.env.PHOTOJAM_LOG) console.log(k, part); assert.ok(Math.abs(part - want) < tol, `${k}의 세기 ${part}`); }
  { const [o, p, q] = r.dot.map(d => lum(d['주근깨'])), part = (p - o) / (q - o); if (process.env.PHOTOJAM_LOG) console.log('fr', part, q - o); assert.ok(q - o > 10 && Math.abs(part - .3) < .06, `주근깨의 세기 ${part}`); }
  { const o = r.plain, m = r.more, far = (k, s) => diff(m[k][s], o[s]); assert.deepEqual(r.off, o, '자리 그림이 없으면 바뀌지 않는다');
    for (const k in m) for (const s of ['배경', '옷']) assert.ok(far(k, s) <= 2, `${k}: ${s}은 그대로다`);
    for (const [k, s] of [['wh', '흰자'], ['ir', '눈'], ['mo', '잡티'], ['bb', '목'], ['mt', '목'], ['go', '이마'], ['ml', '입술'], ['mc', '광대'], ['ms', '눈두덩']]) assert.ok(far(k, s) >= (k === 'go' ? 2 : 4), `${k}: ${s} ${o[s]} ${m[k][s]}`);
    for (const k of ['gr', 'gc']) assert.ok(lum(m[k]['흰머리']) < lum(o['흰머리']) - 60, k + ' ' + m[k]['흰머리']); for (const k of ['bb', 'bs', 'bm']) assert.ok(far(k, '이마') <= 2, k + ': 얼굴은 그대로다'); for (const k of ['ml', 'mc', 'ms']) assert.ok(far(k, '이마') <= 2, k);
    assert.ok(m.ml['입술'][0] - m.ml['입술'][1] > o['입술'][0] - o['입술'][1] + 15, '입술이 붉어진다'); assert.deepEqual(r.bare, o, '화장 끄고 보기');
    assert.ok(diff(r.big['볼'], o['볼']) <= 2 && r.there[0] * 900 > 377.5, '한쪽 눈만 커진다'); assert.ok(Math.hypot(r.back[0] * 900 - 376, r.back[1] * 700 - 302) < .5, '보이는 자리와 원본 자리를 오간다'); assert.ok(Math.abs(r.other[0] * 900 - 520) < .1); }
  assert.ok(diff(r.noBody['목'], n['목']) <= 2 && lum(r.noBody['이마']) > lum(n['이마']) + 1, '몸 피부 빼기'); assert.ok(diff(r.moved['눈밑'], n['눈밑']) <= 3, '자리를 옮기면 눈 밑도 옮겨진다');
  assert.ok(Math.max(...Object.keys(n).map(k => diff(r.again[k], r.px.bl[k]))) <= 2); assert.equal(r.gl, 0, 'WebGL 오류가 없다');
  assert.ok(r.side && Math.hypot(r.side[0] - 434 / 700, r.side[1] - .5) < .04, '눕힌 사진 ' + r.side); assert.deepEqual(r.blank, [0, false]);
}

const open = (page, what) => page.evaluate(async src => { const c = src && (0, eval)('(' + src + ')')(), b = c ? await new Promise(k => c.toBlob(k, 'image/png')) : await (await fetch('sample.jpg')).blob();
  const d = new DataTransfer(); d.items.add(new File([b], c ? '얼굴.png' : '예시 사진.jpg', { type: b.type })); const i = document.getElementById('file'); i.files = d.files; i.dispatchEvent(new Event('change')); }, what);
const info = (page, re) => page.waitForFunction(s => new RegExp(s).test(document.getElementById('personInfo').textContent), re, { timeout: 90000 });
const shot = async (page, k) => { if (process.env.PHOTOJAM_SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(process.env.PHOTOJAM_SHOTS, k + '.png') }); } };
const back = async page => { await open(page, ''); await page.waitForFunction(() => document.getElementById('fileName').textContent === '예시 사진.jpg'); };

// 몸매와 비율: 고른 부위의 너비와 길이가 맞는 쪽으로 바뀌고, 떨어진 배경은 그대로다. 옷과 머리선은 아는 자리를 넣고 본다
async function shape(page) {
  const r = await page.evaluate(async ([fsrc, bsrc]) => {
    const face = (0, eval)('(' + fsrc + ')')(), img = (0, eval)('(' + bsrc + ')')(face), W = 700, H = 1100, Z = { exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, temp: 0, tint: 0, vib: 0, sat: 0, cla: 0, shp: 0, vig: 0, grain: 0, srad: 1, sdet: 25, smask: 0, nl: 0, nd: 50, nc: 0, fp: 0, fg: 0, glow: 0, glr: 50, rot: 0, flip: 0, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, masks: [], erase: [], eyes: [], person: null };
    const E = new PhotoEngine(document.createElement('canvas')), out = { at: {} }; E.setImage(img); const f = await PhotojamPerson.find(E, Z); out.poses = f.poses.length; if (!out.poses) return out; out.hip = [23, 24].map(i => [f.poses[0][i][0] * W, f.poses[0][i][1] * H]); E.skin.set(PhotojamPerson.plane(f)); E.read(Z, 70, 110); E.read({ ...Z, person: { v: { ws: 1 } } }, 70, 110);
    const at = { 허리: [402, 480], 골반: [428, 560], 다리: [430, 660], 팔: [507, 460], 어깨: [462, 335], 정수리: [350, 110], 배경: [650, 700], 구석: [30, 1060], 가슴: [385, 380] };
    for (const k of ['wd', 'ws', 'ar', 'lg', 'hp', 'sw', 'tr', 'nk', 'll', 'hd', 'ch', 'cu']) { const P = { ...Z, person: { v: { [k]: 100 } } }; out.at[k] = Object.fromEntries(Object.entries(at).map(([n, [x, y]]) => { const q = E.toSrc(P, x / W, y / H), b = E.fromSrc(P, ...q); return [n, [q[0] * W - x, q[1] * H - y, Math.hypot(b[0] * W - x, b[1] * H - y)]]; })); }
    // 머리의 점(이마, 턱, 두 귀, 정수리)이 막대마다 얼마나 옮겨지는지. 전신과, 얼굴이 크게 나온 상반신
    out.head = {}; out.can = {}; const crop = document.createElement('canvas'); crop.width = 300; crop.height = 330; crop.getContext('2d').drawImage(img, 200, 90, 300, 330, 0, 0, 300, 330); const big = document.createElement('canvas'); big.width = 900; big.height = 990; big.getContext('2d').drawImage(crop, 0, 0, 900, 990);
    for (const [name, pic, ox, oy, z] of [['상반신', big, 200, 90, 3], ['전신', img, 0, 0, 1]]) { E.setImage(pic); const g = name === '전신' ? f : await PhotojamPerson.find(E, Z); if (!g.poses.length) { out.head[name] = null; continue; } E.skin.set(PhotojamPerson.plane(g)); E.read(Z, 70, 110); E.read({ ...Z, person: { v: { wd: 1 } } }, 70, 110);
      out.can[name] = ['wd', 'ws', 'ar', 'lg', 'hp', 'sw', 'tr', 'nk', 'll', 'hd', 'ch', 'cu'].filter(k => E.skin.can(k)); const pts = [[350, 125], [350, 268], [290, 200], [410, 200], [350, 112], [350, 200]].map(([x, y]) => [(x - ox) * z / pic.width, (y - oy) * z / pic.height]), body = { wd: 100, ws: 100, ar: 100, lg: 100, hp: 100, sw: 100, tr: 100, ch: 100, cu: 100 };
      const go = v => { const P = { ...Z, person: { v } }; E.skin.bend(P); return pts.map(q => E.skin.shift(P, ...q).map((d, i) => d * (i ? pic.height : pic.width) / z)); }; const o = out.head[name] = {}; for (const [k, v] of Object.entries(body)) for (const t of k === 'tr' ? [v] : [v, -v]) o[k + t] = go({ [k]: t }); o.all = go(body); o.less = go(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, k === 'tr' ? v : -v]))); o.nk = go({ nk: 60 }); o.hd = go({ hd: 60 });
      const Q = { ...Z, person: { v: body } }; E.skin.bend(Q); const { w, h, d } = E.skin.grid; let out0 = 0, fold = 1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, u = (x + .5) / w + d[i], t = (y + .5) / h + d[i + 1]; if (u < 0 || t < 0 || u > 1 || t > 1) out0++; if (x < w - 1 && y < h - 1) fold = Math.min(fold, (1 + (d[i + 4] - d[i]) * w) * (1 + (d[i + w * 4 + 1] - d[i + 1]) * h) - (d[i + w * 4] - d[i]) * w * (d[i + 5] - d[i + 1]) * h); } o.edge = [out0, fold]; const S = { ...Z, person: { v: { sw: 100 } } }; o.shoulder = E.skin.shift(S, (462 - ox) * z / pic.width, (335 - oy) * z / pic.height)[0]; }
    const s = { x: W / 2, y: H / 2, s: H, a: 0, n: 256, face: new Uint8Array(65536), body: new Uint8Array(65536), hair: new Uint8Array(65536), cloth: new Uint8Array(65536) }; for (let j = 0, i = 0; j < 256; j++) for (let k = 0; k < 256; k++, i++) { const x = (k + .5) / 256 * H + (W - H) / 2, y = (j + .5) / 256 * H; if (x > 290 && x < 410 && y > 300 && y < 560) s.cloth[i] = 255; if (((x - 350) / 57) ** 2 + ((y - 203) / 73) ** 2 < 1) s.face[i] = 255; else if (((x - 350) / 72) ** 2 + ((y - 191) / 85) ** 2 < 1) s.hair[i] = 255; }
    f.segs = [s]; const lay = hl => E.skin.set(PhotojamPerson.plane(f, {}, true, hl)); lay(null); const see = (v, c) => { const px = E.read({ ...Z, person: { v, c } }, W, H); return [[350, 400], [350, 468], [350, 484], [650, 700], [350, 138]].map(([x, y]) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)]); };
    out.plain = see({}); out.dye = see({ cc: 100 }, { w: '#b03a48' }); out.flat = see({ cw: 100 }); lay(Array.from({ length: 5 }, () => [0, -.02])); out.line = see({ hl: 100 }); out.gl = E.gl.getError(); E.gl.getExtension('WEBGL_lose_context')?.loseContext(); return out;
  }, [draw.toString(), figure.toString()]);
  assert.equal(r.poses, 1); const a = r.at; for (const k in a) { for (const s of k === 'll' ? ['구석'] : ['구석', '배경']) assert.ok(Math.hypot(a[k][s][0], a[k][s][1]) < .5, `${k}: 떨어진 배경은 그대로다 ${a[k][s]}`); for (const s in a[k]) assert.ok(a[k][s][2] < .6, `${k} ${s}: 보이는 자리와 원본 자리를 오간다 ${a[k][s]}`); }
  for (const [k, s] of [['wd', '허리'], ['ws', '허리'], ['hp', '골반'], ['lg', '다리'], ['ar', '팔'], ['sw', '어깨']]) assert.ok(a[k][s][0] < -1, `${k}: ${s}의 바깥쪽이 더 넓어진다 ${a[k][s]}`);
  for (const k of ['nk', 'll', 'hd']) assert.ok(a[k]['정수리'][1] > 2, `${k}: 머리 위쪽이 올라간다 ${a[k]['정수리']}`); assert.ok(Math.hypot(...a.ch['가슴'].slice(0, 2)) > .3 && a.cu['가슴'][1] > .5);
  for (const [n, h] of Object.entries(r.head)) { assert.ok(h, n + '에서 몸을 찾는다'); const { nk, hd, edge, shoulder, ...body } = h; for (const [k, l] of Object.entries(body)) for (const d of l) assert.ok(Math.hypot(...d) < .3, `${n} ${k}: 머리는 그대로다 ${JSON.stringify(l)}`);
    assert.ok(nk.slice(0, 4).every(d => Math.hypot(d[0] - nk[5][0], d[1] - nk[5][1]) < 1) && nk[5][1] > 1, `${n}: 목 길이는 얼굴을 모양 그대로 올린다 ${JSON.stringify(nk)}`); const wide = (hd[2][0] - hd[3][0]) / 120, tall = (hd[0][1] - hd[1][1]) / 143; assert.ok(wide > .05 && Math.abs(wide - tall) < .03, `${n}: 머리 크기는 가로세로를 같이 키운다 ${wide} ${tall}`);
    assert.equal(edge[0], 0, n + ': 사진 밖을 읽지 않는다'); assert.ok(edge[1] > .1, n + ': 접히지 않는다 ' + edge[1]); assert.ok(shoulder < 0, n + ': 어깨는 바깥으로 넓어진다'); }
  assert.ok(['lg', 'll', 'hp'].every(k => !r.can['상반신'].includes(k)) && ['wd', 'sw', 'nk'].every(k => r.can['상반신'].includes(k)), '상반신에서 쓸 수 있는 항목 ' + r.can['상반신']); assert.equal(r.can['전신'].length, 12);
  const sum = q => q[0] + q[1] + q[2]; assert.ok(r.dye[0][0] - r.dye[0][1] > 60, '옷 색 ' + r.dye[0]); assert.deepEqual(r.dye[3], r.plain[3]); assert.ok(Math.abs(sum(r.flat[0]) - sum(r.plain[0])) < 30, '옷의 색은 그대로다'); assert.equal(r.gl, 0);
}

async function pc(page) {
  await page.click('#tabs [data-t=person]'); await info(page, '찾지 못했어요'); assert.ok(await page.isDisabled('#p_sm') && await page.isDisabled('#personSets button:text-is("화사하게")'), '사람이 없으면 쓸 수 없다');
  await open(page, draw.toString()); await info(page, '하나를 찾았어요'); assert.ok(await page.isEnabled('#p_dk'));
  await page.click('#personSets button:text-is("프로필 사진")'); assert.equal(await page.inputValue('#p_blN'), '40'); assert.equal(await page.inputValue('#p_teN'), '14'); assert.equal(await page.getAttribute('#personSets button:text-is("프로필 사진")', 'aria-pressed'), 'true');
  await page.click('[data-s=p-tone] .fold'); await page.fill('#p_brN', '35'); await page.press('#p_brN', 'Tab'); await page.click('#undo'); assert.equal(await page.inputValue('#p_brN'), '0', '실행 취소'); await shot(page, '인물-pc');
  // 눈마다 따로, 화장 룩, 바뀐 항목에서 하나만 지우기
  const chips = () => page.$$eval('#personChanged button', l => l.map(b => b.textContent)), n0 = (await chips()).length; await page.click('[data-s=p-shape] .fold'); await page.click('#personEye1'); await page.fill('#p_ezN', '40'); await page.press('#p_ezN', 'Tab'); assert.ok((await chips()).includes('눈 크기(왼쪽) 40'));
  await page.click('#personEye2'); assert.equal(await page.inputValue('#p_ezN'), '0'); await page.click('#personEye0'); await page.fill('#p_ezN', '30'); await page.press('#p_ezN', 'Tab'); assert.ok((await chips()).includes('눈 크기 30')); await page.click('#personChanged button:text-is("눈 크기 30")'); assert.equal((await chips()).length, n0);
  // 룩의 예시는 연 사진의 얼굴로 그린다. 색이 진한 룩은 화장하지 않은 것과 다르다
  const pics = () => page.$$eval('#personLooks canvas', l => l.map(c => { if (c.hidden) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0, n = 0; for (let y = 90; y < 120; y++) for (let x = 56; x < 88; x++) { const i = (y * c.width + x) * 4; if (d[i] - d[i + 1] > 60) { r += d[i]; g += d[i + 1]; n++; } } return n ? Math.round((r - g) / n) : 0; }));
  assert.ok((await pics()).every(p => p === null), '펴기 전에는 그리지 않는다'); await page.click('[data-s=p-makeup] .fold'); await page.waitForFunction(() => [...document.querySelectorAll('#personLooks canvas')].every(c => !c.hidden)); { const p = await pics(), at = await page.$$eval('#personLooks span', l => l.map(e => e.textContent).indexOf('레드 포인트')); assert.ok(p[at] > p[0] + 8, `레드 포인트의 입술이 더 붉다 ${p}`); } await shot(page, '인물-화장 예시');
  await page.click('#personLooks button:has-text("레드 포인트")'); assert.equal(await page.inputValue('#p_mlN'), '80'); assert.equal(await page.inputValue('#p_brN'), '0', '화장은 피부 보정을 바꾸지 않는다'); await page.click('#personSets button:text-is("화사하게")'); assert.equal(await page.inputValue('#p_mlN'), '80', '빠른 설정은 화장을 바꾸지 않는다'); await page.click('#undo');
  await page.click('#personBare'); assert.equal(await page.getAttribute('#personBare', 'aria-pressed'), 'true'); await page.click('#personBare'); await page.click('[data-s=p-makeup] .reset');
  // 머리선: 켜면 점 다섯 개가 나오고, 끌면 저장된다
  await page.click('[data-s=p-hair] .fold'); await page.click('#personLine'); assert.equal(await page.inputValue('#p_hlN'), '80'); assert.equal(await page.locator('#faceLayer .line').count(), 5); const dot = page.locator('#faceLayer [data-h="line:2"] circle').last(), d0 = await dot.boundingBox(); await page.mouse.move(d0.x + 7, d0.y + 7); await page.mouse.down(); await page.mouse.move(d0.x + 7, d0.y - 13, { steps: 3 }); await page.mouse.up(); assert.ok(Math.abs((await dot.boundingBox()).y - d0.y + 20) < 3); assert.ok(await page.isEnabled('#personLineOff')); await shot(page, '인물-머리선'); await page.click('[data-s=p-hair] .reset'); await page.click('#personLine');
  assert.equal((await chips()).length, n0); await shot(page, '인물-화장');
  await page.click('#personFit'); const h = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(), x = h.x + h.width / 2, y = h.y + h.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y + 10, { steps: 4 }); await page.mouse.up();
  const g = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(); assert.ok(Math.abs(g.x - h.x - 40) < 3 && Math.abs(g.y - h.y - 10) < 3, '끈 만큼 옮겨진다'); assert.equal(await page.inputValue('#p_blN'), '40');
  await page.click('#personFitOff'); const o = await page.locator('#faceLayer [data-h="move:0"] circle').last().boundingBox(); assert.ok(Math.abs(o.x - h.x) < 2); assert.ok(await page.isDisabled('#personFitOff')); await page.click('#personFit');
  await page.click('#tabs [data-t=edit]'); await page.click('#resetAll'); await page.click('#tabs [data-t=person]'); assert.equal(await page.inputValue('#p_blN'), '0', '모든 보정 초기화'); await back(page); await page.click('#tabs [data-t=edit]');
}

async function phone(page) {
  await open(page, draw.toString()); await page.waitForFunction(() => document.getElementById('fileName').textContent === '얼굴.png'); await page.tap('#tabs [data-t=person]'); await info(page, '하나를 찾았어요');
  await page.tap('#personSets button:text-is("화사하게")'); assert.equal(await page.inputValue('#p_brN'), '12'); await shot(page, '인물-휴대폰');
  // 손잡이만 움직인다
  if (!await page.isVisible('#p_sm')) await page.tap('[data-s=p-texture] .fold'); await page.locator('#p_sm').scrollIntoViewIfNeeded(); const cdp = await page.context().newCDPSession(page), b = await page.locator('#p_sm').boundingBox(), x = b.x + 10 + (b.width - 20) * .22, y = b.y + b.height / 2, send = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l });
  await send('touchStart', { x, y }); for (let i = 1; i < 7; i++) await send('touchMove', { x: x + i * 12, y }); await send('touchEnd'); assert.ok(+await page.inputValue('#p_smN') > 32, '손가락으로 끌기'); await cdp.detach();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('panel').scrollWidth <= document.getElementById('panel').clientWidth), '옆으로 넘치지 않는다');
  await page.evaluate(() => document.querySelector('#personSets button:last-child').click()); await back(page); await page.tap('#tabs [data-t=edit]');
}
module.exports = { engine, shape, pc, phone, draw, figure };

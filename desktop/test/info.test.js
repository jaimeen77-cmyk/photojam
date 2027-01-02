// 촬영 정보 읽기: EXIF, GPS, 별점, 해상도, 그리고 화면에 보일 글자
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { readInfo, facts, kind } = require('../../web/photo-info.js'), { mapUrl } = require('../../web/map-link.js'), { tiff, jpeg } = require('./exif-make.js'), out = require('../../web/export-info.js');
const read = b => { const l = []; return [readInfo(async (at, n) => { l.push([at, n]); return b.subarray(at, at + n); }, b.length), l]; };
const SHOT = { make: 'SONY', cam: 'ILCE-1M2', turn: 6, day: '2026:12:22 21:40:59', sec: [1, 250], f: [28, 10], iso: 3200, ev: [-7, 10], meter: 5, flash: 9, wb: 1, light: 10, mm: [1000, 10], mm35: 100, lens: 'FE 100mm F2.8 Macro GM OSS', lat: [37, 33, 4.32], lon: [126, 59, 17.52], alt: 243 };

test('JPEG: 촬영 값, 위치, 별점, 방향을 맞춘 해상도', async () => {
  const [m, l] = read(jpeg(SHOT, { w: 8640, h: 5760, stars: 4 })); const r = await m;
  assert.deepEqual(r, { cam: 'ILCE-1M2', day: '2026-12-22 21:40:59', iso: 3200, sec: 1 / 250, f: 2.8, mm: 100, mm35: 100, ev: -0.7, meter: 5, light: 10, flash: 9, wb: 1, lens: SHOT.lens, lat: 37.5512, lon: 126.9882, alt: 243, stars: 4, w: 5760, h: 8640 });
  assert.equal(l.length, 1, '앞부분만 한 번 읽는다');
  assert.deepEqual(Object.fromEntries(facts({ name: 'a.jpeg', size: 9332326 }, r)), { '촬영 날짜': '2026. 12. 22. 오후 9:40:59', 카메라: 'ILCE-1M2', 렌즈: SHOT.lens, 조리개: 'f/2.8', 셔터: '1/250초', ISO: '3200', '초점 거리': '100 mm', '35mm 환산': '100 mm', '노출 보정': '-0.7 EV', 측광: '다분할', '화이트 밸런스': '수동 (흐린 날)', 플래시: '사용함', 용량: '8.9 MB', 해상도: '5760 × 8640', '파일 형식': 'JPG' });
});
test('루믹스: 렌즈 이름은 제조사 칸에서, 35mm 환산이 없으면 두 배로', async () => {
  const [m] = read(jpeg({ make: 'Panasonic', cam: 'DMC-GX85', mm: [25, 1], maker: 'LUMIX G 25/F1.7', flash: 16 }, { w: 40, h: 30 })); const r = await m; assert.equal(r.lens, 'LUMIX G 25/F1.7'); assert.equal(r.mm35, 50); assert.equal(Object.fromEntries(facts({ name: 'P.RW2', size: 1 }, r)).플래시, '사용 안 함');
});
test('남반구와 서반구, 빈 좌표', async () => { let r = await read(jpeg({ lat: [33, 51, 0], lon: [151, 12, 0], south: true, west: true }, { w: 9, h: 9 }))[0]; assert.deepEqual([r.lat, r.lon], [-33.85, -151.2]); r = await read(jpeg({ lat: [0, 0, 0], lon: [0, 0, 0] }, { w: 9, h: 9 }))[0]; assert.equal(r.lat, undefined); });
test('TIFF 모양의 RAW와 뒤쪽에 있는 값', async () => { const b = tiff(SHOT), far = tiff(SHOT, 200000); assert.equal((await read(b)[0]).cam, 'ILCE-1M2'); const [m, l] = read(far); assert.equal((await m).lens, SHOT.lens); assert.ok(l.every(([, n]) => n < 300000)); });
test('잘리거나 엉뚱한 파일은 오류 없이 읽은 데까지만', async () => {
  const b = jpeg(SHOT, { w: 100, h: 50 }); for (let n = 0; n < b.length; n += 7) await read(b.subarray(0, n))[0].catch(e => assert.match(e.message, /range/));
  let seed = 1; for (let i = 0; i < 300; i++) { const c = Buffer.from(b); for (let k = 0; k < 6; k++) { seed = seed * 48271 % 2147483647; c[seed % c.length] = seed >> 8; } await read(c)[0].catch(e => assert.match(e.message, /range/)); }
  assert.deepEqual(await read(Buffer.from('사진이 아닌 글자입니다. 사진이 아닌 글자입니다.'))[0], {});
});
test('PNG 크기와 형식 이름', async () => { const b = Buffer.alloc(60); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(640, 16); b.writeUInt32BE(480, 20); b.write('IDAT', 37); assert.deepEqual(await read(b)[0], { w: 640, h: 480 }); assert.equal(kind('a.b.arw'), 'ARW'); });
test('셔터 속도 표시', () => { for (const [s, t] of [[1 / 8000, '1/8000초'], [1 / 3, '1/3초'], [.4, '0.4초'], [1, '1초'], [2.5, '2.5초'], [30, '30초'], [.8, '0.8초']]) assert.equal(facts({ name: 'a.jpg' }, { sec: s })[4][1], t); });
test('지도 주소에는 숫자만 들어간다', () => { assert.match(mapUrl('kakao', 37.5, 127), /^https:\/\/map\.kakao\.com\/link\/map\/[^,]+,37\.5,127$/); assert.match(mapUrl('google', -1, 2), /query=-1,2$/); for (const a of [['x', 1, 2], ['google', '1&a', 2], ['google', NaN, 2], ['google', 91, 0], ['toString', 1, 2]]) assert.equal(mapUrl(...a), ''); });
// 내보낸 사진에 옮겨 적기
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffc0000b080030004001011100ffda0002ffd9', 'hex');
const moved = async (b, blob = new Blob([JPG], { type: 'image/jpeg' })) => { const m = await out.read(async (at, n) => new Uint8Array(b.subarray(at, at + n)), b.length); return m && Buffer.from(await (await out.put(blob, out.tiff(m, 64, 48))).arrayBuffer()); };
test('촬영 정보를 새 JPEG로 옮긴다: 방향은 바로, 크기는 새 파일의 것', async () => {
  for (const b of [jpeg(SHOT, { w: 8640, h: 5760 }), tiff(SHOT), tiff(SHOT, 200000)]) { const want = await read(b)[0], o = await moved(b), got = await read(o)[0]; assert.deepEqual(got, { ...want, soft: 'Photojam', w: 64, h: 48 }); assert.ok(o.subarray(0, 20).equals(JPG.subarray(0, 20)) && o.subarray(-19).equals(JPG.subarray(20)), '그림은 그대로다'); assert.equal(o.readUInt16LE(o.indexOf(Buffer.from([0x12, 1, 3, 0])) + 8), 1); }
});
test('루믹스의 렌즈 이름도 옮기고 제조사 칸은 옮기지 않는다', async () => { const o = await moved(jpeg({ make: 'Panasonic', cam: 'DMC-GX85', mm: [25, 1], maker: 'LUMIX G 25/F1.7' }, { w: 40, h: 30 })); assert.equal((await read(o)[0]).lens, 'LUMIX G 25/F1.7'); assert.ok(!o.includes('Panasonic\0\0\0')); });
test('바이트 순서가 거꾸로인 파일(니콘, 캐논)도 옮긴다', async () => {
  const b = Buffer.alloc(8 + 2 + 24 + 4 + 8 + 2 + 24 + 4 + 8); b.write('MM\0*', 0, 'latin1'); b.writeUInt32BE(8, 4); const dir = (at, l) => { b.writeUInt16BE(l.length, at); l.forEach(([k, t, n, v, short], i) => { const o = at + 2 + i * 12; b.writeUInt16BE(k, o); b.writeUInt16BE(t, o + 2); b.writeUInt32BE(n, o + 4); short ? b.writeUInt16BE(v, o + 8) : b.writeUInt32BE(v, o + 8); }); };
  dir(8, [[0x110, 2, 6, 38], [0x8769, 4, 1, 46]]); b.write('D2Hs1\0', 38, 'latin1'); dir(46, [[0x829a, 5, 1, 76], [0x8827, 3, 1, 800, true]]); b.writeUInt32BE(1, 76); b.writeUInt32BE(500, 80);
  const m = await read(await moved(b))[0]; assert.deepEqual([m.cam, m.iso, m.sec], ['D2Hs1', 800, 1 / 500]);
});
test('PNG에는 eXIf 칸으로 들어가고, 적힌 것이 없는 사진은 그대로다', async () => {
  const p = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), o = await moved(jpeg(SHOT, { w: 9, h: 9 }), new Blob([p])), at = o.indexOf('eXIf'), n = o.readUInt32BE(at - 4);
  assert.equal((await read(o)[0]).lens, SHOT.lens); assert.equal(o.readUInt32BE(at + 4 + n), require('node:zlib').crc32(o.subarray(at, at + 4 + n))); assert.equal(await moved(p), null);
});
if (process.env.PHOTOJAM_RAWS) test('실제 RAW', async () => { for (const n of fs.readdirSync(process.env.PHOTOJAM_RAWS)) { const [m, l] = read(fs.readFileSync(path.join(process.env.PHOTOJAM_RAWS, n))), r = await m; assert.ok(r.cam && r.lens && r.day && r.iso && r.mm35 && r.w > 1000, n); console.log(n, JSON.stringify(r), l.length); } });

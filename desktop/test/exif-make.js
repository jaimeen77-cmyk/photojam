// 시험용 EXIF가 든 사진을 만든다. s: 촬영 값, gap: 값을 파일 뒤쪽에 두는 거리
function tiff(s, gap = 0) {
  const parts = [], dirs = []; let end = 8; const A = 2, S = 3, L = 4, R = 5, SR = 10;
  const enc = (t, v) => { if (t === A) return Buffer.from(v + '\0', 'latin1'); if (t === 7) return v; const l = [].concat(v), b = Buffer.alloc(l.length * (t === S ? 2 : 4)); l.forEach((x, i) => t === S ? b.writeUInt16LE(x, i * 2) : t === SR ? b.writeInt32LE(x, i * 4) : b.writeUInt32LE(x, i * 4)); return b; };
  const dir = tags => { const l = tags.filter(t => t[2] !== undefined), at = end, b = Buffer.alloc(2 + l.length * 12 + 4); end += b.length; b.writeUInt16LE(l.length, 0); parts.push([at, b]);
    l.forEach(([k, t, v], i) => { const d = enc(t, v), o = 2 + i * 12; b.writeUInt16LE(k, o); b.writeUInt16LE(t, o + 2); b.writeUInt32LE(d.length / ({ 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 10: 8 })[t], o + 4); if (d.length <= 4) d.copy(b, o + 8); else { end += gap; gap = 0; b.writeUInt32LE(end, o + 8); parts.push([end, d]); end += d.length; } }); return at; };
  const deg = v => v && [v[0], 1, v[1], 1, Math.round(v[2] * 100), 100]; let maker;
  if (s.maker) { const name = Buffer.from(s.maker + '\0'), b = Buffer.alloc(12 + 2 + 12 + 4); b.write('Panasonic\0\0\0', 'latin1'); b.writeUInt16LE(1, 12); b.writeUInt16LE(0x51, 14); b.writeUInt16LE(2, 16); b.writeUInt32LE(name.length, 18); parts.push([end, name]); b.writeUInt32LE(end, 22); end += name.length; maker = b; }
  const exif = dir([[0x829a, R, s.sec], [0x829d, R, s.f], [0x8827, S, s.iso], [0x9003, A, s.day], [0x9204, SR, s.ev], [0x9207, S, s.meter], [0x9208, S, s.light], [0x9209, S, s.flash], [0x920a, R, s.mm], [0x927c, 7, maker], [0xa403, S, s.wb], [0xa405, S, s.mm35], [0xa434, A, s.lens]]);
  const gps = s.lat && dir([[1, A, s.south ? 'S' : 'N'], [2, R, deg(s.lat)], [3, A, s.west ? 'W' : 'E'], [4, R, deg(s.lon)], [6, R, s.alt && [s.alt, 1]]]);
  const first = dir([[0x10f, A, s.make], [0x110, A, s.cam], [0x112, S, s.turn], [0x8769, L, exif], [0x8825, L, gps]]);
  const b = Buffer.alloc(end); b.write('II*\0', 0, 'latin1'); b.writeUInt32LE(first, 4); for (const [at, d] of parts) d.copy(b, at); return b;
}
const seg = (k, d) => { const h = Buffer.from([0xff, k, 0, 0]); h.writeUInt16BE(d.length + 2, 2); return Buffer.concat([h, d]); };
// photo를 주면 진짜로 열리는 JPEG에 촬영 값을 넣는다
function jpeg(s, { w, h, stars, photo } = {}) {
  const sof = Buffer.alloc(15); sof[0] = 8; sof.writeUInt16BE(h || 0, 1); sof.writeUInt16BE(w || 0, 3);
  const head = [Buffer.from([0xff, 0xd8]), seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff(s)])), ...(stars ? [seg(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0<x xmp:Rating="${stars}"/>`))] : [])];
  return Buffer.concat([...head, photo ? photo.subarray(2) : Buffer.concat([seg(0xc0, sof), Buffer.from([0xff, 0xda, 0, 2])])]);
}
module.exports = { tiff, jpeg };

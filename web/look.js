// JPEG에 적힌 카메라 이름과, 찍을 때 고른 색 설정(소니 크리에이티브 룩·스타일, 루믹스 포토 스타일)을 읽는다. 카메라 프로필을 JPEG에 쓸 때 필요하다
{
const PANA={1:'Standard',2:'Vivid',3:'Natural',4:'Monochrome',5:'Scenery',6:'Portrait'};
// 소니는 새 기종에서 이름만 줄였다. 앞은 카메라가 적는 이름, 뒤는 프로필 이름의 후보
const NAMES={Standard:['ST','Standard'],Vivid:['VV','Vivid'],Portrait:['PT','Portrait'],Neutral:['NT','Neutral']}, MONO=/^(BW|Mono|Monochrome|Sepia|SE)$/i;
function read(buf){
  const none={camera:'',look:''}, b=new DataView(buf); if(b.byteLength<4||b.getUint16(0)!==0xffd8) return none;
  try{
    for(let at=2;at+4<b.byteLength&&b.getUint8(at)===0xff&&b.getUint8(at+1)!==0xda;at+=2+b.getUint16(at+2)){
      if(b.getUint8(at+1)!==0xe1||b.getUint32(at+4)!==0x45786966) continue; // "Exif"
      const v=new DataView(buf,at+10), le=v.getUint16(0)===0x4949, dir=o=>{ const t={}; for(let i=0,n=v.getUint16(o,le);i<n;i++){ const e=o+2+i*12; t[v.getUint16(e,le)]={n:v.getUint32(e+4,le),at:e+8}; } return t; };
      const ptr=x=>v.getUint32(x.at,le), str=x=>{ if(!x) return ''; const o=x.n>4?ptr(x):x.at; let s=''; for(let i=0;i<x.n;i++){ const c=v.getUint8(o+i); if(!c) break; s+=String.fromCharCode(c); } return s.trim(); };
      const a=dir(v.getUint32(4,le)), make=str(a[0x10f]), model=str(a[0x110]), out={camera:model.toLowerCase().startsWith(make.toLowerCase())?model:(make+' '+model).trim(),look:''};
      try{ const m=ptr(dir(ptr(a[0x8769]))[0x927c]); if(/^sony/i.test(make)) out.look=str(dir(m+(v.getUint32(m)===0x534f4e59?12:0))[0xb020]); else if(/^panasonic/i.test(make)){ const s=dir(m+12)[0x89]; out.look=s&&PANA[v.getUint16(s.at,le)]||''; } }catch{} // 제조사가 따로 적은 칸은 없거나 잘렸을 수 있다
      return out; }
  }catch{} return none;
}
self.PhotoLook={read,
  // 찍을 때의 색과 같은 프로필을 찾는다. sure: 카메라가 적은 설정과 맞는지. 흑백은 색이 남아 있지 않아 표준으로 본다
  from(list,look){ const at=ks=>ks.map(k=>PhotoProfile.find(list,'Camera '+k)).find(Boolean), mono=MONO.test(look), hit=look&&!mono&&at(NAMES[look]||[look]); return {p:hit||at(NAMES.Standard)||null,sure:!!hit,mono}; },
};
}

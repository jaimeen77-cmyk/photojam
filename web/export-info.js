// 내보낸 사진의 촬영 정보. 원본에 적힌 값(EXIF, GPS)을 모아 새 JPEG나 PNG에 적는다. 원본 파일은 바꾸지 않는다
//   const m=await PhotojamExportInfo.read(get,파일 크기); b=await PhotojamExportInfo.put(b,PhotojamExportInfo.tiff(m,폭,높이))
//   화면 없이도 쓸 수 있다 (desktop/test/info.test.js)
(root=>{
const readInfo=typeof module==='object'&&module.exports?require('./photo-info.js').readInfo:root.PhotojamInfo.read;
// 새 파일에 맞지 않게 되는 값: 제조사 칸(자리를 옮기면 깨진다), 색 공간, 크기, 압축, 초점 자리, 센서 해상도와 배열
const GONE=[0x927c,0x9101,0x9102,0x9214,0xa001,0xa002,0xa003,0xa005,0xa20e,0xa20f,0xa210,0xa214,0xa302];
// 옮길 값: 카메라 칸은 정한 것만(RAW에는 현상에 쓰는 값이 섞여 있다), 촬영 값 칸은 GONE만 빼고, 위치 칸은 모두
const KEEP=[t=>[0x10e,0x10f,0x110,0x132,0x13b,0x8298,0x9c9b,0x9c9c,0x9c9d,0x9c9e,0x9c9f].includes(t), t=>(t>=0x829a&&t<=0x8835||t>=0x9000&&t<=0x92ff||t>=0xa000&&t<=0xa4ff)&&!GONE.includes(t), t=>t<=0x1f];
const MOST=4096, UNIT={3:2,8:2,4:4,9:4,11:4,5:4,10:4,12:8}, SIZE={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8}; // UNIT: 바이트 순서를 바꿀 때 묶이는 크기
const u16=n=>new Uint8Array([n,n>>8]), u32=n=>new Uint8Array([n,n>>8,n>>16,n>>>24]), chars=s=>Uint8Array.from(s,c=>c.charCodeAt(0));

// 원본의 값을 [카메라, 촬영 값, 위치]의 Map(번호 → {type,b})으로 모은다. 적힌 것이 없으면 null
async function read(get,size){
  const got=[new Map(),new Map(),new Map()];
  const m=await readInfo(get,size,async(k,x,tags)=>{ for(const [t,{type}] of tags) if(KEEP[k](t)&&SIZE[type]){ let b=await x.raw(tags,t,MOST); if(!b) continue; b=b.slice(); const u=UNIT[type]; if(!x.le&&u) for(let i=0;i<b.length;i+=u) b.subarray(i,i+u).reverse(); got[k].set(t,{type,b}); } });
  if(!got.some(g=>g.size)) return null;
  // 제조사 칸에만 있던 렌즈 이름과 감도는 누구나 읽는 자리에 적는다
  const [,ex]=got; if(m.lens&&/^[ -~]+$/.test(m.lens)) ex.set(0xa434,{type:2,b:chars(m.lens+'\0')}); if(m.iso&&!ex.has(0x8827)) ex.set(0x8827,{type:3,b:u16(Math.min(65535,m.iso))});
  return got;
}
// 새 파일의 폭과 높이를 넣어 EXIF 자료로 만든다. 그림은 이미 바로 세워져 있어 방향은 늘 1이다. 만든 프로그램에는 포토잼을 적어, 사진 고르기가 원본과 구별한다
function tiff(got,w,h,most=MOST){
  const [cam,ex,gps]=got.map(g=>new Map([...g].filter(([,e])=>e.b.length<=most)));
  cam.set(0x112,{type:3,b:u16(1)}); cam.set(0x131,{type:2,b:chars('Photojam\0')}); if(!ex.has(0x9000)) ex.set(0x9000,{type:7,b:chars('0232')}); ex.set(0x9101,{type:7,b:new Uint8Array([1,2,3,0])}); ex.set(0xa001,{type:3,b:u16(1)}); ex.set(0xa002,{type:4,b:u32(w)}); ex.set(0xa003,{type:4,b:u32(h)});
  cam.set(0x8769,{type:4,b:u32(0)}); if(gps.size) cam.set(0x8825,{type:4,b:u32(0)});
  const even=n=>n+(n&1), room=d=>6+d.size*12+[...d.values()].reduce((n,e)=>n+(e.b.length>4?even(e.b.length):0),0), at1=8+room(cam), at2=at1+room(ex), all=at2+(gps.size?room(gps):0);
  if(all>65000) return tiff(got,w,h,256); // JPEG의 한 칸(64KB)에 들어가야 한다
  cam.get(0x8769).b=u32(at1); if(gps.size) cam.get(0x8825).b=u32(at2);
  const out=new Uint8Array(all), v=new DataView(out.buffer); out.set([0x49,0x49,42,0,8]);
  const put=(d,at)=>{ v.setUint16(at,d.size,true); let o=at+2, far=at+6+d.size*12; for(const [t,{type,b}] of [...d].sort((a,b)=>a[0]-b[0])){ v.setUint16(o,t,true); v.setUint16(o+2,type,true); v.setUint32(o+4,b.length/SIZE[type],true); if(b.length<=4) out.set(b,o+8); else { v.setUint32(o+8,far,true); out.set(b,far); far+=even(b.length); } o+=12; } };
  put(cam,8); put(ex,at1); if(gps.size) put(gps,at2); return out;
}
const crc=b=>{ let c=-1; for(const x of b){ c^=x; for(let k=0;k<8;k++) c=c&1?c>>>1^0xedb88320:c>>>1; } return ~c>>>0; }, big=n=>u32(n).reverse();
// 브라우저가 만든 JPEG나 PNG에 넣는다. 그림은 다시 압축하지 않는다
async function put(blob,exif){
  const h=new Uint8Array(await blob.slice(0,64).arrayBuffer()); let at, part;
  if(h[0]===0xff&&h[1]===0xd8){ at=h[2]===0xff&&h[3]===0xe0?4+(h[4]<<8|h[5]):2; const n=exif.length+8; part=[new Uint8Array([0xff,0xe1,n>>8,n]),chars('Exif\0\0'),exif]; }
  else if(h[0]===0x89&&h[1]===0x50){ at=33; const d=new Uint8Array([...chars('eXIf'),...exif]); part=[big(exif.length),d,big(crc(d))]; } // 맨 앞의 IHDR 바로 뒤
  else throw new Error('format');
  return new Blob([blob.slice(0,at),...part,blob.slice(at)],{type:blob.type});
}
const api={read,tiff,put}; if(typeof module==='object'&&module.exports) module.exports=api; else root.PhotojamExportInfo=api;
})(globalThis);

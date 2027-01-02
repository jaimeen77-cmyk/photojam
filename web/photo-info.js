// 촬영 정보와 별점. 사진 파일의 앞부분만 읽어 카메라가 적어 둔 값(EXIF)을 꺼내고, 사진 경로별로 이 기기에 기억한다.
// 원본 파일은 바꾸지 않는다. 읽는 규칙(readInfo)은 화면 없이도 쓸 수 있다 (desktop/test/info.test.js)
(root=>{
const BLOCK=65536, MOST=3<<20; // 한 번에 읽는 양, 한 사진에서 읽는 가장 먼 자리

/* get(at, n): 파일의 at부터 n바이트. 파일이 짧으면 있는 만큼만 준다 */
function source(get,size){
  const have=[]; // {at, b}
  return async(at,n)=>{ if(at<0||n<0||size&&at+n>size) throw new Error('range');
    for(const h of have) if(at>=h.at&&at+n<=h.at+h.b.length) return h.b.subarray(at-h.at,at-h.at+n);
    if(at+n>MOST) throw new Error('range');
    const from=have.length?at:0, b=await get(from,Math.max(BLOCK,at+n-from)); have.push({at:from,b}); if(at+n>from+b.length) throw new Error('range'); return b.subarray(at-from,at-from+n); };
}
const text=b=>{ let s=''; for(const c of b){ if(!c) break; s+=String.fromCharCode(c); } return s.trim(); };
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength), SIZE=[0,1,1,2,4,8,1,1,2,4,8,4,8];
const at4=(b,o)=>String.fromCharCode(...b.subarray(o,o+4));

// TIFF 모양의 자료. base는 그 안의 자리를 세는 기준이다
async function tiff(read,base){
  const h=await read(base,8), le=h[0]===0x49, v0=view(h); if(h[0]!==h[1]||!le&&h[0]!==0x4d) throw new Error('tiff');
  const dir=async at=>{ const n=view(await read(base+at,2)).getUint16(0,le); if(n>1000) throw new Error('tiff'); const b=(await read(base+at+2,n*12)).slice(), v=view(b), tags=new Map();
    for(let o=0;o<n*12;o+=12) tags.set(v.getUint16(o,le),{type:v.getUint16(o+2,le),n:v.getUint32(o+4,le),here:b.subarray(o+8,o+12),at:v.getUint32(o+8,le)});
    return tags; };
  // 값 하나의 바이트. most보다 길거나 읽을 수 없는 자리에 있으면 주지 않는다
  const raw=async(tags,t,most)=>{ const e=tags.get(t), s=e&&SIZE[e.type]; if(!s||!e.n||e.n*s>most) return; try{ return e.n*s<=4?e.here.subarray(0,e.n*s):await read(base+e.at,e.n*s); }catch(x){ if(x.message!=='range') throw x; } };
  // 값 하나를 읽는다. 글자는 문자열로, 나머지는 숫자 배열로
  const val=async(tags,t)=>{ const b=await raw(tags,t,BLOCK), e=tags.get(t), s=e&&SIZE[e.type]; if(!b) return;
    if(e.type===2) return text(b); const v=view(b), out=[];
    for(let i=0;i<e.n;i++){ const o=i*s; out.push([,v=>v.getUint8(o),,v=>v.getUint16(o,le),v=>v.getUint32(o,le),v=>v.getUint32(o,le)/v.getUint32(o+4,le),v=>v.getInt8(o),v=>v.getUint8(o),v=>v.getInt16(o,le),v=>v.getInt32(o,le),v=>v.getInt32(o,le)/v.getInt32(o+4,le),v=>v.getFloat32(o,le),v=>v.getFloat64(o,le)][e.type](v)); }
    return out; };
  return {dir,val,raw,le,first:v0.getUint32(4,le)};
}
const fine=n=>Number.isFinite(n)?n:undefined, good=n=>n>0&&Number.isFinite(n)?n:undefined, first=v=>Array.isArray(v)?v[0]:undefined;
const put=(m,k,v)=>{ if(v!==undefined&&v!=='') m[k]??=v; }, skip=e=>{ if(!/range|tiff/.test(e.message)) throw e; }; // skip: 잘렸거나 모르는 모양이면 읽은 데까지만 쓴다
// 촬영 값이 든 칸(EXIF IFD)
async function shot(t,x,read,base,m){ const {dir,val}=t; await read.take?.(1,t,x);
  const num=async k=>first(await val(x,k)), day=/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d(:\d\d)?)/.exec(await val(x,0x9003)||await val(x,0x9004)||''); if(day&&+day[1]) put(m,'day',`${day[1]}-${day[2]}-${day[3]} ${day[4]}`);
  let iso=await num(0x8827); if(iso===65535) iso=await num(0x8832)||await num(0x8831)||iso; put(m,'iso',good(iso));
  put(m,'sec',good(await num(0x829a))); put(m,'f',good(await num(0x829d))); put(m,'mm',good(await num(0x920a))); put(m,'mm35',good(await num(0xa405))); put(m,'ev',fine(await num(0x9204)));
  for(const [k,t] of [['meter',0x9207],['light',0x9208],['flash',0x9209],['wb',0xa403],['ew',0xa002],['eh',0xa003]]) put(m,k,await num(t));
  const lens=await val(x,0xa434); if(typeof lens==='string'&&!/^-*$/.test(lens)) put(m,'lens',lens);
  // 루믹스는 렌즈 이름을 제조사 칸에 적는다
  const mk=x.get(0x927c); if(!m.lens&&mk&&/^Panasonic/i.test(m.make||'')) try{ if(text(await read(base+mk.at,10))==='Panasonic'){ const l=await val(await dir(mk.at+12),0x51); if(typeof l==='string'&&!/^-*$|^no lens/i.test(l)) put(m,'lens',l); } }catch(e){ skip(e); }
}
async function place(t,g,read,m){ const {val}=t; await read.take?.(2,t,g);
  const deg=async(k,r,neg)=>{ const v=await val(g,k); if(!Array.isArray(v)||v.length<3||!v.every(Number.isFinite)) return; const d=v[0]+v[1]/60+v[2]/3600; return (await val(g,r))===neg?-d:d; }, la=await deg(2,1,'S'), lo=await deg(4,3,'W');
  if(la===undefined||lo===undefined||!la&&!lo||Math.abs(la)>90||Math.abs(lo)>180) return;
  m.lat=+la.toFixed(6); m.lon=+lo.toFixed(6); const h=fine(first(await val(g,6))); if(h!==undefined) m.alt=Math.round(first(await val(g,5))===1?-h:h);
}
// 카메라 이름부터 촬영 값, 위치까지 m에 채운다
async function exif(read,base,m){
  const x=await tiff(read,base), t=await x.dir(x.first), num=async k=>first(await x.val(t,k)), sub=async(k,fn)=>{ const at=await num(k); if(at) try{ await fn(x,await x.dir(at)); }catch(e){ skip(e); } };
  await read.take?.(0,x,t); put(m,'make',await x.val(t,0x10f)); put(m,'cam',await x.val(t,0x110)); put(m,'turn',await num(0x112)); put(m,'soft',await x.val(t,0x131)); put(m,'stars',await num(0x4746));
  const xmp=t.get(0x2bc); if(xmp&&xmp.n<BLOCK) try{ stars(await read(base+xmp.at,xmp.n),m); }catch(e){ skip(e); }
  await sub(0x8769,(x,d)=>shot(x,d,read,base,m)); await sub(0x8825,(x,d)=>place(x,d,read,m));
  return {t,num};
}
// 카메라나 다른 프로그램이 파일에 적어 둔 별점
function stars(b,m){ const s=/xmp:Rating(?:="|>)(\d)/.exec(new TextDecoder('latin1').decode(b)); if(s) m.stars??=+s[1]; }

async function jpeg(read,base,m){
  for(let at=base+2,i=0;i<60;i++){ const h=await read(at,4), k=h[1], n=h[2]<<8|h[3]; if(h[0]!==0xff) return; if(k===0xff){ at++; continue; }
    if(k===0xda) return;
    if(k>=0xc0&&k<=0xcf&&k!==0xc4&&k!==0xc8&&k!==0xcc){ const s=await read(at+4,5); m.h=s[1]<<8|s[2]; m.w=s[3]<<8|s[4]; return; }
    if(k===0xe1){ const s=text(await read(at+4,Math.min(28,n-2))); if(s==='Exif') await exif(read,at+10,m).catch(skip); else if(s==='http://ns.adobe.com/xap/1.0/'&&n<BLOCK) stars(await read(at+4,n-2),m); }
    at+=2+n; }
}
// 사진 한 장의 촬영 정보. 알 수 없는 값은 넣지 않는다. 사진이 아니면 빈 값을 준다. take(칸, tiff, 값들): 파일에 적힌 그대로가 필요할 때(export-info.js). 칸은 0 카메라, 1 촬영 값, 2 위치
async function readInfo(get,size,take){
  const read=source(get,size), m={}; read.take=take; const h=(await read(0,Math.min(32,size||32))).slice(), v=view(h), id=at4(h,0);
  try{
    if(h[0]===0xff&&h[1]===0xd8) await jpeg(read,0,m);
    else if(id==='IIU\0'){ // 루믹스 RW2: 안에 든 JPEG에 자세한 값이 있다
      const own={}, {t,num}=await exif(read,0,own), j=t.get(0x2e); if(j) await jpeg(read,j.at,m).catch(skip); delete m.w; delete m.h; delete m.ew;
      const e=await Promise.all([4,5,6,7].map(k=>num(k))); if(e[3]>e[1]&&e[2]>e[0]){ m.w=e[3]-e[1]; m.h=e[2]-e[0]; } own.iso??=await num(0x17); delete own.ew; for(const k in own) m[k]??=own[k]; }
    else if(id==='II*\0'||id==='MM\0*'||id==='IIRO'||id==='IIRS'||id==='MMOR'){ const {num}=await exif(read,0,m); if(!m.ew){ const w=await num(0x100), k=await num(0x101); if(w>1000){ m.w=w; m.h=k; } } }
    else if(id==='FUJI'){ const j=view(await read(84,4)).getUint32(0); await jpeg(read,j,m); delete m.w; delete m.h; }
    else if(id==='\x89PNG'){ m.w=v.getUint32(16); m.h=v.getUint32(20); for(let at=8,i=0;i<20;i++){ const c=(await read(at,8)).slice(), n=view(c).getUint32(0), k=at4(c,4); if(k==='IDAT') break; if(k==='eXIf'){ await exif(read,at+8,m); break; } at+=12+n; } delete m.turn; }
    else if(id==='GIF8'){ m.w=v.getUint16(6,true); m.h=v.getUint16(8,true); }
    else if(id.startsWith('BM')){ m.w=v.getInt32(18,true); m.h=Math.abs(v.getInt32(22,true)); }
    else if(id==='RIFF'&&at4(h,8)==='WEBP'){ const k=at4(h,12); if(k==='VP8X'){ m.w=1+(h[24]|h[25]<<8|h[26]<<16); m.h=1+(h[27]|h[28]<<8|h[29]<<16); } else if(k==='VP8 '){ m.w=v.getUint16(26,true)&0x3fff; m.h=v.getUint16(28,true)&0x3fff; } else if(k==='VP8L'){ const n=v.getUint32(21,true); m.w=1+(n&0x3fff); m.h=1+(n>>>14&0x3fff); } }
    else if(at4(h,4)==='ftyp'){ // 캐논 CR3와 AVIF. 필요한 칸의 이름을 앞부분에서 찾는다
      const b=(await read(0,Math.min(BLOCK,size||BLOCK))).slice(), find=(s,from=0)=>{ for(let i=from;i<b.length-24;i++) if(b[i]===s.charCodeAt(0)&&at4(b,i)===s) return i; return -1; };
      let i=find('CMT1'); if(i>0){ await exif(read,i+4,m); for(const [k,fn] of [['CMT2',(x,d,at)=>shot(x,d,read,at,m)],['CMT4',(x,d)=>place(x,d,read,m)]]) if((i=find(k))>0) try{ const x=await tiff(read,i+4); await fn(x,await x.dir(x.first),i+4); }catch(e){ skip(e); } }
      else for(i=find('ispe');i>0;i=find('ispe',i+4)){ const w=view(b).getUint32(i+8), k=view(b).getUint32(i+12); if(w>(m.w||0)){ m.w=w; m.h=k; } } }
  }catch(e){ skip(e); }
  if(!m.w&&m.ew){ m.w=m.ew; m.h=m.eh; } if(m.turn>4&&m.w) [m.w,m.h]=[m.h,m.w];
  if(!m.mm35&&m.mm&&/^DMC-|^DC-G/.test(m.cam||'')&&/^Panasonic/i.test(m.make||'')) m.mm35=Math.round(m.mm*2); // 루믹스 마이크로 포서드
  for(const k of ['ew','eh','turn','make']) delete m[k]; if(!(m.stars>=1&&m.stars<=5)) delete m.stars; return m;
}
/* 화면에 보일 글자 */
const RAW=/\.(dng|cr2|cr3|crw|nef|nrw|arw|sr2|srf|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i, METER={1:'평균',2:'중앙부 중점',3:'스팟',4:'다중 스팟',5:'다분할',6:'부분'}, LIGHT={1:'태양광',2:'형광등',3:'백열등',4:'플래시',9:'맑은 날',10:'흐린 날',11:'그늘',12:'형광등',13:'형광등',14:'형광등',15:'형광등',17:'백열등',18:'백열등',19:'백열등',24:'백열등'};
const kind=name=>{ const e=name.slice(name.lastIndexOf('.')+1).toUpperCase(); return e==='JPEG'?'JPG':e; }, n1=v=>String(+v.toFixed(1));
const shutter=s=>{ const r=1/s; return s<1&&Math.abs(r-Math.round(r))<.06*r&&r>=1.5?'1/'+Math.round(r)+'초':n1(s)+'초'; };
const size=n=>n>=1073741824?(n/1073741824).toFixed(1)+' GB':n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024)).toLocaleString()+' KB';
const local=t=>{ const d=new Date(t*1000), two=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const daytime=s=>{ const [d,t]=s.split(' '), [y,m,a]=d.split('-'), h=+t.slice(0,2); return `${y}. ${+m}. ${+a}. ${h<12?'오전':'오후'} ${h%12||12}${t.slice(2)}`; };
const fired=m=>m.flash===undefined?undefined:!!(m.flash&1);
// [이름, 값]. 값이 없으면 사진에 적혀 있지 않은 것이다
function facts(p,m={}){ return [['촬영 날짜',m.day&&daytime(m.day)],['카메라',m.cam],['렌즈',m.lens],['조리개',m.f&&'f/'+n1(m.f)],['셔터',m.sec&&shutter(m.sec)],['ISO',m.iso&&String(m.iso)],['초점 거리',m.mm&&n1(m.mm)+' mm'],['35mm 환산',m.mm35&&n1(m.mm35)+' mm'],
  ['노출 보정',m.ev===undefined?'':(m.ev>.04?'+':'')+n1(m.ev).replace(/^-0$/,'0')+' EV'],['측광',m.meter===undefined?'':METER[m.meter]],['화이트 밸런스',m.wb===undefined?'':m.wb?'수동'+(LIGHT[m.light]?' ('+LIGHT[m.light]+')':''):'자동'],['플래시',m.flash===undefined?'':fired(m)?'사용함':'사용 안 함'],
  ['용량',p.size>=0?size(p.size):''],['해상도',m.w&&`${m.w} × ${m.h}`],['파일 형식',kind(p.name)+(RAW.test(p.name)?' (RAW)':'')]]; }

if(typeof module==='object'&&module.exports){ module.exports={readInfo,facts,kind,local}; return; }

/* 읽어 둔 정보와 별점. read(사진, 자리, 양): 파일의 일부, rated(사진, 별): 별점을 매겼을 때, hold(): 참이면 잠시 쉰다, step(남은 수): 읽는 동안 가끔, done(): 다 읽었을 때 */
root.PhotojamInfo=({read,hold,step,done,rated=()=>{}})=>{
const VERSION=1, LOST=['auth','signed-out','cert','network','timeout'], info=new Map(), stars=new Map(), bad=new Set(), doing=new Map();
const db=new Promise(ok=>{ try{ const q=indexedDB.open('photojam-info'+(self.photojamNS||''),1); q.onupgradeneeded=()=>{ q.result.createObjectStore('info'); q.result.createObjectStore('stars'); }; q.onsuccess=()=>ok(q.result); q.onerror=()=>ok(null); }catch{ ok(null); } });
const ready=db.then(d=>d&&new Promise(ok=>{ const t=d.transaction(['info','stars']), load=(s,m)=>{ const o=t.objectStore(s), k=o.getAllKeys(), v=o.getAll(); v.onsuccess=()=>k.result.forEach((x,i)=>{ if(!m.has(x)) m.set(x,v.result[i]); }); }; load('info',info); load('stars',stars); t.oncomplete=()=>ok(); t.onabort=t.onerror=()=>ok(); }));
let fresh=[], saveT=0; const save=()=>{ saveT=0; const l=fresh; fresh=[]; db.then(d=>{ if(!d) return; const o=d.transaction('info','readwrite').objectStore('info'); for(const k of l) if(info.has(k)) o.put(info.get(k),k); }).catch(console.error); };
const rec=p=>{ const r=info.get(p.key); return r&&r.v===VERSION&&r.s===p.size&&r.t===p.time?r:null; }; // 파일이 바뀌었으면 다시 읽는다
function load(p){
  const r=rec(p); if(r) return Promise.resolve(r.m); const old=doing.get(p.key); if(old) return old;
  const job=(async()=>{ await ready; const r=rec(p); if(r) return r.m; const m=await readInfo((at,n)=>read(p,at,n),p.size); info.set(p.key,{v:VERSION,s:p.size,t:p.time,m}); fresh.push(p.key); saveT||=setTimeout(save,1000); return m; })().finally(()=>doing.delete(p.key));
  doing.set(p.key,job); return job; }
const lanes={pc:{max:6,busy:0,q:[]},nas:{max:3,busy:0,q:[]}}; let said=0;
const left=()=>Object.values(lanes).reduce((n,l)=>n+l.q.length+l.busy,0);
function tell(){ const n=left(); if(!n) return done(); if(Date.now()-said>400){ said=Date.now(); step(n); } }
function pump(l){ if(l.q.length&&hold()){ clearTimeout(l.t); l.t=setTimeout(pump,500,l); return; }
  while(l.busy<l.max&&l.q.length){ const p=l.q.pop(); l.busy++; load(p).catch(e=>{ if(LOST.includes(e.nas?.code)) l.q=[]; else { bad.add(p.key); if(!e.nas) console.warn('촬영 정보를 읽지 못함',p.name,e.message); } }).finally(()=>{ l.busy--; tell(); pump(l); }); } }
return { ready, load, left,
  // undefined: 아직 모름, null: 읽지 못함
  get:p=>rec(p)?.m??(bad.has(p.key)?null:undefined),
  // 찍은 날짜와 시각. 사진에 없으면 파일의 날짜를 쓴다
  day(p){ const r=rec(p); if(r?.m.day) return r.m.day; return p.day??=local(p.time||0); },
  stars:p=>stars.get(p.key)??rec(p)?.m.stars??0,
  rate(p,n){ this.star(p.key,n); rated(p,n); },
  // 이 기기에서 매긴 별점들. 다른 기기에서 온 별점은 star로 넣고, rated로 다시 알리지 않는다
  given:stars, star(k,n){ stars.set(k,n); db.then(d=>d?.transaction('stars','readwrite').objectStore('stars').put(n,k)).catch(console.error); },
  // 사진을 옮기면 별점과 읽어 둔 정보가 따라간다. 새 자리에 남아 있던 옛 값은 지운다
  // left: 원본도 그대로 있으면 양쪽에 둔다
  move(a,b,left){ const had=[[stars,'stars'],[info,'info']].map(([m,s])=>{ const v=m.get(a); if(!left) m.delete(a); v===undefined?m.delete(b):m.set(b,v); return [s,v]; });
    db.then(d=>{ if(!d) return; const t=d.transaction(['info','stars'],'readwrite'); for(const [s,v] of had){ const o=t.objectStore(s); if(!left) o.delete(a); v===undefined?o.delete(b):o.put(v,b); } }).catch(console.error); },
  // 이 사진들 가운데 아직 모르는 것을 뒤에서 읽는다. 앞에 있는 사진부터
  feed(photos){ ready.then(()=>{ const q={pc:[],nas:[]}; for(const p of photos) if(!rec(p)&&!bad.has(p.key)&&!doing.has(p.key)) q[p.ref.pc?'pc':'nas'].push(p); for(const k in lanes){ lanes[k].q=q[k].reverse(); pump(lanes[k]); } tell(); }); },
  forget:()=>bad.clear() };
};
Object.assign(root.PhotojamInfo,{read:readInfo,facts,kind,fired,local,raw:n=>RAW.test(n)});
})(globalThis);

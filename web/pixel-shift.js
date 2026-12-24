// 픽셀시프트 합치기의 계산: 센서를 한 칸(4장)이나 반 칸(16장)씩 움직여 찍은 RAW를 색을 채우지 않고(디모자이크 없이) 한 장으로 짜 맞추고, 보정할 수 있는 RAW(DNG)로 적고 읽는다.
// 화면 요소를 쓰지 않아서 작업자(shift-worker.js, raw-worker.js)와 시험(desktop/test/shift.test.js)에서 함께 쓴다
//   tag(파일의 앞부분): 소니가 적어 둔 묶음 번호와 몇 번째 장인지, meta(파일): DNG에 옮겨 적을 촬영 정보
//   new Merge({total,w,h,...}): frame()으로 네 장씩 넣고 group()으로 짜 맞춘다
//   dng(결과): 압축한 DNG 조각들, readDng(파일): 그 DNG를 바로 편다
{
/* TIFF 읽기 */
const SIZE={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8,13:4};
function ifd(v,o){ const m=new Map(); if(!(o>0&&o+2<=v.byteLength)) return m; const n=v.getUint16(o,true); if(n>500) return m;
  for(let i=0;i<n;i++){ const e=o+2+i*12; if(e+12>v.byteLength) break; const type=v.getUint16(e+2,true), count=v.getUint32(e+4,true), len=(SIZE[type]||1)*count, num=v.getUint32(e+8,true); m.set(v.getUint16(e,true),{type,count,len,num,at:len<=4?e+8:num}); } return m; }
const view=b=>b instanceof ArrayBuffer?new DataView(b):new DataView(b.buffer,b.byteOffset,b.byteLength);
const bytes=(v,t)=>t&&t.at+t.len<=v.byteLength?new Uint8Array(v.buffer,v.byteOffset+t.at,t.len).slice():null;
const list=(v,t)=>{ if(!t||t.at+t.len>v.byteLength) return []; const s=SIZE[t.type]; return Array.from({length:t.count},(_,i)=>s===2?v.getUint16(t.at+i*2,true):s===4?v.getUint32(t.at+i*4,true):v.getUint8(t.at+i)); };
const str=(v,t)=>{ let s=''; for(const c of bytes(v,t)||[]){ if(!c) break; s+=String.fromCharCode(c); } return s.trim(); };
const little=v=>v.byteLength>16&&v.getUint32(0,true)===0x2a4949;
// 소니의 제조사 기록 0x202f: 묶음 번호 4바이트, 몇 번째 장, 모두 몇 장. 픽셀시프트가 아니면 모두 0이다. 카메라가 만든 사진이 아니거나 읽을 수 없으면 null
function tag(buf){ const v=view(buf); if(!little(v)) return null; const top=ifd(v,v.getUint32(4,true)), ex=ifd(v,top.get(0x8769)?.num), mk=ex.get(0x927c); if(!mk||!/^sony/i.test(str(v,top.get(0x10f)))) return null;
  const sony=[0,12].map(k=>ifd(v,mk.num+k)).find(m=>m.has(0x202f)), b=bytes(v,sony?.get(0x202f)); if(!b||b.length<6||!b[4]||!b[5]) return null; // b[4]가 0이면 이미 합친 사진이다
  return {id:b.slice(0,4).join('.')+'/'+b[5],shot:b[4],total:b[5],model:str(v,top.get(0x110))}; }
// DNG로 옮길 것들. 촬영 정보(EXIF, GPS)는 그대로, 제조사 기록은 뺀다. lens: 소니의 렌즈 교정 값(src/lens.js가 읽는다), jpeg: 카메라가 만든 작은 그림
function meta(buf){ const v=view(buf), top=ifd(v,v.getUint32(4,true)), copy=(m,no)=>[...m].filter(([k,t])=>SIZE[t.type]&&!no.includes(k)).map(([k,t])=>[k,t.type,t.count,bytes(v,t)]).filter(e=>e[3]);
  const ex=ifd(v,top.get(0x8769)?.num), gps=ifd(v,top.get(0x8825)?.num), sub=ifd(v,(list(v,top.get(0x14a))||[])[0]), a=top.get(0x201)?.num, n=top.get(0x202)?.num;
  return {make:str(v,top.get(0x10f)),model:str(v,top.get(0x110)),day:str(v,top.get(0x132)),turn:list(v,top.get(0x112))[0]||1,exif:copy(ex,[0x927c,0xa005,0xa002,0xa003]),gps:copy(gps,[]),lens:copy(new Map([0x7032,0x7035,0x7037].flatMap(k=>sub.has(k)?[[k,sub.get(k)]]:[])),[]),
    jpeg:a&&n&&a+n<=v.byteLength?new Uint8Array(v.buffer,v.byteOffset+a,n).slice():null}; }

/* 자리. 단위는 4장이면 한 칸, 16장이면 반 칸. 장면의 (y,x)는 그 장의 (y,x)-자리에 찍힌다.
   4장의 순서는 실제 a7R III 사진과 소니 프로그램이 합친 파일을 견주어 확인했다. 16장은 네 장마다 반 칸씩 더 움직이고, 그 순서는 공개된 자료를 따르되 찍힌 사진으로 다시 확인한다(place) */
const FOUR=[[0,1],[1,1],[1,0],[0,0]], HALF=[[0,1],[0,0],[1,1],[1,0]];
const nominal=(shot,total)=>{ const [y,x]=FOUR[(shot-1)%4]; if(total===4) return [y,x]; const [a,b]=HALF[(shot-1)>>2]; return [y*2+a,x*2+b]; };
const mod=(a,n)=>((a%n)+n)%n;
// 네 장이 같은 반 칸 자리에 있고, 네 자리의 색을 빠짐없이 채우는지
const whole=(l,s)=>new Set(l.map(([y,x])=>mod(y,s)+','+mod(x,s))).size===1&&new Set(l.map(([y,x])=>mod(Math.floor(y/s),2)*2+mod(Math.floor(x/s),2))).size===4;

/* 두 장의 어긋남 재기. 2×2칸을 더한 밝기에서 질감이 있는 조각들을 골라 이동만 맞춘다 */
const P=192;
function patch(f,py,px){ const {d,W}=f, a=new Float32Array(P*P); for(let y=0,i=0;y<P;y++) for(let x=0,o=(py+y*2)*W+px;x<P;x++,i++,o+=2) a[i]=d[o]+d[o+1]+d[o+W]+d[o+W+1];
  const t=new Float32Array(P*P), o=new Float32Array(P*P); for(let y=0;y<P;y++) for(let x=2;x<P-2;x++){ const i=y*P+x; t[i]=(a[i-2]+a[i+2]+4*(a[i-1]+a[i+1])+6*a[i])/16; } for(let y=2;y<P-2;y++) for(let x=0;x<P;x++){ const i=y*P+x; o[i]=(t[i-2*P]+t[i+2*P]+4*(t[i-P]+t[i+P])+6*t[i])/16; } return o; }
function patches(f){ const all=[], N=5; for(let j=0;j<N;j++) for(let i=0;i<N;i++){ const y=2*Math.round((f.H/2-P)*(j+.5)/N), x=2*Math.round((f.W/2-P)*(i+.5)/N); if(y<8||x<8||y+2*P+8>f.H||x+2*P+8>f.W) continue; const a=patch(f,y,x); let g=0, m=0; for(let k=P*4+4;k<P*(P-4)-4;k++){ g+=Math.min(Math.abs(a[k+1]-a[k-1]),Math.abs(a[k+P]-a[k-P])); m+=a[k]; } all.push({y,x,a,g:g/Math.sqrt(m+1)}); }
  return all.sort((p,q)=>q.g-p.g).slice(0,12); }
// 기준(ref의 조각들)에서 f까지의 이동을 센서 칸으로 잰다. guess: 예상한 이동. 믿을 수 없으면 null
function drift(refs,f,guess){ const got=[];
  for(const {y,x,a} of refs){ const b=patch(f,y,x); let u=-guess[1]/2, v=-guess[0]/2, ok=false, gain=1, far=1e9; // far: 이보다 크게 다른 점(움직인 물체)은 적게 믿는다
    for(let it=0;it<25;it++){ let A=0,B=0,C=0,D=0,E=0,sa=0,sb=0,sr=0,sw=0,n=0; for(let j=8;j<P-8;j+=2) for(let i=8;i<P-8;i+=2){ const X=i+u, Y=j+v, p=Math.floor(X), q=Math.floor(Y); if(p<3||q<3||p>P-5||q>P-5) continue; const e=X-p, h=Y-q, o=q*P+p, z=o=>(b[o]*(1-e)+b[o+1]*e)*(1-h)+(b[o+P]*(1-e)+b[o+P+1]*e)*h, c=z(o), gx=(z(o+1)-z(o-1))/2, gy=(z(o+P)-z(o-P))/2, r=a[j*P+i]*gain-c, w=1/(1+(r/far)**2); A+=w*gx*gx; B+=w*gx*gy; C+=w*gy*gy; D+=w*gx*r; E+=w*gy*r; sa+=w*a[j*P+i]; sb+=w*c; sr+=w*Math.abs(r); sw+=w; n++; }
      const det=A*C-B*B; if(n<1000||!(det>1e-6*(A+C)**2)||(A+C)/sw<sb/sw*.02) break; far=Math.max(1,sr/sw*1.5); const du=(C*D-B*E)/det, dv=(A*E-B*D)/det; u+=du; v+=dv; gain=sb/sa; if(Math.abs(u+guess[1]/2)>6||Math.abs(v+guess[0]/2)>6) break; if(Math.abs(du)+Math.abs(dv)<.002){ ok=true; break; } }
    if(ok) got.push([-v*2,-u*2]); }
  if(got.length<3) return null; const mid=k=>got.map(g=>g[k]).sort((p,q)=>p-q)[got.length>>1], m=[mid(0),mid(1)], off=got.map(g=>Math.hypot(g[0]-m[0],g[1]-m[1])).sort((p,q)=>p-q)[got.length>>1]; return off<.35?m:null; }

class Merge {
  // w,h: 센서에서 쓸 넓이, x,y: 그 왼쪽 위, cfa: 2×2칸의 색(0 빨강, 1 초록, 2 파랑), black, white: 센서 값의 검정과 흰색, still: 거짓이면 움직인 곳을 고치지 않는다
  constructor({total,w,h,x=0,y=0,cfa=[0,1,1,2],black,white,still=true}){ Object.assign(this,{total,x,y,cfa,black,white,still}); this.s=total===16?2:1; this.w=w&~1; this.h=h&~1; this.W=this.w*this.s; this.H=this.h*this.s; this.out=new Uint16Array(this.W*this.H*3);
    this.bw=Math.ceil(this.w/8); this.bh=Math.ceil(this.h/8); this.bad=new Uint8Array(this.bw*this.bh); this.ref=null; this.first=null; this.subs=new Set(); this.shift=0; this.unsure=0; this.gains=[]; }
  // 네 장의 자리를 정한다. 적힌 순서대로의 자리를 찍힌 사진으로 확인하고, 순서가 다르면 잰 자리를 쓴다
  place(l){ const s=this.s; if(!this.ref){ this.ref={f:l[0],at:nominal(l[0].shot,this.total),patches:patches(l[0])}; }
    const base=this.ref.at, want=l.map(f=>nominal(f.shot,this.total)), seen=l.map((f,i)=>f===this.ref.f?[0,0]:drift(this.ref.patches,f,want[i].map((v,k)=>(v-base[k])/s))), off=at=>Math.max(...seen.map((m,i)=>m?Math.max(...m.map((v,k)=>Math.abs(v-(at[i][k]-base[k])/s))):0));
    this.unsure+=seen.filter(m=>!m).length; let at=want, e=off(at); this.log=(this.log||[]).concat(seen.map((m,i)=>({shot:l[i].shot,want:want[i].map((v,k)=>(v-base[k])/s),seen:m})));
    if(e>.3&&seen.every(m=>m)){ const snap=seen.map(m=>m.map((v,k)=>Math.round(v*s)+base[k])), q=off(snap); if(q<.15&&whole(snap,s)) [at,e]=[snap,q]; }
    if(e>1) throw Object.assign(new Error('찍는 동안 카메라가 움직여서 합칠 수 없어요. 삼각대에 고정하고 다시 찍어 주세요.'),{say:true});
    this.shift=Math.max(this.shift,e); return at; }
  // 네 장(같은 반 칸 자리)을 짜 맞춘다. l: [{shot, d:센서 값, W, H}]
  group(l){ const {s,w,h,W,x:x0,y:y0,cfa,black,out,bw,bad}=this, at=this.place(l), gy=mod(at[0][0],s), gx=mod(at[0][1],s), key=gy+','+gx; if(!whole(at,s)||this.subs.has(key)) throw Object.assign(new Error('픽셀시프트 사진의 순서를 알 수 없어요. 카메라에서 옮긴 원본 파일인지 확인해 주세요.'),{say:true}); this.subs.add(key);
    const sw=l[0].W, sh=l[0].H, d=l.map(f=>f.d), gain=this.level(l), flat=gain.every(g=>g===1), ys=at.map(a=>y0-Math.floor(a[0]/s)), xs=at.map(a=>x0-Math.floor(a[1]/s)), max=65535;
    // 결과의 짝수·홀수 자리마다 빨강, 초록 둘, 파랑이 어느 장에서 오는지
    const from=[0,1].map(r=>[0,1].map(c=>{ const o=[-1,-1,-1,-1]; for(let i=0;i<4;i++){ const k=cfa[mod(r+ys[i],2)*2+mod(c+xs[i],2)]; o[k===0?0:k===2?3:o[1]<0?1:2]=i; } return o; }));
    const mad=new Float32Array(bw*this.bh), grad=new Float32Array(bw*this.bh), mean=new Float32Array(bw*this.bh), cnt=new Uint16Array(bw*this.bh), side=(v,n)=>v<0?v&1:v>=n?n-2+(v-n&1):v; // 가장자리 밖은 같은 색의 가장 가까운 칸
    for(let r=0;r<h;r++){ const br=(r>>3)*bw, rows=ys.map(v=>side(r+v,sh)*sw), T=((r*s+gy)*W+gx)*3, st=s*3;
      for(let p=0;p<2;p++){ const [R,G,K,B]=from[r&1][p], dR=d[R], dG=d[G], dK=d[K], dB=d[B], pos=i=>rows[i]+xs[i], pR=pos(R), pG=pos(G), pK=pos(K), pB=pos(B), lo=Math.max(0,-Math.min(...xs)), hi=Math.min(w,sw-Math.max(...xs)); let last=-1;
        for(let c=p;c<w;c+=2){ let a,b,e,f; if(c>=lo&&c<hi){ a=dR[pR+c]; b=dG[pG+c]; e=dK[pK+c]; f=dB[pB+c]; } else { const g=i=>d[i][rows[i]+side(c+xs[i],sw)]; a=g(R); b=g(G); e=g(K); f=g(B); }
          if(!flat){ a=Math.max(0,(a-black)*gain[R]+black); b=Math.max(0,(b-black)*gain[G]+black); e=Math.max(0,(e-black)*gain[K]+black); f=Math.max(0,(f-black)*gain[B]+black); }
          const t=T+c*st, g=b+e, q=br+(c>>3); out[t]=a*2>max?max:a*2; out[t+1]=g>max?max:g; out[t+2]=f*2>max?max:f*2; mad[q]+=b>e?b-e:e-b; mean[q]+=g; cnt[q]++; if(last>=0) grad[q]+=g>last?g-last:last-g; last=g; } } }
    for(let q=0;q<mad.length;q++){ const n=cnt[q]||1; mad[q]/=n; grad[q]/=n*4; mean[q]=mean[q]/n/2-black; } // grad: 한 칸 옆과의 차이
    if(this.still) this.moved(mad,grad,mean); if(!this.first) this.first=mean; }
  // 움직인 곳: 같은 자리의 초록 두 장이 노이즈보다 크게 다르거나, 묶음끼리 밝기가 다른 8×8칸
  moved(mad,grad,mean){ const {bad,bw,bh}=this, N=48, bin=m=>Math.max(0,Math.min(N-1,Math.floor(Math.log2(Math.max(1,m)+16)*4-16))), l=Array.from({length:N},()=>[]); for(let q=0;q<mad.length;q+=3) l[bin(mean[q])].push(mad[q]);
    const noise=l.map(a=>a.length>=20?Math.max(.5,a.sort((x,y)=>x-y)[a.length*.4|0]):0); for(let i=0;i<N;i++) if(!noise[i]){ let j=1; while(j<N&&!noise[i-j]&&!noise[i+j]) j++; noise[i]=-(Math.abs(noise[i-j]||noise[i+j]||1)); } for(let i=0;i<N;i++) noise[i]=Math.abs(noise[i]);
    for(let y=0,q=0;y<bh;y++) for(let x=0;x<bw;x++,q++){ const n=noise[bin(mean[q])]; if(mad[q]>1.7*n+.35*grad[q]+1){ bad[q]=1; continue; }
      const f=this.first; if(f){ const e=(a,b)=>Math.abs(f[a]-f[b]), g=Math.max(x?e(q,q-1):0,x<bw-1?e(q,q+1):0,y?e(q,q-bw):0,y<bh-1?e(q,q+bw):0); if(Math.abs(mean[q]-f[q])>1.2*n+.35*g+.35*grad[q]+.012*f[q]+1) bad[q]=1; } } }
  // 조명이 깜빡여 장마다 밝기가 조금 다르면 첫 장에 맞춘다
  level(l){ const {black}=this, sum=f=>{ const o=[]; for(let j=0;j<24;j++) for(let i=0;i<32;i++){ const y=((f.H-34)*(j+.5)/24&~1), x=((f.W-34)*(i+.5)/32&~1); let v=0, top=0; for(let r=0;r<32;r++) for(let c=0;c<32;c++){ const z=f.d[(y+r)*f.W+x+c]; v+=z; if(z>top) top=z; } o.push(top<this.white*.95?v/1024-black:0); } return o; };
    this.sums??=sum(this.ref.f); return l.map(f=>{ if(f===this.ref.f) return 1; const v=sum(f), r=[]; this.sums.forEach((a,i)=>{ if(a>black*.05&&v[i]>0) r.push(a/v[i]); }); if(r.length<20) return 1; const g=r.sort((a,b)=>a-b)[r.length>>1]; this.gains.push(g); return Math.abs(g-1)<.004||Math.abs(g-1)>.3?1:g; }); }
  // 움직인 곳은 첫 장 하나로 색을 채워 넣는다. 돌려주는 값: 그렇게 바꾼 넓이의 비율
  mend(){ const {bw,bh,s,w,h,W,H,out,cfa}=this; if(!this.still) return 0; let n=0; const near=(a,y,x)=>{ let c=0; for(let j=Math.max(0,y-1);j<=Math.min(bh-1,y+1);j++) for(let i=Math.max(0,x-1);i<=Math.min(bw-1,x+1);i++) c+=a[j*bw+i]; return c; };
    // 혼자 떨어진 칸은 노이즈로 보고 버린 뒤, 한 칸 넓히고 가장자리를 부드럽게 한다
    const a=new Uint8Array(bw*bh), b=new Uint8Array(bw*bh), k=new Float32Array(bw*bh); for(let y=0,q=0;y<bh;y++) for(let x=0;x<bw;x++,q++) a[q]=this.bad[q]&&near(this.bad,y,x)>2?1:0; for(let y=0,q=0;y<bh;y++) for(let x=0;x<bw;x++,q++){ b[q]=near(a,y,x)?1:0; n+=b[q]; } if(!n) return 0;
    for(let y=0,q=0;y<bh;y++) for(let x=0;x<bw;x++,q++) k[q]=b[q]?1:near(b,y,x)?.34:0;
    const {f,at}=this.ref, oy=this.y*s-at[0], ox=this.x*s-at[1], {d,W:sw,H:sh}=f, side=(v,n)=>v<0?v&1:v>=n?n-2+(v-n&1):v, get=(y,x)=>d[side(y,sh)*sw+side(x,sw)], rgb=[0,0,0];
    // 이웃한 색의 기울기를 더해 채우는 5×5 디모자이크 (Malvar, He, Cutler 2004)
    const fill=(y,x)=>{ const c=cfa[mod(y,2)*2+mod(x,2)], o=get(y,x), g4=get(y-1,x)+get(y+1,x)+get(y,x-1)+get(y,x+1), v2=get(y-2,x)+get(y+2,x), h2=get(y,x-2)+get(y,x+2), di=get(y-1,x-1)+get(y-1,x+1)+get(y+1,x-1)+get(y+1,x+1); if(c!==1){ rgb[c]=o; rgb[1]=(4*o+2*g4-v2-h2)/8; rgb[2-c]=(12*o+4*di-3*(v2+h2))/16; }
      else { const hc=cfa[mod(y,2)*2+mod(x+1,2)], hz=get(y,x-1)+get(y,x+1), vt=get(y-1,x)+get(y+1,x); rgb[1]=o; rgb[hc]=(10*o+8*hz-2*di-2*h2+v2)/16; rgb[2-hc]=(10*o+8*vt-2*di-2*v2+h2)/16; } return rgb; };
    const step=8*s, soft=(Y,X)=>{ const v=Math.max(0,Math.min(bh-1,(Y+.5)/step-.5)), u=Math.max(0,Math.min(bw-1,(X+.5)/step-.5)), j=v|0, i=u|0, e=u-i, g=v-j, J=Math.min(bh-1,j+1)*bw, I=Math.min(bw-1,i+1); return (k[j*bw+i]*(1-e)+k[j*bw+I]*e)*(1-g)+(k[J+i]*(1-e)+k[J+I]*e)*g; };
    for(let y=0;y<bh;y++) for(let x=0;x<bw;x++){ let any=0; for(let j=Math.max(0,y-1);j<=Math.min(bh-1,y+1);j++) for(let i=Math.max(0,x-1);i<=Math.min(bw-1,x+1);i++) any=Math.max(any,k[j*bw+i]); if(!any) continue;
      for(let Y=y*step;Y<Math.min(H,(y+1)*step);Y++) for(let X=x*step;X<Math.min(W,(x+1)*step);X++){ const m=soft(Y,X); if(m<.01) continue; const v=Y+oy, u=X+ox, j=Math.floor(v/s), i=Math.floor(u/s), e=v-j*s?[j,j+1]:[j], g=u-i*s?[i,i+1]:[i]; let R=0,G=0,B=0; for(const p of e) for(const q of g){ const c=fill(p,q); R+=c[0]; G+=c[1]; B+=c[2]; }
        const z=2/(e.length*g.length), t=(Y*W+X)*3, mix=(o,v)=>{ v=out[o]*(1-m)+v*z*m; out[o]=v<0?0:v>65535?65535:v+.5; }; mix(t,R); mix(t+1,G); mix(t+2,B); } }
    return n/(bw*bh); }
}

/* 무손실 JPEG(ITU T.81 부록 H). DNG가 쓰는 압축이다. 세 색을 왼쪽 칸과의 차이로 적는다 */
const bitsOf=d=>32-Math.clz32(d<0?-d:d);
// 자주 나오는 것일수록 짧은 부호를 준다 (T.81 부록 K.2)
function codes(freq){ const f=Float64Array.from({length:18},(_,i)=>i===17?1:freq[i]||0), size=new Int32Array(18), next=new Int32Array(18).fill(-1); // 17번은 모두 1인 부호를 비워 두는 자리
  for(;;){ let a=-1,b=-1; for(let i=0;i<18;i++) if(f[i]&&(a<0||f[i]<=f[a])) a=i; for(let i=0;i<18;i++) if(i!==a&&f[i]&&(b<0||f[i]<=f[b])) b=i; if(b<0) break; f[a]+=f[b]; f[b]=0; for(let i=a;;i=next[i]){ size[i]++; if(next[i]<0){ next[i]=b; break; } } for(let i=b;i>=0;i=next[i]) size[i]++; }
  const n=new Int32Array(34); for(const v of size) if(v) n[v]++; for(let i=33;i>16;i--) while(n[i]>0){ let j=i-2; while(!n[j]) j--; n[i]-=2; n[i-1]++; n[j+1]+=2; n[j]--; } let i=16; while(!n[i]) i--; n[i]--;
  const vals=[]; for(let k=1;k<=33;k++) for(let v=0;v<17;v++) if(size[v]===k) vals.push(v); const code=new Int32Array(17), len=new Int32Array(17); let c=0, q=0; for(let k=1;k<=16;k++,c<<=1) for(let j=0;j<n[k];j++){ code[vals[q]]=c++; len[vals[q++]]=k; } return {n:n.slice(1,17),vals,code,len}; }
// out의 (x,y)에서 tw×th를 적는다. 사진 밖은 가장자리 값으로 채운다
function press(src,W,H,x,y,tw,th){ const D=new Int16Array(tw*th*3), freq=new Uint32Array(17); let q=0;
  for(let j=0;j<th;j++){ const row=Math.min(H-1,y+j)*W; let a,b,c; if(j){ const o=(Math.min(H-1,y+j-1)*W+x)*3; a=src[o]; b=src[o+1]; c=src[o+2]; } else a=b=c=32768;
    for(let i=0;i<tw;i++){ const o=(row+(x+i<W?x+i:W-1))*3, r=src[o], g=src[o+1], e=src[o+2]; D[q++]=r-a; D[q++]=g-b; D[q++]=e-c; a=r; b=g; c=e; } }
  for(let i=0;i<q;i++) freq[bitsOf(D[i])]++; const {n,vals,code,len}=codes(freq), u=v=>[v>>8,v&255];
  const head=[0xff,0xd8,0xff,0xc3,...u(17),16,...u(th),...u(tw),3,1,0x11,0,2,0x11,0,3,0x11,0,0xff,0xc4,...u(19+vals.length),0,...n,...vals,0xff,0xda,...u(12),3,1,0,2,0,3,0,1,0,0];
  let o=new Uint8Array(tw*th*6+4096), p=head.length, acc=0, have=0; o.set(head);
  // 부호(16비트까지)와 덧붙는 값(15비트까지)을 따로 넣어 32비트를 넘지 않게 한다
  for(let i=0;i<q;i++){ if(p+16>o.length){ const m=new Uint8Array(o.length*2); m.set(o); o=m; } const d=D[i], k=32-Math.clz32(d<0?-d:d); acc=acc<<len[k]|code[k]; have+=len[k]; while(have>=8){ have-=8; const b=acc>>>have&255; o[p++]=b; if(b===255) o[p++]=0; }
    if(k&&k<16){ acc=acc<<k|(d<0?d-1:d)&(1<<k)-1; have+=k; while(have>=8){ have-=8; const b=acc>>>have&255; o[p++]=b; if(b===255) o[p++]=0; } } }
  if(have){ const b=(acc<<8-have|(1<<8-have)-1)&255; o[p++]=b; if(b===255) o[p++]=0; } o[p++]=0xff; o[p++]=0xd9; return o.slice(0,p); }
// press가 적은 조각을 편다. to: tw×th×3
// TABLE: 앞의 16비트를 보고 바로 찾는다. 부호와 값이 16비트 안에 다 들면 (차이<<8 | 쓴 비트 수), 아니면 (종류<<8 | 128 | 부호의 비트 수)
const TABLE=new Int32Array(65536);
function table(b,p){ TABLE.fill(0); let c=0, v=p+16; for(let l=1;l<=16;l++) for(let j=0;j<b[p+l-1];j++,c+=1<<16-l){ const k=b[v++], end=c+(1<<16-l); if(!k||k>15||k+l>16) TABLE.fill(k?k<<8|128|l:l,c,end); else { const r=16-l-k, m=(1<<k)-1; for(let i=c;i<end;i+=1<<r){ const x=i>>r&m; TABLE.fill((x>>k-1?x:x-m)<<8|l+k,i,i+(1<<r)); } } } }
function unpress(b,to,tw,th){ let p=2; for(;;){ if(b[p]!==0xff) throw new Error('ljpeg'); const k=b[p+1], n=b[p+2]<<8|b[p+3]; if(k===0xc3&&(b[p+4]!==16||(b[p+5]<<8|b[p+6])!==th||(b[p+7]<<8|b[p+8])!==tw||b[p+9]!==3)) throw new Error('ljpeg');
    if(k===0xc4) table(b,p+5); p+=2+n; if(k===0xda) break; if(p>b.length) throw new Error('ljpeg'); }
  // hold의 아래쪽 have비트가 아직 쓰지 않은 것이다. 16비트가 안 되면 두 바이트를 더 읽는다. 0xff 뒤의 0은 건너뛴다
  const end=b.length-2; let hold=0, have=0, q=0; const all=tw*th*3, row=tw*3; let A=32768, B=32768, C=32768;
  for(let j=0;j<th;j++){ if(j){ A=to[q-row]; B=to[q-row+1]; C=to[q-row+2]; }
    for(const stop=q+row;q<stop;q++){ if(have<16){ let x=p<end?b[p++]:0; if(x===255) p++; let y=p<end?b[p++]:0; if(y===255) p++; hold=hold<<16|x<<8|y; have+=16; }
      const e=TABLE[hold>>>have-16&65535]; let d=e>>8; const l=e&127; if(!l) throw new Error('ljpeg'); have-=l;
      if(e&128){ const k=d; if(k>15) d=32768; else { if(have<16){ let x=p<end?b[p++]:0; if(x===255) p++; let y=p<end?b[p++]:0; if(y===255) p++; hold=hold<<16|x<<8|y; have+=16; } have-=k; const x=hold>>>have&(1<<k)-1; d=x>>k-1?x:x-(1<<k)+1; } }
      const v=A+d&65535; to[q]=v; A=B; B=C; C=v; } }
  if(q!==all) throw new Error('ljpeg'); }

/* DNG 쓰기 */
const T=512, rat=(l,z=10000)=>{ const b=new DataView(new ArrayBuffer(l.length*8)); l.forEach((v,i)=>{ b.setInt32(i*8,Math.round(v*z),true); b.setInt32(i*8+4,z,true); }); return new Uint8Array(b.buffer); }, text=s=>new TextEncoder().encode(s+'\0'), u16=l=>new Uint8Array(new Uint16Array(l).buffer), u32=l=>new Uint8Array(new Uint32Array(l).buffer);
const NAME='Photojam Pixel Shift';
// m: {rgb, W, H, black, white, info:meta()의 결과, xyz:XYZ → 카메라 색(9개), cam:{m,mul}, camera:이름, total}. 조각들을 돌려준다(new Blob으로 묶는다)
function dng(m,step){ const {rgb,W,H,info}=m, nx=Math.ceil(W/T), ny=Math.ceil(H/T), tiles=[]; for(let j=0;j<ny;j++){ for(let i=0;i<nx;i++){ const t=press(rgb,W,H,i*T,j*T,T,T); tiles.push(t.length&1?(b=>{ b.set(t); return b; })(new Uint8Array(t.length+1)):t); } step?.((j+1)/ny); }
  const priv=text(NAME+'\0'+JSON.stringify({v:1,camera:m.camera,cam:m.cam,total:m.total})), jp=info.jpeg, dim=jp&&jpegSize(jp), g=m.cam.mul[1], entry=(k,t,v,n)=>[k,t,n??v.length/SIZE[t],v];
  // 네 칸(처음, RAW, EXIF, GPS)을 앞에 모아 적는다. 목록은 파일의 앞부분만 읽고 정보를 보여 준다
  const sub=[entry(254,4,u32([0])),entry(256,4,u32([W])),entry(257,4,u32([H])),entry(258,3,u16([16,16,16])),entry(259,3,u16([7])),entry(262,3,u16([34892])),entry(277,3,u16([3])),entry(284,3,u16([1])),entry(322,4,u32([T])),entry(323,4,u32([T])),entry(324,4,new Uint8Array(tiles.length*4)),entry(325,4,u32(tiles.map(t=>t.length))),
    entry(50713,3,u16([1,1])),entry(50714,4,u32([m.black,m.black,m.black])),entry(50717,4,u32([m.white,m.white,m.white])),entry(50718,5,rat([1,1])),entry(50719,4,u32([0,0])),entry(50720,4,u32([W,H])),entry(50829,4,u32([0,0,H,W])),...info.lens];
  const top=[...(dim?[entry(254,4,u32([1])),entry(256,4,u32([dim[0]])),entry(257,4,u32([dim[1]])),entry(258,3,u16([8,8,8])),entry(259,3,u16([7])),entry(262,3,u16([6])),entry(273,4,u32([0])),entry(277,3,u16([3])),entry(278,4,u32([dim[1]])),entry(279,4,u32([jp.length])),entry(284,3,u16([1])),entry(513,4,u32([0])),entry(514,4,u32([jp.length]))]:[]),
    entry(271,2,text(info.make)),entry(272,2,text(info.model)),entry(274,3,u16([info.turn])),entry(305,2,text(NAME)),...(info.day?[entry(306,2,text(info.day))]:[]),entry(330,4,u32([0])),entry(34665,4,u32([0])),...(info.gps.length?[entry(34853,4,u32([0]))]:[]),
    entry(50706,1,new Uint8Array([1,4,0,0])),entry(50707,1,new Uint8Array([1,1,0,0])),entry(50708,2,text(m.camera)),entry(50721,10,rat(m.xyz)),entry(50728,5,rat(m.cam.mul.map(v=>g/v),1000000)),entry(50740,1,priv),entry(50778,3,u16([21]))];
  const ex=[...info.exif,entry(0xa002,4,u32([W])),entry(0xa003,4,u32([H]))], dirs=[top,sub,ex,...(info.gps.length?[info.gps]:[])]; let at=8; const start=[], room=l=>6+l.length*12+l.reduce((n,e)=>n+(e[3].length>4?e[3].length+(e[3].length&1):0),0);
  for(const l of dirs){ l.sort((a,b)=>a[0]-b[0]); start.push(at); at+=room(l); at+=at&1; } const jpAt=at, first=at+(jp&&dim?jp.length+(jp.length&1):0), pos=[]; let q=first; for(const t of tiles){ pos.push(q); q+=t.length; } if(q>4294967000) throw new Error('too-large');
  const set=(l,k,v)=>{ const e=l.find(e=>e[0]===k); if(e) e[3]=u32(v); }; set(top,273,[jpAt]); set(top,513,[jpAt]); set(top,330,[start[1]]); set(top,34665,[start[2]]); if(dirs[3]) set(top,34853,[start[3]]); set(sub,324,pos);
  const b=new Uint8Array(first), v=new DataView(b.buffer); v.setUint32(0,0x2a4949,true); v.setUint32(4,8,true); dirs.forEach((l,i)=>{ let o=start[i], x=o+6+l.length*12; v.setUint16(o,l.length,true); o+=2; for(const [k,t,n,d] of l){ v.setUint16(o,k,true); v.setUint16(o+2,t,true); v.setUint32(o+4,n,true); if(d.length<=4) b.set(d,o+8); else { v.setUint32(o+8,x,true); b.set(d,x); x+=d.length+(d.length&1); } o+=12; } });
  if(jp&&dim) b.set(jp,jpAt); return [b,...tiles]; }
function jpegSize(b){ for(let p=2;p+9<b.length;){ if(b[p]!==0xff) return null; const k=b[p+1]; if(k>=0xc0&&k<=0xc3) return [b[p+7]<<8|b[p+8],b[p+5]<<8|b[p+6]]; p+=2+(b[p+2]<<8|b[p+3]); } return null; }

/* 우리가 쓴 DNG 읽기. LibRaw로도 열리지만 2억 화소는 메모리가 모자라서 바로 편다. 우리 것이 아니면 null
   half: 가로세로 절반으로(아주 큰 사진은 4분의 1로). 돌려주는 값은 raw-worker.js와 같다: 흰색을 맞춘 카메라 색 16비트, sRGB 감마 */
const LIMIT=1e8; // 이보다 크면 언제나 절반으로 연다. 그래픽 카드가 한 번에 다룰 수 있는 크기를 넘는다
function readDng(buf,half){ const v=view(buf); if(!little(v)) return null; const top=ifd(v,v.getUint32(4,true)); if(str(v,top.get(305))!==NAME||!top.has(330)) return null; const sub=ifd(v,top.get(330).num), one=k=>list(v,sub.get(k))[0]; if(one(259)!==7||one(262)!==34892||one(322)!==T||one(323)!==T) return null;
  const pb=bytes(v,top.get(50740)); if(!pb) return null; let info; try{ info=JSON.parse(new TextDecoder().decode(pb).split('\0')[1]); }catch{ return null; } if(info.v!==1) return null;
  const W=one(256), H=one(257), at=list(v,sub.get(324)), len=list(v,sub.get(325)), black=one(50714), white=one(50717), turn=list(v,top.get(274))[0]||1, z=(half?2:1)*(W*H>LIMIT?2:1), w=Math.floor(W/z), h=Math.floor(H/z), side=turn>4, ow=side?h:w, oh=side?w:h, px=new Uint16Array(w*h*3), nx=Math.ceil(W/T), low=Math.min(...info.cam.mul), n=z*z;
  const lut=info.cam.mul.map(m=>{ const a=new Uint16Array(65536); for(let i=0;i<65536;i++){ const x=Math.min(1,Math.max(0,(i-black)*m/low/(white-black))); a[i]=Math.round(65535*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055)); } return a; }), [LR,LG,LB]=lut;
  // 회전: 결과의 자리 = o + x*dx + y*dy
  const [o0,dx,dy]=turn===3?[w*h-1,-1,-w]:turn===6?[h-1,h,-1]:turn===8?[(w-1)*h,-h,1]:[0,1,w], t=new Uint16Array(T*T*3), src=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
  for(let k=0;k<at.length;k++){ unpress(src.subarray(at[k],at[k]+len[k]),t,T,T); const X=(k%nx)*T/z, Y=Math.floor(k/nx)*T/z, tw=Math.min(T/z,w-X), th=Math.min(T/z,h-Y);
    for(let y=0;y<th;y++){ let o=(o0+X*dx+(Y+y)*dy)*3, p=y*z*T*3; const d=dx*3; if(z===1) for(let x=0;x<tw;x++,o+=d,p+=3){ px[o]=LR[t[p]]; px[o+1]=LG[t[p+1]]; px[o+2]=LB[t[p+2]]; }
      else for(let x=0;x<tw;x++,o+=d,p+=z*3){ let R=0,G=0,B=0; for(let j=0,q=p;j<z;j++,q+=(T-z)*3) for(let i=0;i<z;i++,q+=3){ R+=t[q]; G+=t[q+1]; B+=t[q+2]; } px[o]=LR[(R+n/2)/n|0]; px[o+1]=LG[(G+n/2)/n|0]; px[o+2]=LB[(B+n/2)/n|0]; } } }
  return {px,w:ow,h:oh,camera:info.camera,cam:info.cam,halved:z>1,part:z}; }
self.PixelShift={tag,meta,nominal,whole,Merge,dng,readDng,press,unpress,patches,drift};
}

// 사진 고르기(cull.js)의 계산: 또렷함 재기, 비슷한 사진인지 견주기, 연사 묶기, 묶음에서 잘 나온 사진 정하기.
// 화면 없이도 쓸 수 있다 (desktop/test/burst.test.js). 아래의 값들은 실제 사진으로 재서 골랐다
(root=>{
const clamp=(a,v,b)=>Math.max(a,Math.min(b,v));
// RGBA를 밝기(0~255)로
function gray(px,w,h){ const g=new Float32Array(w*h); for(let i=0,j=0;i<g.length;i++,j+=4) g[i]=px[j]*.299+px[j+1]*.587+px[j+2]*.114; return g; }

/* 또렷함. 한 번 더 흐리게 했을 때 이웃 픽셀의 차이가 많이 줄수록 또렷한 곳이다(Crete 등의 no-reference blur metric, 2007).
   가로, 세로, 두 대각선으로 따로 재서 가장 작은 쪽을 쓴다. 카메라가 흔들리면 그 방향으로 지나가는 선만 번지기 때문이다.
   배경이 흐린 사진도 초점이 맞은 곳은 또렷하므로, 칸으로 나누어 또렷한 쪽의 칸들로 정한다 */
const CELL=32, FLOOR=2.5; // 칸의 크기, 이보다 작은 차이는 노이즈로 본다
const WAYS=[[1,0,4],[0,1,4],[1,1,3],[-1,1,3]]; // 방향과, 흐리게 하는 반지름
function cells(g,w,h){ const cw=Math.floor(w/CELL), ch=Math.floor(h/CELL), line=new Float32Array(w+h), dirs=[];
  for(const [dx,dy,R] of WAYS){ const all=new Float32Array(cw*ch), cut=new Float32Array(cw*ch), step=dy*w+dx, W=cw*CELL, H=ch*CELL;
    const walk=(x,y)=>{ const n=Math.min(dx>0?w-x:dx<0?x+1:1e9,dy?h-y:1e9); if(n<R*2+2) return; const at=y*w+x; for(let i=0;i<n;i++) line[i]=g[at+i*step];
      let s=line[0]*R, was=0; for(let i=0;i<=R;i++) s+=line[i];
      for(let i=0;i<n;i++){ const now=s/(2*R+1); if(i){ const d=Math.abs(line[i]-line[i-1])-FLOOR, X=x+i*dx, Y=y+i*dy; if(d>0&&X<W&&Y<H){ const c=(Y/CELL|0)*cw+(X/CELL|0); all[c]+=d; cut[c]+=Math.max(0,d-Math.abs(now-was)); } } was=now; s+=line[Math.min(n-1,i+R+1)]-line[Math.max(0,i-R)]; } };
    if(dy) for(let x=0;x<w;x++) walk(x,0); if(dx) for(let y=dy?1:0;y<h;y++) walk(dx>0?0:w-1,y);
    dirs.push({all,cut}); }
  let s=0, q=0; for(const v of g){ s+=v; q+=v*v; } return {cw,ch,dirs,sd:Math.sqrt(Math.max(1,q/g.length-(s/g.length)**2))}; }
// 네모(픽셀) 안의 또렷함 0~1. 무늬가 없어 잴 수 없으면 null
function sharp(c,box,top=.9){ const {cw,ch}=c, x0=box?clamp(0,Math.floor(box[0]/CELL),cw-1):0, y0=box?clamp(0,Math.floor(box[1]/CELL),ch-1):0, x1=box?clamp(x0+1,Math.ceil(box[2]/CELL),cw):cw, y1=box?clamp(y0+1,Math.ceil(box[3]/CELL),ch):ch, best=[];
  for(const {all,cut} of c.dirs){ const l=[]; for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){ const i=y*cw+x; if(all[i]>CELL*CELL*.6) l.push(cut[i]/all[i]); } if(l.length<(box?1:4)) continue; l.sort((a,b)=>a-b); best.push([l[Math.min(l.length-1,Math.floor(l.length*top))],l.length]); }
  if(!best.length) return null; const most=Math.max(...best.map(b=>b[1])), ok=best.filter(b=>b[1]>=most*.12); return Math.min(...ok.map(b=>b[0])); }

// 네모 안에서 한 칸에 든 고운 무늬의 양(방향마다). 사진의 명암으로 나누어, 밝기가 조금 달라도 견줄 수 있다
function power(c,box=[0,0,1e9,1e9]){ const x0=clamp(0,Math.floor(box[0]/CELL),c.cw-1), y0=clamp(0,Math.floor(box[1]/CELL),c.ch-1), x1=clamp(x0+1,Math.ceil(box[2]/CELL),c.cw), y1=clamp(y0+1,Math.ceil(box[3]/CELL),c.ch); return c.dirs.map(({cut})=>{ let s=0; for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) s+=cut[y*c.cw+x]; return +(s/((x1-x0)*(y1-y0)*c.sd)).toFixed(3); }); }

/* 비슷한 사진인지. 32×32로 줄인 그림을 조금씩 밀어 보며 가장 잘 맞는 자리의 닮은 정도(-1~1)를 잰다 */
const S=32, MOVE=6;
function sketch(g,w,h){ const o=new Float32Array(S*S), n=new Float32Array(S*S); for(let y=0;y<h;y++){ const r=Math.floor(y*S/h)*S; for(let x=0;x<w;x++){ const i=r+Math.floor(x*S/w); o[i]+=g[y*w+x]; n[i]++; } } return Uint8Array.from(o,(v,i)=>v/(n[i]||1)); }
const STEPS=[]; for(let y=-MOVE;y<=MOVE;y++) for(let x=-MOVE;x<=MOVE;x++) STEPS.push([x,y]); STEPS.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
// enough: 이만큼 닮은 자리를 찾으면 그만 찾는다
function alike(a,b,enough=1){ let best=-1; for(const [dx,dy] of STEPS){ let n=0,sa=0,sb=0,aa=0,bb=0,ab=0;
    for(let y=Math.max(0,-dy);y<Math.min(S,S-dy);y++) for(let x=Math.max(0,-dx);x<Math.min(S,S-dx);x++){ const p=a[y*S+x], q=b[(y+dy)*S+x+dx]; n++; sa+=p; sb+=q; aa+=p*p; bb+=q*q; ab+=p*q; }
    const va=aa-sa*sa/n, vb=bb-sb*sb/n, r=va<n&&vb<n?Math.abs(sa-sb)/n<6?1:0:(ab-sa*sb/n)/Math.sqrt(Math.max(1,va)*Math.max(1,vb)); if(r>best) best=r; if(best>=enough) break; } // 무늬가 없는 사진끼리는 밝기만 본다
  return best; }

/* 연사 묶기. 사진 r: {d: 찍은 시각(초), sure: 카메라가 적은 시각인지, c: 카메라, a: 가로÷세로, k: sketch, name, e: 노출 보정}
   이어서 찍은 두 장이 짧은 사이에 찍혔고 닮았으면 한 묶음이다. 사이가 길수록 더 닮아야 한다 */
const NEAR=[[1,.45],[3,.6],[15,.8]]; // [몇 초 안, 이만큼 닮음]
const order=new Intl.Collator('ko',{numeric:true}).compare;
function near(a,b,like=alike){ if(a.c!==b.c||Math.abs(Math.log(a.a/b.a))>.05) return false; const t=Math.abs(b.d-a.d), sure=a.sure&&b.sure, n=sure?NEAR.find(([s])=>t<=s)?.[1]:t<=3?.8:undefined; return n!==undefined&&like(a.k,b.k,n)>=n; }
// like, test: 닮은 정도를 기억해 두고 쓸 때
function bundle(l,test=near){ const out=[]; let now=[]; const end=()=>{ if(now.length>1) out.push(now); now=[]; };
  for(const r of [...l].sort((a,b)=>(a.c<b.c?-1:a.c>b.c?1:0)||a.d-b.d||order(a.name,b.name))){ if(now.length&&!test(now.at(-1),r)) end(); now.push(r); } end(); return out; }
// 노출을 바꿔 가며 찍은 묶음(브라케팅). 합치려고 찍은 것이라 하나만 고르지 않는다
const bracket=l=>l.every(r=>Number.isFinite(r.e))&&Math.max(...l.map(r=>r.e))-Math.min(...l.map(r=>r.e))>=.3;

/* 잘 나온 사진. q: 또렷함, p: 방향마다 고운 무늬의 양(power), f: 얼굴들 {s: 크기, b: 눈을 감은 정도 0~1(덜 감은 눈), y: 정면을 본 정도 0~1, p: 얼굴의 고운 무늬}
   같은 장면끼리는 또렷함보다 고운 무늬의 양이 흔들림을 훨씬 잘 가른다. 장면이 다르면 견줄 수 없어서 묶음 안에서만 쓴다 */
const BLUR=.33, CLEAR=.62, LESS=.3, SHUT=.5, mean=l=>l.reduce((s,v)=>s+v,0)/l.length; // LESS: 묶음에서 가장 또렷한 사진의 이만큼이 안 되면 흔들린 것이다
const main=r=>{ const m=Math.max(0,...r.f.map(f=>f.s)); return r.f.filter(f=>f.s>=m*.45&&f.y>=.35); }; // 뒤에 작게 나온 사람과 옆얼굴은 보지 않는다
const shut=r=>main(r).some(f=>f.b>=SHUT), blurry=r=>r.q!==null&&r.q<BLUR;
// 방향마다 가장 많은 사진에 견준 값 가운데 가장 작은 것 0~1. 흔들린 방향만 줄어든다
function rate(l){ const top=[0,1,2,3].map(k=>Math.max(...l.map(p=>p?.[k]||0))); return l.map(p=>p?Math.min(1,...p.filter((v,k)=>top[k]>0).map((v,i,a)=>v/top.filter(t=>t>0)[i])):null); }
// 묶음에서 가장 잘 나온 것의 자리와, 묶음 안에서 견주어 흔들린 사진들
function judge(l){ const M=l.map(main), N=Math.max(...M.map(m=>m.length)), all=rate(l.map(r=>r.p)), face=rate(M.map(m=>m.length?[0,1,2,3].map(k=>mean(m.map(f=>f.p[k]))):null));
  const score=l.map((r,i)=>{ const m=M[i], s=Math.sqrt(all[i]), v=face[i]===null?s:s*.4+Math.sqrt(face[i])*.6; return v-(m.length?mean(m.map(f=>clamp(0,(f.b-.25)/.25,1)))*.6:0)-(N&&!m.length?.15:0); });
  return {best:score.indexOf(Math.max(...score)),blur:l.map((r,i)=>blurry(r)||all[i]<LESS&&(r.q===null||r.q<CLEAR))}; }

const api={gray,cells,sharp,power,sketch,alike,near,bundle,bracket,shut,blurry,judge};
if(typeof module==='object'&&module.exports) module.exports=api; else root.PhotojamBurst=api;
})(globalThis);

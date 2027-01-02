// 인물수정에 쓸 얼굴과 피부를 찾는다. 사진을 줄여 이 기기 안에서만 계산하고 어디로도 보내지 않는다.
// 모델 넷(scripts/face-models.py): face(얼굴 자리), landmarks(얼굴의 점 478개), skin(칸마다 머리카락, 피부, 옷), pose(몸의 점 33개)
{
const FULL={x:0,y:0,w:1,h:1}, sig=v=>1/(1+Math.exp(-v)), clamp=(a,v,b)=>Math.max(a,Math.min(b,v));
// 얼굴의 점 번호. 오른쪽은 사진 속 사람의 오른쪽이다
const EYES=[[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466]];
const BROWS=[[70,63,105,66,107,55,65,52,53,46],[300,293,334,296,336,285,295,282,283,276]];
const LIPS=[61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185];
const NOSTRILS=[[79,239,238,241,242,97,98],[309,459,458,461,462,326,327]];
const UNDER=[[[25,110,24,23,22,26,112],[233,232,231,230,229,228,31]],[[255,339,254,253,252,256,341],[453,452,451,450,449,448,261]]]; // 아래 눈꺼풀 쪽, 볼 쪽
const LIDS=[[[33,246,161,160,159,158,157,173,133],[113,225,224,223,222,221,189]],[[263,466,388,387,386,385,384,398,362],[342,445,444,443,442,441,413]]]; // 위 눈꺼풀의 속눈썹 자리(바깥에서 안으로), 눈썹 아래
const IRIS=[[468,[469,470,471,472]],[473,[474,475,476,477]]], MOUTH=[78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191]; // 눈동자의 가운데와 둘레, 입술 안쪽
const FOREHEAD=[54,103,67,109,10,338,297,332,284,300,293,334,296,336,107,66,105,63,70], BEARD=[58,172,136,150,149,176,148,152,377,400,378,379,365,397,288,436,326,2,97,216];
const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109], JAW=[[234,93,132,58,172,136,150],[454,323,361,288,397,365,379]], NOSE=[168,6,197,195,5], CHEEK=[[50,205,117],[280,425,346]], BONE=[[116,117],[345,346]];
const HAIRLINE=[103,67,10,297,332]; // 머리선을 채울 선의 점들
const GLABELLA=[108,151,337,336,285,417,168,193,55,107];

// 사진을 반씩 줄인 묶음. 크게 줄여 읽을 때 계단이 생기지 않게 한다
function pyramid(px,w,h){ const l=[{px,w,h}]; while(Math.max(w,h)>256){ const a=l.at(-1), W=w>>1||1, H=h>>1||1, o=new Uint8ClampedArray(W*H*4);
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const i=(y*2*a.w+x*2)*4, r=a.w>1?4:0, d=a.h>1?a.w*4:0; for(let c=0;c<3;c++) o[(y*W+x)*4+c]=(a.px[i+c]+a.px[i+r+c]+a.px[i+d+c]+a.px[i+d+r+c])/4; }
    l.push({px:o,w:w=W,h:h=H}); } return l; }
// 가운데 (x,y), 한 변 s, 기울기 a인 네모를 n×n으로 읽는다. 값은 0~1에 k를 곱하고 b를 더한 것, 사진 밖은 검정
function crop(pyr,x,y,s,a,n,k=1,b=0){ const o=new Float32Array(n*n*3), W0=pyr[0].w, H0=pyr[0].h, lv=clamp(0,Math.floor(Math.log2(Math.max(1,s/n))),pyr.length-1), {px,w,h}=pyr[lv], fx=w/W0, fy=h/H0, c=Math.cos(a), t=Math.sin(a);
  for(let j=0,i=0;j<n;j++) for(let q=0;q<n;q++,i+=3){ const u=((q+.5)/n-.5)*s, v=((j+.5)/n-.5)*s, X=(x+c*u-t*v)*fx-.5, Y=(y+t*u+c*v)*fy-.5, x0=Math.floor(X), y0=Math.floor(Y), f=X-x0, g=Y-y0;
    for(let e=0;e<3;e++){ let r=0; if(X>-1&&Y>-1&&X<w&&Y<h){ const at=(p,q)=>px[(clamp(0,q,h-1)*w+clamp(0,p,w-1))*4+e]; r=((at(x0,y0)*(1-f)+at(x0+1,y0)*f)*(1-g)+(at(x0,y0+1)*(1-f)+at(x0+1,y0+1)*f)*g)/255; } o[i+e]=r*k+b; } }
  return o; }
const run=(name,x,n)=>photoAI.run(name,{x:{data:x,dims:[1,n,n,3]}});

const LAYERS=['face','body','hair','cloth']; // 네모마다 찾은 자리 그림
const ANCHORS=[]; for(const [g,n] of [[16,2],[8,6]]) for(let y=0;y<g;y++) for(let x=0;x<g;x++) for(let i=0;i<n;i++) ANCHORS.push([(x+.5)/g,(y+.5)/g]);
// 네모 하나에서 얼굴을 찾는다. 모델은 네모의 1/6보다 작은 얼굴을 놓치므로, scan이 사진을 나눠 여러 번 부른다
// t: 네모를 돌린 각도. 모델은 많이 기운 얼굴을 놓친다. e, o, m: 두 눈의 가운데, 코, 입. a, b: 얼굴의 기울기를 두 눈으로 잰 것과 눈에서 입으로 잰 것
async function detect(pyr,x,y,s,out,t=0,least=.55){ const {box,score}=await run('face',crop(pyr,x,y,s,t,128,2,-1),128), b=box.data, c=Math.cos(t), n=Math.sin(t);
  for(let i=0;i<896;i++){ const p=sig(score.data[i]); if(p<least) continue; const j=i*16, at=q=>{ const u=(b[j+q]/128+ANCHORS[i][0]-.5)*s, v=(b[j+q+1]/128+ANCHORS[i][1]-.5)*s; return [x+c*u-n*v,y+n*u+c*v]; }, [X,Y]=at(0), l=at(4), r=at(6), m=at(10), e=[(l[0]+r[0])/2,(l[1]+r[1])/2];
    out.push({p,x:X,y:Y,s:Math.max(b[j+2],b[j+3])/128*s,a:Math.atan2(r[1]-l[1],r[0]-l[0]),b:Math.atan2(e[0]-m[0],m[1]-e[1]),t,e,o:at(8),m}); } }
// 사진을 긴 변의 1/n인 네모로 나눠 찾는다. step: 네모를 옮기는 거리(네모의 크기가 1)
async function scan(pyr,n,step,out,t,least){ const {w,h}=pyr[0], s=Math.max(w,h)/n, st=s*step, nx=Math.max(1,Math.ceil((w-s)/st-.01)+1), ny=Math.max(1,Math.ceil((h-s)/st-.01)+1);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) await detect(pyr,nx>1?s/2+(w-s)*i/(nx-1):w/2,ny>1?s/2+(h-s)*j/(ny-1):h/2,s,out,t,least); }
// 같은 얼굴을 여러 번 찾은 것 가운데 가장 확실한 것만 남긴다
const best=found=>{ const pick=[]; for(const f of found.sort((a,b)=>b.p-a.p)) if(!pick.some(g=>same(f,g))) pick.push(f); return pick; };
const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<Math.max(a.s,b.s)*.45;
// 점 478개를 두 번 찾는다. 두 번째는 첫 결과로 네모를 다시 맞춰서 더 정확하다. least: 모델이 얼굴이라고 보는 정도(시그모이드 전이라 0이 반반이다)가 이보다 낮으면 null
async function landmarks(pyr,f,least=0){ let {x,y,s,a}=f, sure=0; s*=1.5; let q=null;
  for(let t=0;t<2;t++){ const {points,score}=await run('landmarks',crop(pyr,x,y,s,a,256),256); sure=score.data[0]; if(sure<least) return null;
    const c=Math.cos(a), n=Math.sin(a), d=points.data; q=new Float32Array(956); for(let i=0;i<478;i++){ const u=(d[i*3]/256-.5)*s, v=(d[i*3+1]/256-.5)*s; q[i*2]=x+c*u-n*v; q[i*2+1]=y+n*u+c*v; }
    a=Math.atan2(q[263*2+1]-q[33*2+1],q[263*2]-q[33*2]); const C=Math.cos(a), S=Math.sin(a); let lo=[1e9,1e9], hi=[-1e9,-1e9];
    for(let i=0;i<468;i++){ const u=[C*q[i*2]+S*q[i*2+1],-S*q[i*2]+C*q[i*2+1]]; for(const k of [0,1]){ lo[k]=Math.min(lo[k],u[k]); hi[k]=Math.max(hi[k],u[k]); } }
    const u=(lo[0]+hi[0])/2, v=(lo[1]+hi[1])/2; x=C*u-S*v; y=S*u+C*v; s=Math.max(hi[0]-lo[0],hi[1]-lo[1])*1.5; f={...f,x,y,a,s:s/1.5}; }
  return {...f,q,sure}; }
const SURE=.72; // 더 찾을 얼굴은 얼굴 자리 모델이 이만큼 확실하다고 본 것만. 낮추면 손이나 무늬를 얼굴로 잘못 고른다
const OFF=.15; // settle이 봐주는 거리(얼굴 크기가 1). 바로 찾은 얼굴들은 모두 이 안에 든다
// 찾은 자리의 피부 그림(얼굴 크기의 2.6배)에서 가운데가 얼굴 피부로 보이는 정도(0~1). 손, 발, 바퀴, 무늬를 얼굴로 잘못 고른 것을 거른다
// 아주 작은 얼굴은 피부 모델도 놓치므로, 두 모델 가운데 하나가 아주 확실하다고 보면 이것을 묻지 않는다(사람 없는 사진 165장에서 정한 값)
function skinny({n,face}){ let t=0,k=0; for(let j=0;j<n;j++) for(let i=0;i<n;i++) if(Math.hypot(i+.5-n/2,j+.5-n/2)<n*.15){ t+=face[j*n+i]; k++; } return t/k/255; }
// 옆얼굴, 고개 숙인 얼굴, 가린 얼굴은 두 눈으로 잰 기울기가 틀려서 점이 엉뚱한 곳에 붙고, 점 모델도 얼굴이 아니라고 본다
// 기울기와 크기를 바꿔 가며 맞춰 보고, 눈과 코와 입이 얼굴 자리 모델이 짚은 곳에 가장 가까운 것을 고른다. 다 어긋나면 null
async function settle(pyr,f){ let top=null;
  for(const [a,k] of [[f.a,1],[f.b,1],[f.t,1],[f.a,1.33],[f.b,1.33],[f.t,1.33]]){ const g=await landmarks(pyr,{...f,a,s:f.s*k},-1e9), d=[[[33,133,263,362],f.e],[[1],f.o],[[13,14],f.m]].reduce((t,[l,[x,y]])=>{ const c=sum(g.q,l); return t+Math.hypot(c[0]-x,c[1]-y); },0)/3/f.s, v=g.sure-d*40;
    if(d<OFF&&!(top?.v>=v)) top={...g,v}; if(d<OFF&&g.sure>0) break; }
  return top; }
// 네모 하나의 피부: 칸마다 얼굴 피부, 몸 피부, 머리카락, 옷일 확률(0~255). fine이면 머리카락과 옷의 가장자리를 사진의 밝기에 맞춰 다듬는다
async function skin(pyr,x,y,s,a,fine=true){ const n=256, x0=crop(pyr,x,y,s,a,n), hue=new Float32Array(n*n*2); for(let i=0;i<n*n;i++){ const t=x0[i*3]+x0[i*3+1]+x0[i*3+2]+.02; hue[i*2]=x0[i*3]/t; hue[i*2+1]=x0[i*3+1]/t; }
  const {y:{data:d}}=await run('skin',x0,n), face=new Uint8Array(n*n), body=new Uint8Array(n*n), hair=new Uint8Array(n*n), cloth=new Uint8Array(n*n);
  for(let i=0;i<n*n;i++){ let m=-1e9, t=0; for(let c=0;c<6;c++) m=Math.max(m,d[i*6+c]); for(let c=0;c<6;c++) t+=Math.exp(d[i*6+c]-m); hair[i]=Math.exp(d[i*6+1]-m)/t*255; cloth[i]=Math.exp(d[i*6+4]-m)/t*255; body[i]=Math.exp(d[i*6+2]-m)/t*255; face[i]=Math.exp(d[i*6+3]-m)/t*255; }
  if(!fine) return {x,y,s,a,n,face,body,hair,cloth,hn:n,hue};
  const N=512, c=crop(pyr,x,y,s,a,N), g=new Float32Array(N*N); for(let i=0;i<N*N;i++) g[i]=c[i*3]*.3+c[i*3+1]*.59+c[i*3+2]*.11; return {x,y,s,a,n,face,body,hair:refine(hair,n,g,N),cloth:refine(cloth,n,g,N),hn:N,hue}; }
// n×n 자리 그림을 N×N으로 키우면서, 밝기 g가 바뀌는 곳에 경계를 맞춘다(guided filter)
function refine(m,n,g,N){ const p=new Float32Array(N*N), r=7, mul=(a,b)=>a.map((v,i)=>v*b[i]); for(let y=0,i=0;y<N;y++) for(let x=0;x<N;x++,i++) p[i]=tap(m,n,(x+.5)/N,(y+.5)/N)/255;
  const mg=blur(g,N,N,r), mp=blur(p,N,N,r), gp=blur(mul(g,p),N,N,r), gg=blur(mul(g,g),N,N,r), a=new Float32Array(N*N), b=new Float32Array(N*N); for(let i=0;i<a.length;i++){ a[i]=(gp[i]-mg[i]*mp[i])/(gg[i]-mg[i]*mg[i]+.0008); b[i]=mp[i]-a[i]*mg[i]; }
  const A=blur(a,N,N,r), B=blur(b,N,N,r); return Uint8Array.from(p,(_,i)=>clamp(0,A[i]*g[i]+B[i],1)*255); }
const tap=(m,n,p,q)=>{ const x=clamp(0,p*n-.5,n-1.001), y=clamp(0,q*n-.5,n-1.001), i=x|0, j=y|0, f=x-i, l=y-j, o=j*n+i; return (m[o]*(1-f)+m[o+1]*f)*(1-l)+(m[o+n]*(1-f)+m[o+n+1]*f)*l; };
// 몸의 점 33개. 네모를 어림잡아 넣으면, 모델이 알려 주는 엉덩이 가운데와 몸을 두르는 원으로 네모를 두 번 고친다. 확실하지 않으면 null
async function pose(pyr,x,y,s,a){ let q=null;
  for(let t=0;t<3;t++){ const {points,score}=await run('pose',crop(pyr,x,y,s,a,256),256); if(score.data[0]<(t?.6:.2)) return null; const d=points.data, c=Math.cos(a), n=Math.sin(a), at=i=>{ const u=(d[i*5]/256-.5)*s, v=(d[i*5+1]/256-.5)*s; return [x+c*u-n*v,y+n*u+c*v]; };
    q=Array.from({length:33},(_,i)=>[...at(i),sig(d[i*5+3])]); const h=at(33), e=at(34); x=h[0]; y=h[1]; s=2.5*Math.hypot(e[0]-x,e[1]-y); a=Math.atan2(e[0]-x,y-e[1]); if(!(s>20)) return null; }
  return q; }
// 얼굴의 피부색과 색이 아주 다른 곳(파란 옷 등. 더 붉은 쪽은 살이 접힌 곳일 수 있어 봐준다)은 몸 피부로 잘못 고른 것이므로 뺀다
function gate(segs){ const ref=segs.slice(1).map(s=>{ let a=0,b=0,k=0; for(let i=0;i<s.face.length;i++) if(s.face[i]>200){ a+=s.hue[i*2]; b+=s.hue[i*2+1]; k++; } return k>50&&[a/k,b/k]; }).filter(Boolean);
  for(const s of segs){ if(ref.length) for(let i=0;i<s.body.length;i++) if(s.body[i]){ const d=Math.min(...ref.map(r=>{ const a=s.hue[i*2]-r[0], b=s.hue[i*2+1]-r[1]; return Math.hypot(a>0?a*.4:a,b*.5); })); s.body[i]*=1-clamp(0,(d-.09)/.05,1); } }
  // 피부의 붉은 정도: 빨강과 파랑의 차이를 밝기로 나눈 것. 얼굴이 없으면 몸 피부에서 잰다
  let l=ref; if(!l.length){ const s=segs[0]; let a=0,b=0,k=0; for(let i=0;i<s.body.length;i++) if(s.body[i]>200){ a+=s.hue[i*2]; b+=s.hue[i*2+1]; k++; } l=k?[[a/k,b/k]]:[]; }
  for(const s of segs) delete s.hue; return l.length?Math.min(...l.map(([r,g])=>r-(1-r-g))):0; }

/* 찾은 것을 사진 위의 세기 그림으로 바꾼다 */
const sum=(p,l)=>{ let x=0,y=0; for(const i of l){ x+=p[i*2]; y+=p[i*2+1]; } return [x/l.length,y/l.length]; };
const width=(p,w,h)=>{ const d=(a,b)=>Math.hypot((p[a*2]-p[b*2])*w,(p[a*2+1]-p[b*2+1])*h); return Math.max(d(234,454),d(10,152)*.72); }; // 옆얼굴은 길이로 잰다
// 손으로 맞춘 자리: 옮긴 거리(원본 0~1), 배율, 돌린 각도
function moved(p,fix,w,h){ if(!fix) return p; const [dx,dy,k,a]=fix, [cx,cy]=sum(p,[10,152,234,454]), c=Math.cos(a)*k, s=Math.sin(a)*k, o=new Float32Array(p.length);
  for(let i=0;i<p.length;i+=2){ const u=(p[i]-cx)*w, v=(p[i+1]-cy)*h; o[i]=cx+dx+(c*u-s*v)/w; o[i+1]=cy+dy+(s*u+c*v)/h; } return o; }
function blur(a,w,h,r){ if(r<1) return a; const t=new Float32Array(a.length), k=2*r+1; let s=a;
  for(let n=0;n<2;n++){ for(let y=0;y<h;y++){ let v=0; for(let x=-r;x<=r;x++) v+=x>=0&&x<w?s[y*w+x]:0; for(let x=0;x<w;x++){ t[y*w+x]=v/k; v+=(x+r+1<w?s[y*w+x+r+1]:0)-(x-r>=0?s[y*w+x-r]:0); } }
    const o=new Float32Array(a.length); for(let x=0;x<w;x++){ let v=0; for(let y=-r;y<=r;y++) v+=y>=0&&y<h?t[y*w+x]:0; for(let y=0;y<h;y++){ o[y*w+x]=v/k; v+=(y+r+1<h?t[(y+r+1)*w+x]:0)-(y-r>=0?t[(y-r)*w+x]:0); } } s=o; }
  return s; }
// 머리선을 채울 선(점 다섯 개). hl: 점마다 옮긴 거리(얼굴 너비가 1, 얼굴의 오른쪽과 위쪽). up은 얼굴의 위쪽
const upOf=(p,W,H)=>{ const x=(p[20]-p[152*2])*W, y=(p[21]-p[152*2+1])*H, l=Math.hypot(x,y)||1; return [x/l,y/l]; };
function hairline(p,F,W,H,hl){ const [ux,uy]=upOf(p,W,H); return HAIRLINE.map((i,k)=>{ const [a,b]=hl?.[k]||[0,0]; return [p[i*2]+(-uy*a+ux*b)*F/W,p[i*2+1]+(ux*a+uy*b)*F/H]; }); }
function smooth(l){ const o=[]; for(let i=0;i<l.length-1;i++){ const a=l[Math.max(0,i-1)], b=l[i], c=l[i+1], d=l[Math.min(l.length-1,i+2)]; for(let k=0;k<8;k++){ const t=k/8; o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t))); } } o.push(l.at(-1)); return o; }
// 선 위쪽으로 얼굴 너비의 절반까지. 옆머리와 이어지게 위로 갈수록 벌어진다
function fillArea(p,F,W,H,hl){ const l=smooth(hairline(p,F,W,H,hl)), [ux,uy]=upOf(p,W,H); return [...l,...l.map(([x,y],i)=>{ const a=(i/(l.length-1)-.5)*.5; return [x+(ux*.5-uy*a)*F/W,y+(uy*.5+ux*a)*F/H]; }).reverse()]; }
// 얼굴 하나에서 이목구비(보정하지 않을 곳), 눈 밑, 미간을 그린다. 돌려주는 값은 그림 안의 네모와 0~1 세기
// more: 눈, 입, 수염, 화장의 자리(MORE)까지 그린다
function parts(p,F,W,H,more,line5){ let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<p.length;i+=2){ x0=Math.min(x0,p[i]*W); x1=Math.max(x1,p[i]*W); y0=Math.min(y0,p[i+1]*H); y1=Math.max(y1,p[i+1]*H); }
  const m=Math.ceil(F*(line5?.55:.12)); x0=clamp(0,Math.floor(x0)-m,W); y0=clamp(0,Math.floor(y0)-m,H); x1=clamp(0,Math.ceil(x1)+m,W); y1=clamp(0,Math.ceil(y1)+m,H); const w=x1-x0, h=y1-y0; if(w<2||h<2) return null;
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const c=cv.getContext('2d',{willReadFrequently:true}); c.lineJoin=c.lineCap='round';
  const draw=(f,soft)=>{ c.fillStyle='#000'; c.fillRect(0,0,w,h); c.fillStyle=c.strokeStyle='#fff'; f(); const d=c.getImageData(0,0,w,h).data, o=new Float32Array(w*h); for(let i=0;i<o.length;i++) o[i]=d[i*4]/255; return blur(o,w,h,Math.round(F*soft)); };
  const poly=(l,grow)=>{ c.beginPath(); l.forEach((i,j)=>{ const [x,y]=typeof i==='number'?[p[i*2],p[i*2+1]]:i; j?c.lineTo(x*W-x0,y*H-y0):c.moveTo(x*W-x0,y*H-y0); }); c.closePath(); c.fill(); if(grow){ c.lineWidth=F*grow*2; c.stroke(); } };
  const off=draw(()=>{ EYES.forEach(e=>poly(e,.028)); BROWS.forEach(b=>poly(b,.016)); poly(LIPS,.014); NOSTRILS.forEach(n=>poly(n,.004)); },.009);
  const under=draw(()=>UNDER.forEach(([a,b],k)=>{ const [ex,ey]=sum(p,EYES[k]); poly([...a,...b.map(i=>[p[i*2]+(p[i*2]-ex)*.22,p[i*2+1]+(p[i*2+1]-ey)*.22])]); }),.022), gl=draw(()=>poly(GLABELLA),.022);
  const o={x0,y0,w,h,off,under,gl}; if(!more) return o;
  const line=(l,wide)=>{ c.beginPath(); l.forEach((i,j)=>c[j?'lineTo':'moveTo'](p[i*2]*W-x0,p[i*2+1]*H-y0)); c.lineWidth=F*wide; c.stroke(); }, a=Math.atan2((p[263*2+1]-p[33*2+1])*H,(p[263*2]-p[33*2])*W);
  const oval=(l,rx,ry)=>{ const [x,y]=sum(p,l); c.beginPath(); c.ellipse(x*W-x0,y*H-y0,F*rx,F*ry,a,0,7); c.fill(); }, cut=(m,by)=>m.map((v,i)=>v*(1-by[i])), both=(m,by)=>m.map((v,i)=>v*by[i]);
  const eye=draw(()=>EYES.forEach(e=>poly(e)),.004), iris=draw(()=>IRIS.forEach(([m,r])=>{ const [x,y]=[p[m*2]*W-x0,p[m*2+1]*H-y0], d=r.reduce((t,i)=>t+Math.hypot(p[i*2]*W-x0-x,p[i*2+1]*H-y0-y),0)/4; c.beginPath(); c.arc(x,y,d,0,7); c.fill(); }),.004), inner=draw(()=>poly(MOUTH),.004), lips=draw(()=>poly(LIPS),.006), face=draw(()=>poly(OVAL),.02), brow=draw(()=>BROWS.forEach(b=>poly(b)),.009);
  o.face=face; o.more=[[cut(eye,iris),both(iris,eye),brow,inner],[draw(()=>poly(FOREHEAD),.03),cut(draw(()=>poly(BEARD),.035),lips),null,null],
    [cut(lips,inner),draw(()=>CHEEK.forEach(l=>oval(l,.15,.1)),.05),cut(draw(()=>LIDS.forEach(([u,b])=>poly([...u,...[...b].reverse()])),.022),eye),draw(()=>LIDS.forEach(([u])=>line(u.slice(0,-1),.013)),.003)],
    [both(draw(()=>JAW.forEach(l=>line(l,.12)),.045),face),draw(()=>{ line(NOSE,.03); BONE.forEach(l=>oval(l,.085,.035)); },.022),line5&&draw(()=>poly(fillArea(p,F,W,H,line5)),.02),null]];
  return o; }

self.PhotojamPerson={
  EYES,LIPS,BROWS,moved,sum,width,hairline,smooth,upOf,
  // 사진에서 사람을 찾는다. {faces:[점 478개(원본 0~1)], segs, map, body}. rot: 지금 사진을 돌린 횟수(눕혀 찍은 사진은 돌린 뒤에야 얼굴이 바로 선다)
  async find(E,zero,rot=0){
    const P={...zero,masks:[],person:null,crop:FULL,rot}, o=E.outSize(P), k=Math.min(1,1800/Math.max(o.w,o.h)), w=Math.max(1,Math.round(o.w*k)), h=Math.max(1,Math.round(o.h*k)), pyr=pyramid(E.read(P,w,h),w,h), L=Math.max(w,h);
    const found=[], faces=[], missed=[], big=(a,b)=>b.s-a.s; for(const n of [1,2,4]) await scan(pyr,n,.5,found);
    for(const f of best(found).slice(0,40)){ const g=await landmarks(pyr,f); if(!g) missed.push(f); else if(!faces.some(e=>same(e,g))) faces.push(g); }
    // 바로 찾지 못한 얼굴: 옆얼굴 등, 작은 얼굴, 누운 얼굴. 손으로 맞춘 자리(fix)가 얼굴의 번호를 쓰므로, 더 찾은 얼굴은 늘 뒤에 둔다
    await scan(pyr,6,.7,missed,0,SURE); for(const t of [1,-1,2]) for(const n of [1,2]) await scan(pyr,n,.5,missed,t*Math.PI/2,SURE);
    const more=[]; for(const f of best(missed.filter(f=>f.p>=SURE)).slice(0,24)){ if([...faces,...more].some(e=>same(e,f))) continue; const g=await settle(pyr,f); if(!g||[...faces,...more].some(e=>same(e,g))) continue; g.seg=await skin(pyr,g.x,g.y,g.s*2.6,g.a,faces.length+more.length<3); if(!f.t&&(f.p>.9||g.sure>6)||skinny(g.seg)>.5) more.push(g); }
    faces.sort(big).push(...more.sort(big)); faces.length=Math.min(faces.length,16);
    const segs=[await skin(pyr,w/2,h/2,L,0)], near=[]; for(const [i,f] of faces.entries()) near.push(f.seg||await skin(pyr,f.x,f.y,f.s*2.6,f.a,i<3));
    // 몸: 얼굴마다 그 아래를 보고, 얼굴이 없으면 사람으로 보이는 곳을 두르는 네모에서 찾는다
    const bodies=[], tries=faces.slice(0,6).map(f=>[f.x-Math.sin(f.a)*f.s*2,f.y+Math.cos(f.a)*f.s*2,f.s*8,f.a,f]); if(!tries.length){ const {n,hair,body,cloth,hn}=segs[0], x=[1e9,-1e9], y=[1e9,-1e9]; for(let j=0;j<n;j++) for(let i=0;i<n;i++){ const p=(i+.5)/n, q=(j+.5)/n; if(Math.max(tap(hair,hn,p,q),tap(cloth,hn,p,q),body[j*n+i])>150){ x[0]=Math.min(x[0],p); x[1]=Math.max(x[1],p); y[0]=Math.min(y[0],q); y[1]=Math.max(y[1],q); } }
      if(x[1]-x[0]>.04) tries.push([w/2+((x[0]+x[1])/2-.5)*L,h/2+((y[0]+y[1])/2-.5)*L,Math.max(x[1]-x[0],y[1]-y[0])*L*1.25,0]); }
    try{ for(const [x,y,s,a,f] of tries){ const q=await pose(pyr,x,y,s,a); if(!q||f&&Math.hypot(q[0][0]-f.x,q[0][1]-f.y)>f.s*.8||bodies.some(b=>Math.hypot(b[0][0]-q[0][0],b[0][1]-q[0][1])<s*.05)) continue; bodies.push(q); } }catch(e){ console.error(e); } // 몸을 찾지 못해도 얼굴은 보정할 수 있다
    // 가장 큰 사람의 몸은 한 번 더 자세히 본다
    if(bodies[0]){ const l=bodies[0].filter(p=>p[2]>.5&&p[0]>0&&p[1]>0&&p[0]<w&&p[1]<h), xs=l.map(p=>p[0]), ys=l.map(p=>p[1]), s=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))*1.35; if(l.length>8&&s<L*.8) segs.push(await skin(pyr,(Math.max(...xs)+Math.min(...xs))/2,(Math.max(...ys)+Math.min(...ys))/2,s,0)); }
    segs.push(...near); const hue=gate(segs);
    // 원본 0~1에서 읽은 그림의 픽셀로 가는 식
    const at=(u,v)=>{ const [x,y]=E.fromSrc(P,u,v,FULL); return [x*w,y*h]; }, a=at(0,0), b=at(1,0), c=at(0,1), map=[b[0]-a[0],c[0]-a[0],a[0],b[1]-a[1],c[1]-a[1],a[1]];
    const out=faces.map(f=>{ const p=new Float32Array(956); for(let i=0;i<478;i++){ const [u,v]=E.toSrc(P,f.q[i*2]/w,f.q[i*2+1]/h,FULL); p[i*2]=u; p[i*2+1]=v; } return p; });
    const poses=bodies.map(b=>b.map(([x,y,v])=>[...E.toSrc(P,x/w,y/h,FULL),v]));
    const r={faces:out,poses,segs,map,rot,hue,w:E.w,h:E.h}; r.body=this.plane(r).body; return r;
  },
  run, crop,
  // 찾은 결과를 기억해 두었다가 그 사진을 다시 열거나 내보낼 때 쓴다. 찾는 방법을 바꾸면 이름표의 숫자를 올린다
  // 지우개로 더 지우거나 돌린 뒤에도 그대로 쓴다. 보정 화면도 다시 찾기를 누르기 전에는 처음 찾은 자리를 쓰기 때문이다. 얼굴이 하나도 없던 사진만, 돌렸으면 다시 찾는다
  tag:(name,size,E)=>[name,size,E.w+'x'+E.h,'p2'].join('|'),
  async pack(r,sig){ const all=[], segs=r.segs.map(s=>{ const o={...s}; for(const k of LAYERS) if(s[k]){ all.push(s[k]); o[k]=s[k].length; } return o; });
    return {sig,r:{...r,segs},blob:await new Response(new Blob(all).stream().pipeThrough(new CompressionStream('gzip'))).blob()}; },
  async unpack(old,sig,rot=0){ if(old?.sig!==sig||!old.r.faces.length&&old.r.rot!==rot) return null;
    const d=new Uint8Array(await new Response(old.blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); let at=0; const segs=old.r.segs.map(s=>{ const o={...s}; for(const k of LAYERS) if(s[k]) o[k]=d.subarray(at,at+=s[k]); return o; }); return at===d.length?{...old.r,segs}:null; },
  // 얼굴 자리와 점만 찾는다(사람별로 사진 찾기). px: RGBA, small: 이보다 작은 얼굴은 뺀다
  async look(px,w,h,small){ const pyr=pyramid(px,w,h), L=Math.max(w,h), found=[], pick=[], faces=[];
    for(const n of [1,2,4]){ const s=L/n, nx=Math.max(1,Math.ceil((w-s)/(s*.75)-.01)+1), ny=Math.max(1,Math.ceil((h-s)/(s*.75)-.01)+1); if(s*.7<small) break;
      for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) await detect(pyr,nx>1?s/2+(w-s)*i/(nx-1):w/2,ny>1?s/2+(h-s)*j/(ny-1):h/2,s,found); }
    for(const f of found.sort((a,b)=>b.p-a.p)) if(f.s>=small&&!pick.some(g=>same(f,g))) pick.push(f);
    for(const f of pick.slice(0,40)){ const g=await landmarks(pyr,f,.5); if(g&&g.s>=small&&!faces.some(e=>same(e,g))) faces.push(g); }
    return {pyr,faces}; },
  // 세기 그림을 만든다: at(w×h, 얼굴 피부·몸 피부·눈 밑·미간), size(얼굴 너비). fix: 얼굴마다 손으로 맞춘 자리
  // more면 at 뒤에 네 장이 이어진다. 1: 흰자·눈동자·눈썹·입안  2: 이마·수염·머리카락·옷  3: 입술·볼·눈두덩·아이라인  4: 음영·하이라이트·머리선(hl이 있으면 가장 큰 얼굴에만)
  plane(r,fix={},more=false,hl=null){
    const k=Math.min(1,1536/Math.max(r.w,r.h)), W=Math.max(1,Math.round(r.w*k)), H=Math.max(1,Math.round(r.h*k)), at=new Uint8Array(W*H*4*(more?5:1)), [A,B,C,D,G,I]=r.map;
    const faces=r.faces.map((p,i)=>{ const q=moved(p,fix[i],r.w,r.h), [x,y]=sum(q,[10,152,234,454]); return {p:q,x:x*W,y:y*H,F:width(q,W,H)}; });
    const face=new Float32Array(W*H), body=new Float32Array(W*H), hair=more&&new Float32Array(W*H), cloth=more&&new Float32Array(W*H);
    r.segs.forEach((s,n)=>{ const c=Math.cos(s.a), t=Math.sin(s.a), N=s.n; let x0=0,y0=0,x1=W,y1=H;
      if(n){ const xs=[], ys=[], e=A*G-B*D; for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){ const X=s.x+(c*u-t*v)*s.s/2-C, Y=s.y+(t*u+c*v)*s.s/2-I; xs.push((G*X-B*Y)/e*W); ys.push((A*Y-D*X)/e*H); }
        x0=clamp(0,Math.floor(Math.min(...xs)),W); x1=clamp(0,Math.ceil(Math.max(...xs)),W); y0=clamp(0,Math.floor(Math.min(...ys)),H); y1=clamp(0,Math.ceil(Math.max(...ys)),H); }
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){ const u=(x+.5)/W, v=(y+.5)/H, X=A*u+B*v+C-s.x, Y=D*u+G*v+I-s.y, p=(c*X+t*Y)/s.s+.5, q=(-t*X+c*Y)/s.s+.5; if(p<0||q<0||p>1||q>1) continue;
        const g=n?clamp(0,Math.min(p,q,1-p,1-q)/.12,1):1; if(!g) continue; const px=clamp(0,p*N-.5,N-1.001), py=clamp(0,q*N-.5,N-1.001), i=px|0, j=py|0, f=px-i, l=py-j, o=j*N+i, w0=(1-f)*(1-l), w1=f*(1-l), w2=(1-f)*l, w3=f*l, z=y*W+x;
        const rd=m=>(m[o]*w0+m[o+1]*w1+m[o+N]*w2+m[o+N+1]*w3)/255; face[z]+=(rd(s.face)-face[z])*g; body[z]+=(rd(s.body)-body[z])*g; if(hair&&s.hair){ const hn=s.hn||N; hair[z]+=(tap(s.hair,hn,p,q)/255-hair[z])*g; if(s.cloth) cloth[z]+=(tap(s.cloth,hn,p,q)/255-cloth[z])*g; } } });
    // 점을 찾지 못한 얼굴은 눈과 입의 자리를 모르므로 건드리지 않는다
    let area=0; const edge=v=>{ v=clamp(0,(v-.35)/.5,1); return v*v*(3-2*v); };
    for(let y=0,i=0;y<H;y++) for(let x=0;x<W;x++,i++){ let f=edge(face[i]), b=edge(body[i]); if(f){ let m=0; for(const e of faces) m=Math.max(m,1-clamp(0,(Math.hypot(x-e.x,y-e.y)/e.F-1)/.15,1)); f*=m; } at[i*4]=f*255; at[i*4+1]=b*255; if(b>.5) area++; }
    if(hair) for(let i=0;i<W*H;i++) { at[(W*H*2+i)*4+2]=edge(hair[i])*255; at[(W*H*2+i)*4+3]=edge(cloth[i])*255; }
    for(const e of faces){ const o=parts(e.p,e.F,W,H,more,more&&hl&&e===faces[0]?hl:null); if(!o) continue; for(let y=0;y<o.h;y++) for(let x=0;x<o.w;x++){ const i=y*o.w+x, z=((y+o.y0)*W+x+o.x0)*4, keep=1-o.off[i];
        at[z]*=keep; at[z+1]*=keep; at[z+2]=Math.max(at[z+2],o.under[i]*keep*255); at[z+3]=Math.max(at[z+3],o.gl[i]*keep*255); }
      if(o.face) for(let y=0;y<o.h;y++) for(let x=0;x<o.w;x++) at[(W*H*2+(y+o.y0)*W+x+o.x0)*4+3]*=1-o.face[y*o.w+x]; // 얼굴 안은 옷일 수 없다
      // 볼, 음영, 하이라이트, 이마, 수염은 얼굴 피부로 찾은 곳에만 준다. 머리카락이나 손이 가린 곳에 칠하지 않는다
      o.more?.forEach((l,n)=>l.forEach((m,ch)=>{ if(!m) return; const on=n===3&&ch<3||n===1||n===2&&ch===1; for(let y=0;y<o.h;y++) for(let x=0;x<o.w;x++){ const v=m[y*o.w+x]; if(v<.004) continue; const q=(y+o.y0)*W+x+o.x0, z=(W*H*(n+1)+q)*4+ch; at[z]=Math.max(at[z],v*(on?edge(face[q]):1)*255); } })); }
    // 자리마다 가장 가까운 얼굴의 너비. 얼굴이 없으면 몸 피부의 넓이로 어림한다
    const sw=64, sh=64, size=new Float32Array(sw*sh), guess=clamp(W*.04,Math.sqrt(area)*.6,W*.3);
    for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ let F=guess, m=1e9; for(const e of faces){ const d=Math.hypot((x+.5)/sw*W-e.x,(y+.5)/sh*H-e.y)/e.F; if(d<m){ m=d; F=e.F; } } size[y*sw+x]=Math.log2(Math.max(2,F*r.w/W))/16; }
    return {at,w:W,h:H,size,sw,sh,hue:r.hue,body:area/(W*H)>.0008,faces:faces.map(e=>e.p),eyes:EYES,poses:r.poses||[],up:faces[0]&&(u=>[u[0]*faces[0].F/W,u[1]*faces[0].F/H])(upOf(faces[0].p,W,H))};
  },
};
}

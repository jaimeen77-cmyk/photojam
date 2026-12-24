// 파노라마: 겹치게 찍은 사진들을 한 자리에서 돌아가며 찍은 것으로 보고 이어 붙인다. combine-worker.js가 부른다.
//   solvePano(작은 사진들): 겹치는 짝을 찾고, 사진마다 카메라가 향한 방향과 화각을 구한다
//   layout: 펼치는 모양과 결과의 크기. seams: 밝기를 맞추고 이음매를 정한다. warp: 원본 크기의 사진을 제자리에 더한다
// 논문을 보고 새로 쓴 코드다: Brown·Lowe, Automatic Panoramic Image Stitching (2007), Gracias 등의 워터셰드 이음매 (2009), Burt·Adelson의 다중 대역 합성 (1983)
{
const A=self.PhotoAlign;
const mul=(a,b)=>{ const o=new Float64Array(9); for(let i=0;i<3;i++) for(let j=0;j<3;j++) o[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]; return o; };
const flipT=a=>Float64Array.of(a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>{ const n=Math.hypot(...a)||1; return a.map(v=>v/n); };
const turn=(x,y,z)=>{ const t=Math.hypot(x,y,z); if(t<1e-12) return Float64Array.of(1,-z,y,z,1,-x,-y,x,1); const [a,b,c]=[x/t,y/t,z/t], s=Math.sin(t), k=Math.cos(t), m=1-k; return Float64Array.of(k+a*a*m,a*b*m-c*s,a*c*m+b*s,a*b*m+c*s,k+b*b*m,b*c*m-a*s,a*c*m-b*s,b*c*m+a*s,k+c*c*m); };
// 대칭 행렬의 고유벡터 (야코비). 값이 작은 것부터 [값,벡터]
function eigen(M,n){ M=Float64Array.from(M); const V=new Float64Array(n*n); for(let i=0;i<n;i++) V[i*n+i]=1;
  for(let s=0;s<60;s++){ let z=0; for(let p=0;p<n;p++) for(let q=p+1;q<n;q++){ const m=M[p*n+q]; z+=m*m; if(Math.abs(m)<1e-15) continue; const t=(M[q*n+q]-M[p*n+p])/(2*m), u=Math.sign(t||1)/(Math.abs(t)+Math.sqrt(t*t+1)), c=1/Math.sqrt(u*u+1), d=u*c;
      for(let k=0;k<n;k++){ const a=M[k*n+p], b=M[k*n+q]; M[k*n+p]=c*a-d*b; M[k*n+q]=d*a+c*b; } for(let k=0;k<n;k++){ const a=M[p*n+k], b=M[q*n+k]; M[p*n+k]=c*a-d*b; M[q*n+k]=d*a+c*b; }
      for(let k=0;k<n;k++){ const a=V[k*n+p], b=V[k*n+q]; V[k*n+p]=c*a-d*b; V[k*n+q]=d*a+c*b; } } if(z<1e-24) break; }
  return Array.from({length:n},(_,i)=>[M[i*n+i],Array.from({length:n},(_,k)=>V[k*n+i])]).sort((a,b)=>a[0]-b[0]); }
// q=R·p에 가장 가까운 회전 (Horn의 사원수). S는 Σ p·qᵀ
function turnOf(S){ const [a,b,c,d,e,f,g,h,i]=S, [w,x,y,z]=eigen([a+e+i,f-h,g-c,b-d,f-h,a-e-i,b+d,g+c,g-c,b+d,e-a-i,f+h,b-d,g+c,f+h,i-a-e],4)[3][1]; return Float64Array.of(1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)); }

/* 카메라의 방향 구하기. 자리는 사진 한가운데가 0이고 긴 변의 절반이 1이다. k: 렌즈가 가장자리로 갈수록 휘는 정도 */
const straight=(x,y,k)=>{ let u=x, v=y; for(let i=0;i<4;i++){ const d=1+k*(u*u+v*v); u=x/d; v=y/d; } return [u,v]; };
// l: {w,h,d}들. 결과: {used:[번호], cams:[{R(카메라→세상), f}|null], k}. 이을 수 없으면 used가 하나 이하
function solvePano(l,step){
  const n=l.length, pts=l.map((s,i)=>{ const f=A.features(A.gray(s),n>12?900:1500); step?.((i+1)/n*.5); return f; }), links=[], half=l.map(s=>Math.max(s.w,s.h)/2); let c=0; const all=n*(n-1)/2;
  for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){ const g=A.homography(A.match(pts[i],pts[j])); if(g){ const r=A.random(i*99+j), q=g.length>150?g.map(m=>[r(),m]).sort((a,b)=>a[0]-b[0]).slice(0,150).map(m=>m[1]):g;
      links.push({i,j,n:g.length,m:q.map(m=>[(m[0]-(l[i].w-1)/2)/half[i],(m[1]-(l[i].h-1)/2)/half[i],(m[2]-(l[j].w-1)/2)/half[j],(m[3]-(l[j].h-1)/2)/half[j]])}); } step?.(.5+(++c)/all*.4); }
  // 이어진 사진이 가장 많은 묶음만 쓴다
  const own=l.map((_,i)=>i), top=i=>own[i]===i?i:own[i]=top(own[i]); for(const e of links) own[top(e.i)]=top(e.j); const size={}; for(let i=0;i<n;i++) (size[top(i)]??=[]).push(i); const used=Object.values(size).sort((a,b)=>b.length-a.length)[0], cams=l.map(()=>null); if(used.length<2) return {used:used.slice(0,1),cams,k:0};
  const L=links.filter(e=>used.includes(e.i)).sort((a,b)=>b.n-a.n);
  // 화각: 여러 값을 넣어 보고 회전만으로 가장 잘 맞는 것. 차이가 거의 없으면 흔한 화각(35mm쯤)에 가까운 것
  const ray=(x,y,f)=>unit([x,y,f]), fitted=(e,f)=>{ const S=new Float64Array(9); for(const [a,b,c,d] of e.m){ const p=ray(a,b,f), q=ray(c,d,f); for(let r=0;r<3;r++) for(let s=0;s<3;s++) S[r*3+s]+=p[r]*q[s]; } const R=turnOf(S); let v=0; for(const [a,b,c,d] of e.m){ const p=[a,b,f], z=R[6]*p[0]+R[7]*p[1]+R[8]*p[2], x=(R[0]*p[0]+R[1]*p[1]+R[2]*p[2])*f/z-c, y=(R[3]*p[0]+R[4]*p[1]+R[5]*p[2])*f/z-d; v+=Math.min(4e-4,x*x+y*y); } return {R,v:v/e.m.length}; };
  let best=null; for(let f=.5;f<14;f*=1.06){ let v=0, s=0; for(const e of L){ v+=fitted(e,f).v*e.n; s+=e.n; } v=v/s+1e-7+Math.log(f/1.95)**2*1.5e-7; if(!best||v<best.v) best={v,f}; }
  const f=best.f; for(const e of L) e.R=fitted(e,f).R; // i의 방향 → j의 방향
  const first=used.map(i=>[L.reduce((s,e)=>s+(e.i===i||e.j===i?e.n:0),0),i]).sort((a,b)=>b[0]-a[0])[0][1]; cams[first]={R:turn(0,0,0),f};
  const order=[first]; while(order.length<used.length){ const e=L.find(e=>!cams[e.i]!==!cams[e.j]); if(cams[e.i]){ cams[e.j]={R:mul(cams[e.i].R,flipT(e.R)),f}; order.push(e.j); } else { cams[e.i]={R:mul(cams[e.j].R,e.R),f}; order.push(e.i); } }
  const k=bundle(L,cams,used,f); step?.(1); level(cams,used); return {used,cams,k}; }
// 모든 짝이 한꺼번에 잘 맞도록 방향, 화각, 렌즈의 휨을 함께 고친다 (Levenberg–Marquardt). 푸는 값은 사진마다 [회전 셋, 화각], 마지막은 휨
function bundle(L,cams,used,f0){ const at=new Map(used.map((i,q)=>[i,q*4])), N=used.length*4+1; let k=0, lam=1e-3;
  const err=(a,b,k,m)=>{ const [x,y]=straight(m[0],m[1],k), p=[x/a.f,y/a.f,1], w=[0,3,6].map(r=>a.R[r]*p[0]+a.R[r+1]*p[1]+a.R[r+2]*p[2]), R=b.R, X=R[0]*w[0]+R[3]*w[1]+R[6]*w[2], Y=R[1]*w[0]+R[4]*w[1]+R[7]*w[2], Z=Math.max(1e-3,R[2]*w[0]+R[5]*w[1]+R[8]*w[2]), u=X/Z*b.f, v=Y/Z*b.f, d=1+k*(u*u+v*v); return [u*d-m[2],v*d-m[3]]; };
  const bump=(c,p,h)=>p===3?{R:c.R,f:c.f*(1+h)}:{R:mul(c.R,turn(p===0?h:0,p===1?h:0,p===2?h:0)),f:c.f}, H=.004, cost=(cs,k)=>{ let v=0; for(const e of L) for(const m of e.m){ const [x,y]=err(cs[e.i],cs[e.j],k,m), r=Math.hypot(x,y); v+=r<H?r*r:H*(2*r-H); } for(const i of used) v+=.002*Math.log(cs[i].f/f0)**2; return v+.02*k*k; };
  let now=cost(cams,0);
  for(let it=0;it<40;it++){ const M=new Float64Array(N*N), B=new Float64Array(N), h=1e-5;
    for(const e of L){ const a=cams[e.i], b=cams[e.j], ca=[0,1,2,3].map(p=>bump(a,p,h)), cb=[0,1,2,3].map(p=>bump(b,p,h)), id=[0,1,2,3].map(p=>at.get(e.i)+p).concat([0,1,2,3].map(p=>at.get(e.j)+p),N-1);
      for(const m of e.m){ const r=err(a,b,k,m), g=Math.hypot(...r), W=g<H?1:H/g, J=id.map((_,p)=>{ const q=p<4?err(ca[p],b,k,m):p<8?err(a,cb[p-4],k,m):err(a,b,k+h,m); return [(q[0]-r[0])/h,(q[1]-r[1])/h]; });
        for(let p=0;p<9;p++){ B[id[p]]-=W*(J[p][0]*r[0]+J[p][1]*r[1]); for(let q=0;q<9;q++) M[id[p]*N+id[q]]+=W*(J[p][0]*J[q][0]+J[p][1]*J[q][1]); } } }
    for(const i of used){ const p=at.get(i)+3; M[p*N+p]+=.002; B[p]-=.002*Math.log(cams[i].f/f0); } M[N*N-1]+=.02; B[N-1]-=.02*k;
    for(let p=0;p<N;p++) M[p*N+p]+=lam*M[p*N+p]+1e-9; const d=A.solve(M,B,N); if(!d) break;
    const next=cams.slice(); for(const i of used){ const p=at.get(i), c=cams[i]; next[i]={R:mul(c.R,turn(d[p],d[p+1],d[p+2])),f:c.f*Math.exp(Math.max(-.2,Math.min(.2,d[p+3])))}; } const nk=Math.max(-.2,Math.min(.2,k+d[N-1])), v=cost(next,nk);
    if(v<now){ const small=now-v<now*1e-5; for(const i of used) cams[i]=next[i]; k=nk; now=v; lam=Math.max(1e-7,lam/5); if(small) break; } else if((lam*=8)>1e6) break; }
  return k; }
// 물결치지 않게 세상의 위아래를 사진들의 위아래에 맞추고, 가운데가 앞을 보게 한다
function level(cams,used){ const M=new Float64Array(9), y=[0,0,0], z=[0,0,0]; for(const i of used){ const R=cams[i].R, X=[R[0],R[3],R[6]], Y=[R[1],R[4],R[7]]; for(let a=0;a<3;a++){ y[a]+=Y[a]; z[a]+=R[a*3+2]; for(let b=0;b<3;b++) M[a*3+b]+=(X[a]*X[b]-.02*Y[a]*Y[b])/used.length; } }
  let v=eigen(M,3)[0][1]; if(dot(v,y)<0) v=v.map(q=>-q); let f=[0,1,2].map(a=>z[a]-dot(z,v)*v[a]); if(Math.hypot(...f)<.2*used.length){ const R=cams[used[used.length>>1]].R, q=[R[2],R[5],R[8]]; f=[0,1,2].map(a=>q[a]-dot(q,v)*v[a]); } f=unit(f); const x=cross(v,f), W=Float64Array.of(...x,...v,...f); for(const i of used) cams[i]={...cams[i],R:mul(W,cams[i].R)}; }

/* 펼치는 모양. flat: 평평하게, wide: 옆으로 둥글게(원통), tall: 위아래로 둥글게, ball: 둘 다(구) */
const UNROLL={flat:(u,v)=>[u,v,1],wide:(u,v)=>[Math.sin(u),v,Math.cos(u)],tall:(u,v)=>[u,Math.sin(v),Math.cos(v)],ball:(u,v)=>[Math.sin(u)*Math.cos(v),Math.sin(v),Math.cos(u)*Math.cos(v)]};
const ROLL={flat:(x,y,z)=>z>.05?[x/z,y/z]:null,wide:(x,y,z)=>[Math.atan2(x,z),y/Math.hypot(x,z)],tall:(x,y,z)=>[x/Math.hypot(y,z),Math.atan2(y,z)],ball:(x,y,z)=>[Math.atan2(x,z),Math.atan2(y,Math.hypot(x,z))]};
// sizes: 사진들의 {w,h}. 결과: {kind, box:[u0,v0,u1,v1], boxes, f}. f: 사진의 긴 변 절반이 1일 때 결과 1칸의 배율
function layout({used,cams,k},sizes,want='auto'){ const edge=(i,go)=>{ const {w,h}=sizes[i], m=Math.max(w,h), c=cams[i], R=c.R; for(let b=0;b<=24;b++) for(let a=0;a<=24;a++){ const [x,y]=straight((a/12-1)*w/m,(b/12-1)*h/m,k), p=[x/c.f,y/c.f,1]; go(R[0]*p[0]+R[1]*p[1]+R[2],R[3]*p[0]+R[4]*p[1]+R[5],R[6]*p[0]+R[7]*p[1]+R[8]); } };
  let W=0, H=0; for(const i of used) edge(i,(x,y,z)=>{ const [a,b]=ROLL.ball(x,y,z); W=Math.max(W,Math.abs(a)); H=Math.max(H,Math.abs(b)); });
  const lim=.72, kind=want==='flat'&&W<1.2&&H<1.2?'flat':want==='round'?(H>W?'tall':'wide'):W<lim&&H<lim?'flat':H>.95&&W>.95?'ball':H>W?'tall':'wide', turnAxis=kind==='tall'?1:0, boxes=cams.map(()=>null);
  for(const i of used){ const b=[1e9,1e9,-1e9,-1e9], c=ROLL[kind](cams[i].R[2],cams[i].R[5],cams[i].R[8])||[0,0]; let across=false; edge(i,(x,y,z)=>{ const p=ROLL[kind](x,y,z); if(!p) return; if(kind!=='flat'&&Math.abs(p[turnAxis]-c[turnAxis])>Math.PI) across=true; b[0]=Math.min(b[0],p[0]); b[1]=Math.min(b[1],p[1]); b[2]=Math.max(b[2],p[0]); b[3]=Math.max(b[3],p[1]); });
    if(across){ b[turnAxis]=-Math.PI; b[turnAxis+2]=Math.PI; } const m=[.01,.01]; boxes[i]=[b[0]-m[0],b[1]-m[1],b[2]+m[0],b[3]+m[1]]; }
  const box=[0,1,2,3].map(q=>used.reduce((s,i)=>q<2?Math.min(s,boxes[i][q]):Math.max(s,boxes[i][q]),q<2?1e9:-1e9)); if(kind!=='flat'){ box[turnAxis]=Math.max(-Math.PI,box[turnAxis]); box[turnAxis+2]=Math.min(Math.PI,box[turnAxis+2]); } if(kind==='ball'){ box[1]=Math.max(-1.55,box[1]); box[3]=Math.min(1.55,box[3]); }
  const f=used.map(i=>cams[i].f).sort((a,b)=>a-b)[used.length>>1]; return {kind,box,boxes,f}; }

// i번 사진(src: {w,h,d}, RGBA)을 결과(W×H, 1픽셀이 1/s)의 제자리로 옮긴다. put(결과의 번호, 빨강, 초록, 파랑, 가장자리에서 떨어진 정도 0~1). use(x,y): 이 자리가 필요한지
// 자리는 8픽셀마다 정확히 구하고 사이는 곧게 잇는다
function warp(pano,lay,i,src,s,W,H,put,use){ const c=pano.cams[i], {k}=pano, R=c.R, {w,h,d}=src, m=Math.max(w,h)/2, b=lay.boxes[i], [ou,ov]=lay.box, un=UNROLL[lay.kind], G=8;
  const x0=Math.max(0,Math.floor((b[0]-ou)*s)), x1=Math.min(W,Math.ceil((b[2]-ou)*s)), y0=Math.max(0,Math.floor((b[1]-ov)*s)), y1=Math.min(H,Math.ceil((b[3]-ov)*s)); if(x1<=x0||y1<=y0) return; const nx=Math.ceil((x1-x0)/G)+1; let up=null, dn=null;
  const spot=(x,y)=>{ const [X,Y,Z]=un(ou+(x+.5)/s,ov+(y+.5)/s), z=R[2]*X+R[5]*Y+R[8]*Z, l=Math.hypot(X,Y,Z); if(z<l*.12) return [-1e6,-1e6]; const u=(R[0]*X+R[3]*Y+R[6]*Z)/z*c.f, v=(R[1]*X+R[4]*Y+R[7]*Z)/z*c.f, g=1+k*(u*u+v*v); return [u*g*m+(w-1)/2,v*g*m+(h-1)/2]; };
  const row=y=>{ const o=new Float64Array(nx*2); for(let q=0;q<nx;q++){ const p=spot(x0+q*G,y); o[q*2]=p[0]; o[q*2+1]=p[1]; } return o; }, cub=t=>[((2-t)*t-1)*t/2,((3*t-5)*t*t+2)/2,((4-3*t)*t+1)*t/2,(t-1)*t*t/2], C=Array.from({length:65},(_,q)=>Float64Array.from(cub(q/64))), P=[0,0,0];
  for(let y=y0;y<y1;y++){ const e=(y-y0)%G; if(!e){ up=dn||row(y); dn=row(y+G); } const t=e/G;
    for(let q=0;q<nx-1;q++){ const a=q*2, X0=up[a]+(dn[a]-up[a])*t, Y0=up[a+1]+(dn[a+1]-up[a+1])*t, X1=up[a+2]+(dn[a+2]-up[a+2])*t, Y1=up[a+3]+(dn[a+3]-up[a+3])*t; if(X0<-1e5||X1<-1e5||X0<0&&X1<0||Y0<0&&Y1<0||X0>w-1&&X1>w-1||Y0>h-1&&Y1>h-1) continue;
      const from=x0+q*G, to=Math.min(x1,from+G), dx=(X1-X0)/G, dy=(Y1-Y0)/G; for(let x=from, u=X0, v=Y0;x<to;x++,u+=dx,v+=dy){ if(!(u>=0&&v>=0&&u<=w-1&&v<=h-1)||use&&!use(x,y)) continue;
        const I=u|0, J=v|0, cx=C[(u-I)*64+.5|0], cy=C[(v-J)*64+.5|0]; P[0]=P[1]=P[2]=0;
        if(I>0&&J>0&&I<w-2&&J<h-2){ let o=((J-1)*w+I-1)*4; for(let r=0;r<4;r++,o+=w*4){ const g=cy[r], A0=cx[0]*g, A1=cx[1]*g, A2=cx[2]*g, A3=cx[3]*g; P[0]+=d[o]*A0+d[o+4]*A1+d[o+8]*A2+d[o+12]*A3; P[1]+=d[o+1]*A0+d[o+5]*A1+d[o+9]*A2+d[o+13]*A3; P[2]+=d[o+2]*A0+d[o+6]*A1+d[o+10]*A2+d[o+14]*A3; } }
        else { const o=(Math.min(h-1,Math.round(v))*w+Math.min(w-1,Math.round(u)))*4; P[0]=d[o]; P[1]=d[o+1]; P[2]=d[o+2]; }
        put(y*W+x,P[0],P[1],P[2],Math.min(u,v,w-1-u,h-1-v)/m); } } } }

/* 작은 크기에서 밝기를 맞추고 이음매를 정하고, 이음매를 넓게 푸는 데 더할 색(fix)을 만든다 */
// 결과: {W,H,s, gain:[사진마다 셋], at:칸마다 쓸 사진(255는 빈칸), fix:Float32Array(W*H*3), own(i): 섞을 비율}
function seams(pano,lay,l,area=9e5){ const {used}=pano, bw=lay.box[2]-lay.box[0], bh=lay.box[3]-lay.box[1], s=Math.min(Math.sqrt(area/(bw*bh)),lay.f*Math.max(...used.map(i=>Math.max(l[i].w,l[i].h)))/2), W=Math.max(1,Math.round(bw*s)), H=Math.max(1,Math.round(bh*s)), N=W*H;
  const im=used.map(i=>{ const c=new Uint8ClampedArray(N*3), e=new Float32Array(N); warp(pano,lay,i,l[i],s,W,H,(o,r,g,b,far)=>{ c[o*3]=r; c[o*3+1]=g; c[o*3+2]=b; e[o]=far+1e-4; }); return {c,e}; }), n=used.length;
  // 밝기 맞추기: 겹치는 곳의 평균이 같아지게 사진마다 색별로 곱할 값을 구한다. 하얗게 날아가거나 새까만 곳은 빼고 잰다
  const gain=used.map(()=>[1,1,1]), sum=[]; for(let a=0;a<n;a++) for(let b=a+1;b<n;b++){ const v=[0,0,0,0,0,0]; let m=0; for(let o=0;o<N;o++) if(im[a].e[o]&&im[b].e[o]){ const p=o*3, A1=im[a].c, B1=im[b].c, x=A1[p]+A1[p+1]+A1[p+2], y=B1[p]+B1[p+1]+B1[p+2]; if(x<45||y<45||x>720||y>720) continue; m++; for(let c=0;c<3;c++){ v[c]+=A1[p+c]; v[3+c]+=B1[p+c]; } } if(m>N/3000) sum.push({a,b,m,v}); }
  for(let c=0;c<3;c++){ const M=new Float64Array(n*n), B=new Float64Array(n); for(const {a,b,m,v} of sum){ const d=Math.log((v[c]+m)/(v[3+c]+m)), w=m/N; M[a*n+a]+=w; M[b*n+b]+=w; M[a*n+b]-=w; M[b*n+a]-=w; B[a]-=w*d; B[b]+=w*d; } for(let a=0;a<n;a++) M[a*n+a]+=1e-4; const g=A.solve(M,B,n); if(g) g.forEach((v,a)=>{ gain[a][c]=Math.exp(Math.max(-.9,Math.min(.9,v))); }); }
  im.forEach(({c},a)=>{ for(let p=0;p<c.length;p+=3) for(let q=0;q<3;q++) c[p+q]*=gain[a][q]; });
  // 이음매: 사진을 하나씩 더하면서, 한쪽에만 있는 곳에서 물을 채우듯 번져 나간다. 두 사진이 많이 다른 곳부터 채우므로 두 물이 만나는 이음매는 가장 비슷한 곳에 놓인다
  const at=new Uint8Array(N).fill(255), mix=new Uint8ClampedArray(N*3), mid=used.map((i,a)=>[Math.hypot(pano.cams[i].R[2],pano.cams[i].R[5]),a]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]), left=new Set(mid), take=o=>{ const p=o*3, c=im[at[o]].c; mix[p]=c[p]; mix[p+1]=c[p+1]; mix[p+2]=c[p+2]; };
  while(left.size){ let a=mid.find(q=>left.has(q)), most=-1; if(left.size<n) for(const q of left){ let v=0; for(let o=0;o<N;o+=7) if(im[q].e[o]&&at[o]!==255) v++; if(v>most){ most=v; a=q; } } left.delete(a); const {c,e}=im[a], fresh=[], both=new Uint8Array(N); let alone=0;
    for(let o=0;o<N;o++) if(e[o]){ if(at[o]===255) alone++; else both[o]=1; } if(at.every(v=>v===255)){ for(let o=0;o<N;o++) if(e[o]){ at[o]=a; take(o); } continue; } if(alone<N/4000) continue;
    const L=new Uint8Array(N), Q=Array.from({length:256},()=>[]), cost=new Uint8Array(N); let D=new Float32Array(N); for(let o=0;o<N;o++) if(both[o]){ const p=o*3; D[o]=Math.abs(c[p]-mix[p])+Math.abs(c[p+1]-mix[p+1])+Math.abs(c[p+2]-mix[p+2]); } D=A.soft({w:W,h:H,a:D}).a;
    for(let o=0;o<N;o++) if(both[o]) cost[o]=Math.max(0,255-Math.min(235,D[o]*1.3)-20*(1-Math.min(1,Math.min(e[o],im[at[o]].e[o])*6))|0); // 작을수록 먼저 채운다
    const push=(o,lab)=>{ const x=o%W, y=o/W|0; for(const [q,ok] of [[o-1,x>0],[o+1,x<W-1],[o-W,y>0],[o+W,y<H-1]]) if(ok&&both[q]&&!L[q]) Q[Math.max(level2,cost[q])].push(q*2+lab); }; let level2=0;
    for(let o=0;o<N;o++) if(!both[o]){ if(e[o]) push(o,1); else if(at[o]!==255) push(o,0); }
    for(;level2<256;level2++){ const l2=Q[level2]; for(let q=0;q<l2.length;q++){ const o=l2[q]>>1, lab=l2[q]&1; if(L[o]) continue; L[o]=1+lab; push(o,lab); } Q[level2]=null; }
    for(let o=0;o<N;o++) if(e[o]&&(!both[o]||L[o]===2)){ at[o]=a; take(o); } }
  // 여러 대역으로 나눠 섞은 것과 이음매에서 그냥 자른 것의 차이. 큰 결과에는 이 차이만 더하면 되므로 메모리가 거의 들지 않는다
  const own=a=>{ const m=new Float32Array(N); let on=false; for(let o=0;o<N;o++) if(at[o]===a){ m[o]=1; on=true; } return on?A.soft({w:W,h:H,a:m}).a:null; };
  const acc=[], wt=[], flat=new Float32Array(N*3), some=new Float32Array(N), levels=Math.max(1,Math.min(7,Math.floor(Math.log2(Math.min(W,H)))-2)), down=g=>{ const t=A.soft(g); const w=Math.max(1,(g.w+1)>>1), h=Math.max(1,(g.h+1)>>1), a=new Float32Array(w*h); for(let y=0;y<h;y++) for(let x=0;x<w;x++) a[y*w+x]=t.a[Math.min(g.h-1,y*2)*g.w+Math.min(g.w-1,x*2)]; return {w,h,a}; };
  const grow=(g,w,h)=>{ const a=new Float32Array(w*h); for(let y=0;y<h;y++){ const v=Math.min(g.h-1,y/2), j=v|0, f=v-j, J=Math.min(g.h-1,j+1); for(let x=0;x<w;x++){ const u=Math.min(g.w-1,x/2), i=u|0, e=u-i, I=Math.min(g.w-1,i+1); a[y*w+x]=(g.a[j*g.w+i]*(1-e)+g.a[j*g.w+I]*e)*(1-f)+(g.a[J*g.w+i]*(1-e)+g.a[J*g.w+I]*e)*f; } } return {w,h,a}; };
  for(let a=0;a<n;a++){ const m=own(a); if(!m) continue; const {c,e}=im[a], has=new Float32Array(N); for(let o=0;o<N;o++){ if(!e[o]) m[o]=0; has[o]=e[o]?1:0; some[o]+=m[o]; }
    // 사진이 없는 자리는 가장자리의 색을 번지게 채워서, 넓은 대역에 검은색이 섞이지 않게 한다
    const cover=[{w:W,h:H,a:has}]; for(let q=1;q<=levels;q++) cover.push(down(cover[q-1])); const mask=[{w:W,h:H,a:m}]; for(let q=1;q<=levels;q++) mask.push(down(mask[q-1]));
    for(let q=0;q<3;q++){ const f=new Float32Array(N); for(let o=0;o<N;o++){ f[o]=e[o]?c[o*3+q]:0; flat[o*3+q]+=m[o]*f[o]; } const G=[{w:W,h:H,a:f}]; for(let z=1;z<=levels;z++) G.push(down(G[z-1]));
      let fill=null; for(let z=levels;z>=0;z--){ const g=G[z], v=cover[z].a, u=fill&&grow(fill,g.w,g.h), t=new Float32Array(g.a.length); for(let o=0;o<t.length;o++){ const b=u?u.a[o]:128; t[o]=v[o]>.999?g.a[o]:v[o]>.02?(g.a[o]+(1-v[o])*b*.05)/(v[o]+(1-v[o])*.05):b; } G[z]=fill={w:g.w,h:g.h,a:t}; }
      for(let z=0;z<=levels;z++){ const g=G[z], u=z<levels?grow(G[z+1],g.w,g.h).a:null, t=((acc[z]??={w:g.w,h:g.h,c:[0,1,2].map(()=>new Float32Array(g.a.length))}).c[q]), k=mask[z].a, w=q?null:wt[z]??=new Float32Array(g.a.length); for(let o=0;o<t.length;o++){ t[o]+=(u?g.a[o]-u[o]:g.a[o])*k[o]; if(w) w[o]+=k[o]; } } } }
  const fix=new Float32Array(N*3); for(let q=0;q<3;q++){ let g=null; for(let z=levels;z>=0;z--){ const t=acc[z], a=t.c[q], w=wt[z]; for(let o=0;o<a.length;o++) a[o]=w[o]>1e-4?a[o]/w[o]:0; const u=g&&grow(g,t.w,t.h).a; if(u) for(let o=0;o<a.length;o++) a[o]+=u[o]; g={w:t.w,h:t.h,a}; } for(let o=0;o<N;o++) if(at[o]!==255&&some[o]>.02) fix[o*3+q]=g.a[o]-flat[o*3+q]/some[o]; }
  return {W,H,s,gain,at,fix,own,mix}; }

// 빈칸이 없는 가장 큰 네모 [x,y,w,h] (칸 단위)
function inner({W,H,at}){ const up=new Int32Array(W); let best=[0,0,W,H], big=0; for(let y=0;y<H;y++){ const st=[]; for(let x=0;x<=W;x++){ if(x<W) up[x]=at[y*W+x]===255?0:up[x]+1; const v=x<W?up[x]:0; let from=x; while(st.length&&st[st.length-1][1]>=v){ const [a,h]=st.pop(); if(h*(x-a)>big){ big=h*(x-a); best=[a,y-h+1,x-a,h]; } from=a; } st.push([from,v]); } } return best; }
self.PhotoPano={solvePano,layout,warp,seams,inner};
}

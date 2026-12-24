// 여러 장을 겹치는 데 쓰는 계산. 화면 요소를 쓰지 않아서 작업자(combine-worker.js)와 시험에서 함께 쓴다.
//   follow(기준,사진): 거의 같은 자리에서 찍은 두 장의 이동, 회전, 크기 차이를 밝기로 맞춘다 (초점 합성)
//   features, match, homography: 겹치는 두 장에서 같은 점을 찾는다 (파노라마)
// 논문을 보고 새로 쓴 코드다: Lucas·Kanade(1981)와 Baker·Matthews(2004)의 밝기 맞춤, Rublee 등의 ORB(2011), Fischler·Bolles의 RANSAC(1981)
{
function random(s){ return ()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// 밝기만 0~1로 꺼낸다
function gray({w,h,d}){ const a=new Float32Array(w*h); for(let i=0,j=0;i<a.length;i++,j+=4) a[i]=(d[j]*.299+d[j+1]*.587+d[j+2]*.114)/255; return {w,h,a}; }
// 1-4-6-4-1로 부드럽게 한다
function soft({w,h,a}){ const t=new Float32Array(a.length), o=new Float32Array(a.length);
  for(let y=0;y<h;y++){ const r=y*w; for(let x=0;x<w;x++){ const l=r+Math.max(0,x-1), L=r+Math.max(0,x-2), q=r+Math.min(w-1,x+1), Q=r+Math.min(w-1,x+2); t[r+x]=(a[L]+a[Q]+4*(a[l]+a[q])+6*a[r+x])/16; } }
  for(let y=0;y<h;y++){ const u=Math.max(0,y-1)*w, U=Math.max(0,y-2)*w, v=Math.min(h-1,y+1)*w, V=Math.min(h-1,y+2)*w, r=y*w; for(let x=0;x<w;x++) o[r+x]=(t[U+x]+t[V+x]+4*(t[u+x]+t[v+x])+6*t[r+x])/16; }
  return {w,h,a:o}; }
// 넓이 평균으로 줄인다
function shrink({w,h,a},W,H){ const o=new Float32Array(W*H), t=new Float32Array(W*h);
  const one=(n,N,get)=>{ for(let i=0;i<N;i++){ const p=i*n/N, q=(i+1)*n/N; let s=Math.floor(p); const l=[]; for(;s<q-1e-6;s++) l.push([Math.min(n-1,s),Math.min(q,s+1)-Math.max(p,s)]); get(i,l,q-p); } };
  one(w,W,(x,l,k)=>{ for(let y=0;y<h;y++){ let v=0; for(const [s,f] of l) v+=a[y*w+s]*f; t[y*W+x]=v/k; } });
  one(h,H,(y,l,k)=>{ for(const [s,f] of l) for(let x=0;x<W;x++) o[y*W+x]+=t[s*W+x]*f/k; });
  return {w:W,h:H,a:o}; }
// n개 식의 연립방정식 (가우스 소거). A는 n×n을 한 줄로 편 것. 풀 수 없으면 null
function solve(A,b,n){ A=Float64Array.from(A); b=Float64Array.from(b);
  for(let i=0;i<n;i++){ let p=i; for(let r=i+1;r<n;r++) if(Math.abs(A[r*n+i])>Math.abs(A[p*n+i])) p=r; if(!(Math.abs(A[p*n+i])>1e-14)) return null;
    if(p!==i){ for(let c=i;c<n;c++){ const t=A[i*n+c]; A[i*n+c]=A[p*n+c]; A[p*n+c]=t; } const t=b[i]; b[i]=b[p]; b[p]=t; }
    for(let r=i+1;r<n;r++){ const f=A[r*n+i]/A[i*n+i]; if(!f) continue; for(let c=i;c<n;c++) A[r*n+c]-=f*A[i*n+c]; b[r]-=f*b[i]; } }
  for(let i=n-1;i>=0;i--){ let v=b[i]; for(let c=i+1;c<n;c++) v-=A[i*n+c]*b[c]; b[i]=v/A[i*n+i]; } return b; }

/* 밝기로 맞추기. 자리는 사진 한가운데가 0이다: 사진의 자리 = [1+a,-b; b,1+a]·기준의 자리 + (x,y). 크기가 k배인 사진에서는 x와 y만 k배 */
const SAME={a:0,b:0,x:0,y:0};
const join=(p,q)=>{ const A=1+p.a, B=p.b, C=1+q.a, D=q.b; return {a:A*C-B*D-1,b:A*D+B*C,x:A*q.x-B*q.y+p.x,y:B*q.x+A*q.y+p.y}; }; // q 다음에 p
const invert=p=>{ const A=1+p.a, n=A*A+p.b*p.b, c=A/n, s=-p.b/n; return {a:c-1,b:s,x:-(c*p.x-s*p.y),y:-(s*p.x+c*p.y)}; };
function pyramid(g){ const l=[soft(g)]; while(Math.min(l[0].w,l[0].h)>70) l.unshift(soft(shrink(l[0],Math.max(1,l[0].w>>1),Math.max(1,l[0].h>>1)))); return l; } // 작은 것부터
// ref와 img는 pyramid()의 결과이고 크기가 같다. score: 맞춘 뒤 두 장이 닮은 정도(-1~1)
function follow(ref,img){ let p={...SAME}, score=-1; const top=ref[ref.length-1].w;
  for(let l=0;l<ref.length;l++){ const {w,h,a:T}=ref[l], I=img[l].a, k=w/top, cx=(w-1)/2, cy=(h-1)/2, step=Math.max(1,Math.round(Math.sqrt(w*h/60000))), R=Math.max(w,h)/2; let gain=1, bias=0, x0=p.x*k, y0=p.y*k, {a,b}=p;
    for(let it=0;it<(l?14:40);it++){ const A=new Float64Array(36), B=new Float64Array(6); let n=0, st=0, si=0, stt=0, sii=0, sti=0, all=0;
      for(let y=2;y<h-2;y+=step) for(let x=2;x<w-2;x+=step){ all++; const X=x-cx, Y=y-cy, u=(1+a)*X-b*Y+x0+cx, v=b*X+(1+a)*Y+y0+cy; if(!(u>=1&&v>=1&&u<w-2&&v<h-2)) continue;
        const i=u|0, j=v|0, f=u-i, g=v-j, o=j*w+i, q=(o,f,g)=>(I[o]*(1-f)+I[o+1]*f)*(1-g)+(I[o+w]*(1-f)+I[o+w+1]*f)*g, c=q(o,f,g), t=T[y*w+x];
        const gx=(q(o+1,f,g)-q(o-1,f,g))/2, gy=(q(o+w,f,g)-q(o-w,f,g))/2, e=gain*t+bias-c, W=1/(1+(e/.06)**2); n++; st+=t; si+=c; stt+=t*t; sii+=c*c; sti+=t*c;
        const J=[(gx*X+gy*Y)/R,(gy*X-gx*Y)/R,gx,gy,-t,-1]; for(let r=0;r<6;r++){ B[r]+=W*J[r]*e; for(let s=r;s<6;s++) A[r*6+s]+=W*J[r]*J[s]; } }
      if(n<all*.3) return {p,score:-1}; score=(n*sti-st*si)/Math.sqrt(Math.max(1e-12,(n*stt-st*st)*(n*sii-si*si)));
      for(let r=0;r<6;r++){ for(let s=0;s<r;s++) A[r*6+s]=A[s*6+r]; A[r*7]+=1e-6*n; } const d=solve(A,B,6); if(!d) return {p,score:-1};
      a+=d[0]/R; b+=d[1]/R; x0+=d[2]; y0+=d[3]; gain+=d[4]; bias+=d[5]; if(Math.abs(d[0])+Math.abs(d[1])+Math.abs(d[2])+Math.abs(d[3])<.004) break; }
    p={a,b,x:x0/k,y:y0/k}; if(!(Math.abs(a)<.4&&Math.abs(b)<.4)) return {p,score:-1}; }
  return {p,score}; }

/* 특징점: 모서리를 고르게 뽑고, 둘레 256쌍의 밝기를 견준 결과를 비트로 적는다. 자리는 g의 픽셀 */
const PAIRS=(()=>{ const r=random(7), n=()=>{ let v; do v=Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(2*Math.PI*r())*6; while(Math.abs(v)>12); return v; }; return Float32Array.from({length:1024},n); })();
function features(g,most=1500){ const out=[]; let lv=soft(g), z=1;
  for(let l=0;l<3;l++){ if(l){ const W=Math.round(g.w/1.5**l), H=Math.round(g.h/1.5**l); if(Math.min(W,H)<80) break; lv=soft(shrink(g,W,H)); z=g.w/W; }
    const {w,h,a}=lv, xx=new Float32Array(w*h), yy=new Float32Array(w*h), xy=new Float32Array(w*h);
    for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const o=y*w+x, u=(a[o+1]-a[o-1])/2, v=(a[o+w]-a[o-w])/2; xx[o]=u*u; yy[o]=v*v; xy[o]=u*v; }
    const A=soft({w,h,a:xx}).a, B=soft({w,h,a:yy}).a, C=soft({w,h,a:xy}).a, s=xx; for(let i=0;i<s.length;i++){ const t=(A[i]+B[i])/2, d=Math.sqrt(((A[i]-B[i])/2)**2+C[i]*C[i]); s[i]=t-d; }
    // 한곳에 몰리지 않게 칸마다 센 것부터 고른다
    const cell=Math.max(16,Math.round(Math.sqrt(w*h/200))), M=18, each=Math.ceil(most/2**l/(w*h/cell/cell)), smooth=soft(lv).a;
    for(let cy=M;cy<h-M;cy+=cell) for(let cx=M;cx<w-M;cx+=cell){ const c=[]; for(let y=cy;y<Math.min(h-M,cy+cell);y++) for(let x=cx;x<Math.min(w-M,cx+cell);x++){ const o=y*w+x, v=s[o]; if(v<4e-6) continue; if(v>s[o-1]&&v>=s[o+1]&&v>s[o-w]&&v>=s[o+w]&&v>s[o-w-1]&&v>s[o-w+1]&&v>=s[o+w-1]&&v>=s[o+w+1]) c.push([v,x,y]); }
      c.sort((p,q)=>q[0]-p[0]); for(const [,x,y] of c.slice(0,each)){ const o=y*w+x; let mx=0, my=0; for(let j=-9;j<=9;j++) for(let i=-9;i<=9;i++) if(i*i+j*j<82){ const v=smooth[o+j*w+i]; mx+=i*v; my+=j*v; }
        const m=Math.hypot(mx,my)||1, co=mx/m, si=my/m, bits=new Int32Array(8), at=k=>{ const u=PAIRS[k], v=PAIRS[k+1]; return smooth[(y+Math.round(si*u+co*v))*w+x+Math.round(co*u-si*v)]; };
        for(let k=0;k<256;k++) if(at(k*4)<at(k*4+2)) bits[k>>5]|=1<<(k&31);
        const sub=(p,q,r)=>{ const d=p-2*q+r; return d?Math.max(-.5,Math.min(.5,(p-r)/(2*d))):0; }; out.push({x:(x+sub(s[o-1],s[o],s[o+1])+.5)*z-.5,y:(y+sub(s[o-w],s[o],s[o+w])+.5)*z-.5,bits}); } } }
  return out; }
const ones=v=>{ v-=v>>>1&0x55555555; v=(v&0x33333333)+(v>>>2&0x33333333); return Math.imul(v+(v>>>4)&0x0F0F0F0F,0x01010101)>>>24; };
// 서로에게 가장 닮은 점끼리만 짝짓는다
function match(F,G){ const pack=l=>{ const b=new Int32Array(l.length*8); l.forEach((f,i)=>b.set(f.bits,i*8)); return b; }, A=pack(F), B=pack(G), n=F.length, m=G.length, bi=new Int32Array(n).fill(-1), b1=new Int32Array(n).fill(999), b2=new Int32Array(n).fill(999), ci=new Int32Array(m).fill(-1), c1=new Int32Array(m).fill(999);
  for(let i=0;i<n;i++) for(let j=0;j<m;j++){ let d=0; const p=i*8, q=j*8; for(let k=0;k<8;k++){ d+=ones(A[p+k]^B[q+k]); if(k===3&&d>=b2[i]&&d>=c1[j]) break; }
    if(d<b1[i]){ b2[i]=b1[i]; b1[i]=d; bi[i]=j; } else if(d<b2[i]) b2[i]=d; if(d<c1[j]){ c1[j]=d; ci[j]=i; } }
  const out=[]; for(let i=0;i<n;i++) if(bi[i]>=0&&ci[bi[i]]===i&&b1[i]<72&&b1[i]<b2[i]*.88) out.push([F[i].x,F[i].y,G[bi[i]].x,G[bi[i]].y]); return out; }
// 네 짝 이상으로 앞 사진의 자리를 뒤 사진의 자리로 옮기는 식(3×3)을 구한다
function plane(l){ const z=k=>{ let x=0, y=0, d=0; for(const m of l){ x+=m[k]; y+=m[k+1]; } x/=l.length; y/=l.length; for(const m of l) d+=Math.hypot(m[k]-x,m[k+1]-y); return [x,y,d/l.length/Math.SQRT2||1]; }, [ax,ay,as]=z(0), [bx,by,bs]=z(2), A=new Float64Array(64), B=new Float64Array(8);
  for(const m of l){ const x=(m[0]-ax)/as, y=(m[1]-ay)/as, u=(m[2]-bx)/bs, v=(m[3]-by)/bs; for(const [r,t] of [[[x,y,1,0,0,0,-u*x,-u*y],u],[[0,0,0,x,y,1,-v*x,-v*y],v]]) for(let i=0;i<8;i++){ B[i]+=r[i]*t; for(let j=0;j<8;j++) A[i*8+j]+=r[i]*r[j]; } }
  const h=solve(A,B,8); if(!h) return null; const a=[h[0]/as,h[1]/as,h[2]-(h[0]*ax+h[1]*ay)/as,h[3]/as,h[4]/as,h[5]-(h[3]*ax+h[4]*ay)/as,h[6]/as,h[7]/as,1-(h[6]*ax+h[7]*ay)/as];
  return [0,1,2].map(i=>bs*a[i]+bx*a[6+i]).concat([0,1,2].map(i=>bs*a[3+i]+by*a[6+i]),a.slice(6)); }
const off=(H,m)=>{ const w=H[6]*m[0]+H[7]*m[1]+H[8]; return w*H[8]>0?(( H[0]*m[0]+H[1]*m[1]+H[2])/w-m[2])**2+((H[3]*m[0]+H[4]*m[1]+H[5])/w-m[3])**2:1e9; };
// 잘못 짝지은 점을 걸러 낸다. 믿을 만하지 않으면 null
function homography(l,far=3){ if(l.length<10) return null; const r=random(l.length), lim=far*far; let best=[], turns=1500;
  for(let t=0;t<turns;t++){ const s=new Set(); while(s.size<4) s.add(r()*l.length|0); const H=plane([...s].map(i=>l[i])); if(!H) continue; const n=l.filter(m=>off(H,m)<lim); if(n.length>best.length){ best=n; turns=Math.min(turns,Math.ceil(Math.log(.001)/Math.log(1-Math.min(.999,(n.length/l.length)**4)))+20); } }
  if(best.length<10) return null; for(let k=0;k<4;k++){ const H=plane(best); if(!H) return null; const n=l.filter(m=>off(H,m)<lim); if(n.length<10) return null; best=n; }
  return best.length>8+.25*l.length?best:null; }
self.PhotoAlign={random,gray,soft,shrink,solve,SAME,join,invert,pyramid,follow,features,match,homography};
}

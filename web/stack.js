// 초점 합성: 초점을 옮겨 가며 찍은 사진들에서 자리마다 가장 또렷한 것을 골라 한 장으로 만든다. combine-worker.js가 부른다.
//   line(작은 사진들): 서로 맞추고, 맞지 않는 사진은 뺀다
//   sharp, Pick: 칸마다 얼마나 또렷한지 재고 가장 또렷한 사진의 번호를 적는다. 사진을 한 장씩만 보므로 장수가 많아도 메모리가 늘지 않는다
{
const A=self.PhotoAlign;
// l: {w,h,d}들. mid: 기준 사진(없으면 가운데), gray: 밝기를 꺼내는 법. 기준에서 시작해 이웃한 것끼리 맞춘 것을 이어 간다(초점이 가까운 사진이 가장 닮았다). 결과: 기준의 자리 → 그 사진의 자리, 못 맞춘 사진은 null
function line(l,step,gray=A.gray,mid=l.length>>1){ const out=l.map(()=>null), py=new Map(), get=i=>{ if(!py.has(i)) py.set(i,A.pyramid(gray(l[i]))); return py.get(i); }; out[mid]={...A.SAME}; let n=1; step?.(n);
  for(const e of [-1,1]){ let was=mid; for(let i=mid+e;i>=0&&i<l.length;i+=e){ if(l[i].w===l[mid].w&&l[i].h===l[mid].h){ const {p,score}=A.follow(get(was),get(i)); if(score>.6){ out[i]=A.join(p,out[was]); py.delete(was); was=i; } } if(was!==i) py.delete(i); step?.(++n); } py.clear(); }
  return out; }
// 모든 사진이 덮는 가운데 네모 [x0,y0,x1,y1]. 자리는 0~1
function common(at,w,h){ let b=[0,0,1,1]; for(const p of at){ if(!p) continue; const q=A.invert(p), c=[[-w/2,-h/2],[w/2,-h/2],[-w/2,h/2],[w/2,h/2]].map(([x,y])=>[((1+q.a)*x-q.b*y+q.x)/w+.5,(q.b*x+(1+q.a)*y+q.y)/h+.5]);
    b=[Math.max(b[0],c[0][0],c[2][0]),Math.max(b[1],c[0][1],c[1][1]),Math.min(b[2],c[1][0],c[3][0]),Math.min(b[3],c[2][1],c[3][1])]; } return b; }
// 칸(k×k픽셀)마다 이웃 픽셀과의 차이를 더한다. d는 w×h의 RGBA, y0부터 n줄만 센다
function sharp(d,w,h,k,E,W,top=0,y0=0,n=h){ for(let y=Math.max(1,y0);y<Math.min(h-1,y0+n);y++){ const r=((y+top)/k|0)*W; for(let x=1;x<w-1;x++){ const o=(y*w+x)*4, U=o-w*4, D=o+w*4, c=d[o]+2*d[o+1]+d[o+2];
    const p=2*c-d[o-4]-2*d[o-3]-d[o-2]-d[o+4]-2*d[o+5]-d[o+6], q=2*c-d[U]-2*d[U+1]-d[U+2]-d[D]-2*d[D+1]-d[D+2]; E[r+(x/k|0)]+=(p<0?-p:p)+(q<0?-q:q); } } }
// 가로세로로 세 번 훑어 넓게 번지게 한다 (가우스 흐림과 거의 같다)
function blur(a,w,h,s){ const r=Math.max(1,Math.round(Math.sqrt(s*s+.25)-.0)), t=new Float32Array(a.length); if(s<.3) return a;
  const run=(src,dst,n,m,A1,B1)=>{ const k=1/(2*r+1); for(let j=0;j<m;j++){ const b=j*B1, at=i=>src[b+(i<0?0:i>=n?n-1:i)*A1]; let v=0; for(let i=-r;i<=r;i++) v+=at(i); for(let i=0;i<n;i++){ dst[b+i*A1]=v*k; v+=at(i+r+1)-at(i-r); } } };
  for(let i=0;i<3;i++){ run(a,t,w,h,1,w); run(t,a,h,w,w,1); } return a; }
// 고르기. 무늬가 없어 가리기 어려운 곳은 더 넓은 둘레에서 또렷한 사진을 따른다
class Pick{ constructor(w,h){ this.w=w; this.h=h; this.best=new Float32Array(w*h).fill(-1); this.at=new Uint8Array(w*h); }
  add(i,E,s){ const {w,h}=this, a=blur(Float32Array.from(E),w,h,s), b=blur(Float32Array.from(a),w,h,s*4), c=blur(Float32Array.from(b),w,h,s*14); for(let j=0;j<a.length;j++){ const v=a[j]+b[j]*.06+c[j]*.015; if(v>this.best[j]){ this.best[j]=v; this.at[j]=i; } } }
  // 외톨이 칸은 둘레에서 가장 많은 번호로 바꾼다
  tidy(){ const {w,h,at}=this, o=Uint8Array.from(at), n=new Uint8Array(256); for(let y=2;y<h-2;y++) for(let x=2;x<w-2;x++){ let b=at[y*w+x]; n.fill(0); for(let j=-2;j<=2;j++) for(let i=-2;i<=2;i++) n[at[(y+j)*w+x+i]]++; const me=n[b]; for(let j=-2;j<=2;j++) for(let i=-2;i<=2;i++){ const v=at[(y+j)*w+x+i]; if(n[v]>n[b]) b=v; } if(me<9) o[y*w+x]=b; } this.at=o; }
  // i번 사진을 칸마다 얼마나 섞을지. 모든 사진의 것을 더하면 1이다. 쓰는 곳이 없으면 null
  weight(i,s){ let on=false; const m=new Float32Array(this.at.length); for(let j=0;j<m.length;j++) if(this.at[j]===i){ m[j]=1; on=true; } return on?blur(m,this.w,this.h,s):null; } }
self.PhotoStack={line,common,sharp,blur,Pick};
}

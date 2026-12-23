// 지우개의 채우기. 사진의 다른 곳을 몇 덩이 옮겨 와서 빈 곳을 메운다. AI 모델을 쓰지 않는다.
//   1. 작은 크기에서, 옮겨 올 만한 방향과 거리(후보)를 모은다: 사진에서 되풀이되는 간격 + 빈 곳 둘레와 닮은 자리
//   2. 빈 칸마다 후보를 하나씩 고르되 이음매가 가장 덜 보이게 한다 (그래프 컷)
//   3. 큰 크기에서 그대로 옮겨 오고, 이음매의 밝기와 색 차이를 부드럽게 편다 (푸아송)
// 논문을 보고 새로 쓴 코드다: He, Sun, Statistics of Patch Offsets for Image Completion (2012), Boykov 등의 알파 확장 (2001),
//   Barnes 등의 PatchMatch (2009), Pérez 등의 Poisson Image Editing (2003)
{
const P=3, NODES=4500, INF=1e4;
function random(s){ return ()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const count=m=>{ let n=0; for(const v of m) n+=v; return n; };

// 반으로 줄인다. 빈 칸이 하나라도 섞이면 빈 칸으로 친다
function half({w,h,a,m}){
  const W=w>>1, H=h>>1, b=new Float32Array(W*H*3), n=new Uint8Array(W*H);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const o=y*W+x, q=y*2*w+x*2; n[o]=m[q]|m[q+1]|m[q+w]|m[q+w+1]; for(let c=0;c<3;c++) b[o*3+c]=(a[q*3+c]+a[q*3+3+c]+a[(q+w)*3+c]+a[(q+w)*3+3+c])/4; }
  return {w:W,h:H,a:b,m:n};
}

// 옮겨 올 후보 [dx,dy]들
function offsets({w,h,a,m},rnd){
  const n=w*h, off=[], full=[], ring=[]; for(let j=-P;j<=P;j++) for(let i=-P;i<=P;i++) off.push(j*w+i);
  const ok=new Uint8Array(n);
  for(let y=P;y<h-P;y++) for(let x=P;x<w-P;x++){ const i=y*w+x; let k=0; for(const o of off) k+=m[i+o]; if(!k){ ok[i]=1; full.push(i); } else if(k<off.length*.75) ring.push(i); }
  if(!full.length) return [];
  const near=Math.max(w,h)/15, tooNear=(i,s)=>{ const x=s%w-i%w, y=(s/w|0)-(i/w|0); return x*x+y*y<near*near; };
  const dist=(i,s,best,use)=>{ let v=0; for(const o of use){ const p=(i+o)*3, q=(s+o)*3, x=a[p]-a[q], y=a[p+1]-a[q+1], z=a[p+2]-a[q+2]; v+=x*x+y*y+z*z; if(v>=best) return best; } return v; };
  const W2=2*w+1, vote=[new Float32Array(W2*(2*h+1)),new Float32Array(W2*(2*h+1))], cast=(k,i,s,v)=>{ vote[k][((s/w|0)-(i/w|0)+h)*W2+s%w-i%w+w]+=v; };
  // 사진 안에서 서로 닮은 곳끼리의 간격 (PatchMatch)
  const nn=new Int32Array(n).fill(-1), cost=new Float32Array(n).fill(1e9), R=Math.max(w,h);
  for(const i of full){ for(let t=0;t<8;t++){ const s=full[rnd()*full.length|0]; if(!tooNear(i,s)){ nn[i]=s; cost[i]=dist(i,s,1e9,off); break; } } }
  for(let g=0;g<4;g++){ const back=g&1, e=back?1:-1;
    for(let k=0;k<full.length;k++){ const i=full[back?full.length-1-k:k]; let best=cost[i], at=nn[i]; if(at<0) continue;
      const tr=s=>{ if(s>=0&&s<n&&ok[s]&&s!==at&&!tooNear(i,s)){ const v=dist(i,s,best,off); if(v<best){ best=v; at=s; } } };
      for(const q of [i+e,i+e*w]) if(nn[q]>=0) tr(nn[q]-(q-i));
      for(let r=R;r>=1;r/=2){ const x=(at%w)+Math.round((rnd()*2-1)*r), y=(at/w|0)+Math.round((rnd()*2-1)*r); if(x>=P&&y>=P&&x<w-P&&y<h-P) tr(y*w+x); }
      cost[i]=best; nn[i]=at; } }
  for(const i of full) if(nn[i]>=0) cast(0,i,nn[i],1);
  // 빈 곳 둘레에서 아는 픽셀만 견주어 가장 닮은 자리
  const pick=ring.length>320?ring.filter((_,i)=>i%Math.ceil(ring.length/320)===0):ring;
  for(const i of pick){ const use=off.filter(o=>!m[i+o]), top=[]; let lim=1e9;
    for(const s of full){ const v=dist(i,s,lim,use); if(v<lim){ const x=s%w, y=s/w|0; if(top.some(t=>Math.abs(t.s%w-x)<3&&Math.abs((t.s/w|0)-y)<3&&t.v<=v)) continue; top.push({v,s}); top.sort((p,q)=>p.v-q.v); if(top.length>4) top.length=4; if(top.length===4) lim=top[3].v; } }
    top.forEach((t,k)=>cast(1,i,t.s,1/(k+1))); }
  const out=[], seen=new Set();
  for(const [v,K] of [[vote[0],55],[vote[1],65]]){ const s=new Float32Array(v.length), l=[];
    for(let y=1;y<2*h;y++) for(let x=1;x<2*w;x++){ const i=y*W2+x; if(v[i]) for(let j=-1;j<=1;j++) for(let q=-1;q<=1;q++) s[i+j*W2+q]+=v[i]*(j?.5:1)*(q?.5:1); }
    for(let i=0;i<v.length;i++) if(v[i]) l.push(i); l.sort((p,q)=>s[q]-s[p]); let k=0;
    for(const i of l){ if(k>=K) break; let dup=false; for(let j=-1;j<=1;j++) for(let q=-1;q<=1;q++) dup||=seen.has(i+j*W2+q); if(dup) continue; seen.add(i); out.push([i%W2-w,(i/W2|0)-h]); k++; } }
  return out;
}

// 네 이웃 격자의 최대 흐름(Dinic). 끝나면 S쪽에 남는 칸을 1로 돌려준다. cap[i*4+방향], 방향은 오른쪽 0, 왼쪽 1, 아래 2, 위 3
function cut(nb,cap,ex){
  const n=ex.length, lv=new Int32Array(n), it=new Uint8Array(n), qu=new Int32Array(n), path=new Int32Array(n+1), dir=new Uint8Array(n+1);
  for(;;){ lv.fill(-1); it.fill(0); let a=0,b=0,hit=false; for(let i=0;i<n;i++) if(ex[i]>1e-6){ lv[i]=0; qu[b++]=i; }
    while(a<b){ const i=qu[a++]; if(ex[i]<-1e-6) hit=true; for(let d=0;d<4;d++){ const j=nb[i*4+d]; if(j>=0&&lv[j]<0&&cap[i*4+d]>1e-6){ lv[j]=lv[i]+1; qu[b++]=j; } } }
    if(!hit) return Uint8Array.from(lv,v=>v>=0?1:0);
    for(let s=0;s<n;s++) while(lv[s]===0&&ex[s]>1e-6){ let k=0, i=s, ok=false; path[0]=s;
      for(;;){ if(ex[i]<-1e-6){ ok=true; break; } let go=false;
        for(;it[i]<4;it[i]++){ const d=it[i], j=nb[i*4+d]; if(j>=0&&lv[j]===lv[i]+1&&cap[i*4+d]>1e-6){ dir[k]=d; path[++k]=j; i=j; go=true; break; } }
        if(!go){ if(!k) break; lv[i]=-2; i=path[--k]; it[i]++; } }
      if(!ok) break; let f=Math.min(ex[s],-ex[i]); for(let q=0;q<k;q++) f=Math.min(f,cap[path[q]*4+dir[q]]);
      ex[s]-=f; ex[i]+=f; for(let q=0;q<k;q++){ cap[path[q]*4+dir[q]]-=f; cap[path[q+1]*4+(dir[q]^1)]+=f; } } }
}

// 빈 칸마다 어느 후보에서 옮겨 올지 정한다
function choose({w,h,a,m},list){
  const hole=[], id=new Int32Array(w*h).fill(-1); for(let i=0;i<m.length;i++) if(m[i]){ id[i]=hole.length; hole.push(i); }
  const n=hole.length, nb=new Int32Array(n*4).fill(-1), can=(i,[dx,dy])=>{ const x=i%w+dx, y=(i/w|0)+dy; return x>=0&&y>=0&&x<w&&y<h&&!m[y*w+x]; };
  hole.forEach((i,k)=>{ const x=i%w; if(x<w-1) nb[k*4]=id[i+1]; if(x) nb[k*4+1]=id[i-1]; if(i+w<w*h) nb[k*4+2]=id[i+w]; if(i>=w) nb[k*4+3]=id[i-w]; });
  // 어느 후보로도 메울 수 없는 칸이 없게 한다
  for(const i of hole) if(!list.some(o=>can(i,o))){ const x=i%w, y=i/w|0; let b=1e9, o=null; for(let j=0;j<h;j++) for(let q=0;q<w;q++) if(!m[j*w+q]){ const d=(q-x)**2+(j-y)**2; if(d<b){ b=d; o=[q-x,j-y]; } } if(!o) return null; list.push(o); }
  // 둘레의 아는 픽셀이 옮겨 올 곳의 둘레와 닮아야 한다. 가까운 곳을 조금 더 좋아한다
  const B=2, K=list.length, un=new Float32Array(n*K).fill(INF), val=new Float32Array(n*K*3), far=Math.hypot(w,h);
  hole.forEach((i,k)=>{ const x=i%w, y=i/w|0, q=[]; for(let j=-B;j<=B;j++) for(let c=-B;c<=B;c++){ const X=x+c, Y=y+j; if(X>=0&&Y>=0&&X<w&&Y<h&&!m[Y*w+X]) q.push([X,Y,Math.exp(-(c*c+j*j)/3)]); }
    list.forEach((o,l)=>{ const X=Math.max(0,Math.min(w-1,x+o[0])), Y=Math.max(0,Math.min(h-1,y+o[1])), s=(Y*w+X)*3, t=(l*n+k)*3; val[t]=a[s]; val[t+1]=a[s+1]; val[t+2]=a[s+2]; if(!can(i,o)) return;
      let v=.02*Math.hypot(o[0],o[1])/far; for(const [u,g,f] of q){ const r=u+o[0], z=g+o[1]; if(r<0||z<0||r>=w||z>=h||m[z*w+r]){ v+=f*.5; continue; } const A=(g*w+u)*3, C=(z*w+r)*3; v+=f*2*Math.sqrt((a[A]-a[C])**2+(a[A+1]-a[C+1])**2+(a[A+2]-a[C+2])**2); } un[l*n+k]=v; }); });
  const lab=new Uint8Array(n); for(let k=0;k<n;k++){ let b=Infinity; for(let l=0;l<K;l++) if(un[l*n+k]<b){ b=un[l*n+k]; lab[k]=l; } }
  const gap=(k,p,q)=>{ if(p===q) return 0; const A=(p*n+k)*3, C=(q*n+k)*3; return Math.sqrt((val[A]-val[C])**2+(val[A+1]-val[C+1])**2+(val[A+2]-val[C+2])**2)+.004; };
  for(let t=0;t<3;t++){ let moved=0;
    for(let l=0;l<K;l++){ const cap=new Float32Array(n*4), ex=new Float32Array(n);
      // S쪽은 그대로, T쪽은 후보 l로 바꾼다. ex>0은 바꾸면 손해, <0은 이득
      for(let k=0;k<n;k++) ex[k]+=un[l*n+k]-un[lab[k]*n+k];
      for(let k=0;k<n;k++) for(const d of [0,2]){ const j=nb[k*4+d]; if(j<0) continue; const p=lab[k], q=lab[j], V=(x,y)=>gap(k,x,y)+gap(j,x,y), A=V(p,q), Q=V(p,l), C=V(l,q); ex[k]+=C-A; ex[j]-=C; cap[k*4+d]+=Math.max(0,Q+C-A); }
      const stay=cut(nb,cap,ex); for(let k=0;k<n;k++) if(!stay[k]&&lab[k]!==l&&un[l*n+k]<INF){ lab[k]=l; moved++; } }
    if(!moved) break; }
  return {id,lab};
}

// a: 채널이 섞인 float(0~1) w*h*3, m: 채울 곳이 1. a를 고치고, 칸마다 옮겨 온 자리의 번호를 돌려준다
self.fillHole=function(a,m,w,h,seed=1){
  const rnd=random(seed), T={w,h,a,m}; none=()=>Int32Array.from(m,(_,i)=>i); if(!count(m)) return none();
  let L=T, z=1; while((count(L.m)>NODES||L.w>140||L.h>140)&&Math.min(L.w,L.h)>=48){ L=half(L); z*=2; }
  const list=offsets(L,rnd), S=choose(L,list); if(!S) return none();
  // 큰 크기로 옮기며 z픽셀 안에서 어긋남을 바로잡는다: 둘레의 아는 픽셀과 가장 잘 맞는 자리
  const n=w*h, lab=new Int16Array(n).fill(-1), at=(x,y)=>S.id[Math.min(L.h-1,y/z|0)*L.w+Math.min(L.w-1,x/z|0)], rim=list.map(()=>[]);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(!m[i]) continue; const k=at(x,y); lab[i]=k>=0?S.lab[k]:0; }
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; if(!m[i]) continue; for(const q of [i-1,i+1,i-w,i+w]) if(!m[q]) rim[lab[i]].push(q); }
  const big=list.map((o,l)=>{ const bx=o[0]*z, by=o[1]*z, r=rim[l]; if(z<2||r.length<6) return [bx,by]; let best=1e9, at=[bx,by];
    for(let j=-z;j<=z;j++) for(let i=-z;i<=z;i++){ let v=1e-3*(i*i+j*j)/z/z; for(const q of r){ const x=q%w+bx+i, y=(q/w|0)+by+j; if(x<0||y<0||x>=w||y>=h||m[y*w+x]){ v+=1/r.length; continue; } const s=(y*w+x)*3; v+=(Math.abs(a[q*3]-a[s])+Math.abs(a[q*3+1]-a[s+1])+Math.abs(a[q*3+2]-a[s+2]))/r.length; } if(v<best){ best=v; at=[bx+i,by+j]; } } return at; });
  const from=(i,l)=>{ let x=i%w+big[l][0], y=(i/w|0)+big[l][1]; return x>=0&&y>=0&&x<w&&y<h&&!m[y*w+x]?y*w+x:-1; };
  const hole=[]; for(let i=0;i<n;i++) if(m[i]) hole.push(i);
  const u=a.slice(), src=none();
  for(const i of hole){ let s=from(i,lab[i]); if(s<0){ const x=i%w, y=i/w|0; for(const q of [i-z,i+z,i-z*w,i+z*w]) if(q>=0&&q<n&&lab[q]>=0&&(s=from(i,lab[q]))>=0){ lab[i]=lab[q]; break; } if(s<0) for(let r=1;s<0&&r<Math.max(w,h);r++) for(const [X,Y] of [[x-r,y],[x+r,y],[x,y-r],[x,y+r]]) if(X>=0&&Y>=0&&X<w&&Y<h&&!m[Y*w+X]){ s=Y*w+X; break; } }
    src[i]=s<0?i:s; for(let c=0;c<3;c++) u[i*3+c]=a[src[i]*3+c]; }
  // 옮겨 온 조각의 결(이웃과의 차이)은 지키고, 조각끼리와 둘레와의 밝기 차이를 넓게 편다
  const paste=u.slice(), g=new Float32Array(hole.length*3), keep=2e-3;
  hole.forEach((i,k)=>{ const x=i%w, y=i/w|0; for(const [ok,q] of [[x>0,i-1],[x<w-1,i+1],[y>0,i-w],[y<h-1,i+w]]){ if(!ok) continue; const s=src[i]+q-i, t=m[q]?src[q]+i-q:-1, S1=s>=0&&s<n&&!m[s]&&Math.abs(s%w-src[i]%w)<2, S2=t>=0&&t<n&&!m[t]&&Math.abs(t%w-src[q]%w)<2;
      for(let c=0;c<3;c++){ let v=0, j=0; if(S1){ v+=a[src[i]*3+c]-a[s*3+c]; j++; } if(S2){ v+=a[t*3+c]-a[src[q]*3+c]; j++; } if(j) g[k*3+c]+=v/j; } } });
  for(let t=0;t<160;t++) for(let odd=0;odd<2;odd++) for(let k=0;k<hole.length;k++){ const i=hole[k], x=i%w, y=i/w|0; if(((x+y)&1)!==odd) continue;
    for(let c=0;c<3;c++){ let v=g[k*3+c]+keep*paste[i*3+c], j=keep; if(x){ v+=u[(i-1)*3+c]; j++; } if(x<w-1){ v+=u[(i+1)*3+c]; j++; } if(y){ v+=u[(i-w)*3+c]; j++; } if(y<h-1){ v+=u[(i+w)*3+c]; j++; } const o=i*3+c; u[o]+=1.9*(v/j-u[o]); } }
  for(const i of hole) for(let c=0;c<3;c++) a[i*3+c]=Math.max(0,Math.min(1,u[i*3+c]));
  return src;
};
// 생성형 지우기의 마무리. AI가 그린 작은 그림 b(W×H, 칸 하나가 a의 z칸)를 a의 빈 곳에 늘려 넣으면 흐리므로,
// 그림에서 닮은 자리를 사진의 아는 곳에서 찾아 그곳의 잔결(늘린 그림과의 차이)만 옮겨 얹는다. 모양은 AI가, 질감은 사진이 정한다
self.addDetail=function(a,m,w,h,b,W,H,z,seed=1){
  const rnd=random(seed), n=W*H, Q=2, hole=new Uint8Array(n), up=(x,y,c)=>{ const u=Math.max(0,Math.min(W-1,(x+.5)/z-.5)), v=Math.max(0,Math.min(H-1,(y+.5)/z-.5)), i=Math.floor(u), j=Math.floor(v), I=Math.min(W-1,i+1), J=Math.min(H-1,j+1), p=u-i, q=v-j;
    return (b[(j*W+i)*3+c]*(1-p)+b[(j*W+I)*3+c]*p)*(1-q)+(b[(J*W+i)*3+c]*(1-p)+b[(J*W+I)*3+c]*p)*q; };
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(m[y*w+x]) hole[Math.min(H-1,y/z|0)*W+Math.min(W-1,x/z|0)]=1;
  const off=[], ok=new Uint8Array(n), full=[], todo=[], at=new Int32Array(n).fill(-1), cost=new Float32Array(n).fill(1e9); for(let j=-Q;j<=Q;j++) for(let i=-Q;i<=Q;i++) off.push([i,j]);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const i=y*W+x; if(hole[i]) todo.push(i); if(x>=Q&&y>=Q&&x<W-Q&&y<H-Q&&off.every(([p,q])=>!hole[i+q*W+p])){ ok[i]=1; full.push(i); } }
  if(z>1.05&&full.length){
    const dist=(i,s,best)=>{ const x=i%W, y=i/W|0; let v=0; for(const [p,q] of off){ const A=(Math.max(0,Math.min(H-1,y+q))*W+Math.max(0,Math.min(W-1,x+p)))*3, C=(s+q*W+p)*3, r=b[A]-b[C], g=b[A+1]-b[C+1], l=b[A+2]-b[C+2]; v+=r*r+g*g+l*l; if(v>=best) return best; } return v; };
    for(const i of todo){ at[i]=full[rnd()*full.length|0]; cost[i]=dist(i,at[i],1e9); }
    for(let t=0;t<6;t++){ const e=t&1?1:-1; for(let k=0;k<todo.length;k++){ const i=todo[t&1?todo.length-1-k:k];
      const test=(s,ease)=>{ if(s<0||s>=n||!ok[s]||s===at[i]) return; const lim=cost[i]*ease+(ease>1?1e-3:0), v=dist(i,s,lim); if(v<lim){ at[i]=s; cost[i]=v; } };
      if(t<5) for(let r=Math.max(W,H);r>=1;r/=2){ const x=at[i]%W+Math.round((rnd()*2-1)*r), y=(at[i]/W|0)+Math.round((rnd()*2-1)*r); if(x>=0&&y>=0&&x<W&&y<H) test(y*W+x,1); }
      for(const q of [i+e,i+e*W]) if(at[q]>=0) test(at[q]-(q-i),1.15); } } // 이웃과 같은 곳에서 옮겨 오면 잔결이 끊기지 않는다
  }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(!m[i]) continue; const k=Math.min(H-1,y/z|0)*W+Math.min(W-1,x/z|0), s=at[k];
    let X=-1, Y=-1; if(s>=0){ X=x+Math.round((s%W-k%W)*z); Y=y+Math.round(((s/W|0)-(k/W|0))*z); if(X<0||Y<0||X>=w||Y>=h||m[Y*w+X]) X=-1; }
    for(let c=0;c<3;c++) a[i*3+c]=Math.max(0,Math.min(1,up(x,y,c)+(X<0?0:a[(Y*w+X)*3+c]-up(X,Y,c)))); }
};
if(typeof WorkerGlobalScope!=='undefined') onmessage=({data:{a,m,w,h,seed,ai}})=>{ try{ if(ai){ addDetail(a,m,w,h,ai.b,ai.w,ai.h,ai.z,seed); return postMessage({a},[a.buffer]); }
  const src=fillHole(a,m,w,h,seed); postMessage({a,src},[a.buffer,src.buffer]); }catch(e){ postMessage({error:String(e?.message||e)}); } };
}

// 지우개: 칠한 곳을 사진의 다른 곳에서 옮겨 와 채운다(fill-worker.js). 획은 원본 좌표(0~1)로 P.erase에 두고, 채운 조각을 원본 텍스처에 덧쓴다.
// 획 하나는 {id,r,p}. ai:1이면 생성형 지우기: 옮겨 오는 대신 AI(models/erase.onnx)가 새로 그린 그림으로 채운다. 서로 닿는 획들은 한꺼번에 채우도록 첫 획의 more:[{r,p}]에 나머지를 담는다(join).
// 덧쓰기 전의 픽셀을 간직해 두어서 실행 취소와 원본 비교가 된다. 원본 파일은 바꾸지 않는다.
{
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const parts=e=>[e,...(e.more||[])], wide=e=>Math.max(...parts(e).map(s=>s.r));
// 여러 점을 잇는 획에서의 거리(원본 px). 붓 크기가 다른 획이 섞이면 가장 큰 붓에 맞춰 옮긴 값이다. 칸의 가운데는 x0+(i+.5)*sx
function field(E,e,x0,y0,sx,sy,w,h,most){
  const f=new Float32Array(w*h).fill(1e9), W=E.w, H=E.h, big=wide(e);
  for(const {p,r} of parts(e)) for(let i=0,less=(big-r)*Math.max(W,H),reach=most-less;i<p.length;i+=2){ const j=i?i-2:0, ax=p[j]*W, ay=p[j+1]*H, bx=p[i]*W, by=p[i+1]*H, dx=bx-ax, dy=by-ay, l=dx*dx+dy*dy;
    const lo=(a,b,o,s)=>Math.max(0,Math.floor((Math.min(a,b)-reach-o)/s)), hi=(a,b,o,s,n)=>Math.min(n,Math.ceil((Math.max(a,b)+reach-o)/s));
    for(let y=lo(ay,by,y0,sy),ye=hi(ay,by,y0,sy,h);y<ye;y++) for(let x=lo(ax,bx,x0,sx),xe=hi(ax,bx,x0,sx,w);x<xe;x++){
      const qx=x0+(x+.5)*sx-ax, qy=y0+(y+.5)*sy-ay, t=l?Math.max(0,Math.min(1,(qx*dx+qy*dy)/l)):0, d=Math.hypot(qx-t*dx,qy-t*dy)+less; if(d<f[y*w+x]) f[y*w+x]=d; } }
  return f;
}
// 원본에 원래 있던 노이즈의 세기. 질감에 속지 않게 가장 고른 칸들에서 잰다
function noiseOf(px,w,h,use){
  const s=[0,1,2].map(()=>[]), B=8;
  for(let y=1;y+B<h;y+=B) for(let x=1;x+B<w;x+=B){ const a=[0,0,0]; let n=0;
    for(let j=y;j<y+B;j++) for(let i=x;i<x+B;i++){ const q=j*w+i; if(!use(q)) continue; n++; for(let c=0;c<3;c++){ const o=q*4+c, v=px[o]-(px[o-4]+px[o+4]+px[o-w*4]+px[o+w*4])/4; a[c]+=v*v; } }
    if(n>B*B*.8) for(let c=0;c<3;c++) s[c].push(Math.sqrt(a[c]/n/1.25)); }
  return s.map(a=>a.length?a.sort((p,q)=>p-q)[Math.floor(a.length*.2)]:0);
}
// 표준편차가 1인 노이즈 네 겹. RAW를 현상한 사진처럼 이웃한 픽셀끼리 조금 닮게 만든다
function specks(w,h,rnd){ return [0,1,2,3].map(()=>{
  const a=Float32Array.from({length:w*h},()=>(rnd()+rnd()+rnd()-1.5)*2), t=a.slice();
  for(let y=0;y<h;y++) for(let x=1;x<w-1;x++){ const i=y*w+x; t[i]=(a[i-1]+a[i]*2+a[i+1])/2.4495; }
  for(let y=1;y<h-1;y++) for(let x=0;x<w;x++){ const i=y*w+x; a[i]=(t[i-w]+t[i]*2+t[i+w])/2.4495; } return a; }); }

// 생성형 지우기: 한 변이 512인 그림으로 줄여 AI에게 빈 곳을 그리게 하고, 원래 크기로 되돌릴 때 쓸 {b,w,h,z}를 돌려준다. 사진은 기기 밖으로 나가지 않는다
const SIDE=512;
async function imagine(a,m,w,h,signal){
  const z=Math.max(1,Math.max(w,h)/SIDE), W=Math.min(SIDE,Math.round(w/z)), H=Math.min(SIDE,Math.round(h/z)), b=new Float32Array(W*H*3), hole=new Uint8Array(W*H), x=new Float32Array(4*SIDE*SIDE), S=SIDE*SIDE;
  for(let j=0;j<H;j++) for(let i=0;i<W;i++){ const x0=Math.min(w-1,Math.floor(i*z)), y0=Math.min(h-1,Math.floor(j*z)), x1=Math.max(x0+1,Math.min(w,Math.floor((i+1)*z))), y1=Math.max(y0+1,Math.min(h,Math.floor((j+1)*z))), o=j*W+i; let k=0;
    for(let q=y0;q<y1;q++) for(let p=x0;p<x1;p++){ const s=q*w+p; k++; hole[o]|=m[s]; for(let c=0;c<3;c++) b[o*3+c]+=a[s*3+c]; } for(let c=0;c<3;c++) b[o*3+c]/=k; }
  // 사진이 정사각형이 아니면 남는 곳을 거울처럼 비춰 채운다
  const fold=(i,n)=>{ const t=Math.max(1,2*n-2), k=i%t; return n<2?0:k<n?k:t-k; };
  for(let j=0;j<SIDE;j++) for(let i=0;i<SIDE;i++){ const o=fold(j,H)*W+fold(i,W), t=j*SIDE+i; if(hole[o]) x[3*S+t]=1; else for(let c=0;c<3;c++) x[c*S+t]=b[o*3+c]; }
  const y=(await photoAI.run('erase',{x:{data:x,dims:[1,4,SIDE,SIDE]}},{signal})).y.data;
  for(let j=0;j<H;j++) for(let i=0;i<W;i++) if(hole[j*W+i]) for(let c=0;c<3;c++) b[(j*W+i)*3+c]=y[c*S+j*SIDE+i];
  return {b,w:W,h:H,z};
}

self.PhotoErase = class {
  constructor(E,{small,done,fail,busy}){ Object.assign(this,{E,small,done,fail,busy,on:[],fills:new Map(),list:[],gen:0,hidden:false}); }
  reset(){ this.gen++; this.quit?.(); this.on=[]; this.fills=new Map(); this.list=[]; this.hidden=false; this.loop=null; }
  // 서로 닿거나 겹친 획끼리 한 항목으로 묶는다. 따로 채우면 먼저 채우는 곳에 아직 안 지운 옆부분을 옮겨 올 수 있다
  join(list){ const {w:W,h:H}=this.E, S=Math.max(W,H), near=(a,b)=>{ const lim=(a.r+b.r)*S*1.14, p=a.p, q=b.p, step=Math.max(1,a.r*S/2);
      for(let i=0;i<p.length;i+=2){ const j=i?i-2:0, x0=p[j]*W, y0=p[j+1]*H, x1=p[i]*W, y1=p[i+1]*H, n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
        for(let k=0;k<=n;k++){ const x=x0+(x1-x0)*k/n, y=y0+(y1-y0)*k/n;
          for(let u=0;u<q.length;u+=2){ const v=u?u-2:0, ax=q[v]*W, ay=q[v+1]*H, dx=q[u]*W-ax, dy=q[u+1]*H-ay, l=dx*dx+dy*dy, t=l?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l)):0; if(Math.hypot(ax+t*dx-x,ay+t*dy-y)<=lim) return true; } } } return false; };
    let g=[]; for(const s of list){ const hit=g.filter(l=>l.some(o=>near(s,o))); g=hit.length?g.filter(l=>l===hit[0]||!hit.includes(l)):g; if(!hit.length) g.push([s]); else for(const o of [...hit.slice(1).flat(),s]) hit[0].push(o); }
    return g.map(([{id,r,p},...m])=>m.length?{id,r,p,more:m.map(({r,p})=>({r,p}))}:{id,r,p}); }
  geo(e){ const R=wide(e)*Math.max(this.E.w,this.E.h), f=Math.max(2,R*.14); return {R,f}; }
  box(e,pad){ const {w:W,h:H}=this.E; let a=1e9,b=1e9,c=-1e9,d=-1e9; for(const {p} of parts(e)) for(let i=0;i<p.length;i+=2){ const x=p[i]*W, y=p[i+1]*H; a=Math.min(a,x); c=Math.max(c,x); b=Math.min(b,y); d=Math.max(d,y); }
    const x=Math.max(0,Math.floor(a-pad)), y=Math.max(0,Math.floor(b-pad)); return {x,y,w:Math.min(W,Math.ceil(c+pad))-x,h:Math.min(H,Math.ceil(d+pad))-y}; }
  // 그 획을 지울 때 원본을 고쳐 쓰는 네모난 자리
  spot(e){ const {R,f}=this.geo(e); return this.box(e,R+f+20); }
  // 획 목록에 맞춰 조각을 빼고 더한다. 채우는 데 시간이 걸리므로 끝나면 풀리는 약속을 돌려준다
  want(list){ this.list=list; const g=this.gen; if(this.now?.ai&&!list.some(e=>e.id===this.now.id)) this.quit?.(); // 오래 걸리는 AI 계산은 취소하면 바로 멈춘다
    return this.loop??=this.go(g).finally(()=>{ if(g===this.gen){ this.loop=null; this.busy(null); } }); }
  async go(g){
    let dirty=false; const flush=()=>{ if(dirty){ dirty=false; this.E.touchSrc(); if(this.E.resOn) this.E.touchRes(); this.done(); } };
    for(;;){
      while(this.hidden){ await new Promise(r=>setTimeout(r,60)); if(g!==this.gen) return; }
      let n=0; while(n<this.on.length&&this.on[n].id===this.list[n]?.id) n++;
      if(this.on.length>n){ this.pop(); dirty=true; continue; }
      const e=this.list[n]; if(!e){ flush(); return; }
      if(!this.fills.has(e.id)){ flush(); this.busy(e); this.now=e; let r;
        try{ r=await this.fill(e,this.list.slice(n+1)); }catch(x){ if(g!==this.gen) return; if(x.name==='AbortError') continue; console.error(x); this.list=this.list.filter(i=>i!==e); this.fail(e,x); continue; }
        if(g!==this.gen) return; this.fills.set(e.id,r); if(this.list[n]!==e&&this.list[n]?.id!==e.id) this.fills.delete(e.id); continue; }
      this.push(e); dirty=true;
    }
  }
  // 둘레를 넉넉히 담아 따로 도는 작업자에게 맡기고, 칠한 자리만 받아 둔다. 아주 넓게 칠했을 때만 줄여서 채운다
  // later: 뒤이어 지울 획. 곧 지울 물체를 옮겨 오지 않게 그 자리도 비워 두고 채운다
  async fill(e,later=[]){
    const E=this.E, {R,f}=this.geo(e), b=this.box(e,R+f), big=Math.max(b.w,b.h), side=Math.max(e.ai?SIDE:384,Math.ceil(big*(e.ai?2:3))), w=Math.min(side,E.w), h=Math.min(side,E.h);
    const x0=Math.max(0,Math.min(E.w-w,Math.round(b.x+b.w/2-w/2))), y0=Math.max(0,Math.min(E.h-h,Math.round(b.y+b.h/2-h/2))), z=Math.max(1,Math.max(w,h)/(e.ai&&!this.small?1536:1024)), W=Math.round(w/z), H=Math.round(h/z), sx=w/W, sy=h/H, n=W*H, a=new Float32Array(n*3);
    for(let j=0;j<H;j++){ const t0=Math.floor(j*sy), r=Math.max(1,Math.floor((j+1)*sy)-t0), px=E.readSrc(x0,y0+t0,w,r);
      for(let i=0;i<W;i++){ const s=Math.floor(i*sx), t=Math.max(s+1,Math.floor((i+1)*sx)); for(let c=0;c<3;c++){ let v=0; for(let y=0;y<r;y++) for(let x=s;x<t;x++) v+=px[(y*w+x)*4+c]; a[(j*W+i)*3+c]=v/(r*(t-s)); } } }
    const d=field(E,e,x0,y0,sx,sy,W,H,R+f+sx), m=Uint8Array.from(d,v=>v<R+f+sx?1:0);
    for(const o of later){ const g=this.geo(o), q=g.R+g.f+sx, b=this.box(o,q); if(b.x>x0+w||b.y>y0+h||b.x+b.w<x0||b.y+b.h<y0) continue; const c=field(E,o,x0,y0,sx,sy,W,H,q), t=m.map((v,i)=>v||c[i]<q?1:0); if(t.reduce((s,v)=>s+v,0)<n*.6) m.set(t); }
    // 어두운 RAW는 밝게 해서 견주되, 밝은 곳이 넘치지 않는 만큼만 올린다
    let top=0; for(let i=0;i<n;i++) if(!m[i]) top=Math.max(top,a[i*3],a[i*3+1],a[i*3+2]); const k=Math.max(1,Math.min(2**(E.base/2.4),1/Math.max(top,.01)));
    for(let i=0;i<a.length;i++) a[i]=Math.max(0,Math.min(1,a[i]*k));
    let ai=null; if(e.ai){ const c=new AbortController(); this.quit=()=>c.abort(); try{ ai=await imagine(a,m,W,H,c.signal); }finally{ this.quit=null; } if(c.signal.aborted) throw new DOMException('취소','AbortError'); }
    const wk=new Worker('fill-worker.js'), out=await new Promise((ok,no)=>{ this.quit=()=>no(new DOMException('취소','AbortError')); wk.onmessage=({data:q})=>q.error?no(new Error(q.error)):ok(q); wk.onerror=q=>no(new Error(q.message||'fill-worker')); wk.postMessage({a,m,w:W,h:H,ai},[a.buffer,m.buffer]); }).finally(()=>{ this.quit=null; wk.terminate(); });
    const cx=Math.max(0,Math.floor((b.x-x0)/sx)-3), cy=Math.max(0,Math.floor((b.y-y0)/sy)-3), cw=Math.min(W,Math.ceil((b.x+b.w-x0)/sx)+3)-cx, ch=Math.min(H,Math.ceil((b.y+b.h-y0)/sy)+3)-cy, px=new Uint8Array(cw*ch*3), from=z===1&&!ai?new Int32Array(cw*ch):null;
    for(let j=0;j<ch;j++) for(let i=0;i<cw;i++){ const o=(cy+j)*W+cx+i, q=j*cw+i; for(let c=0;c<3;c++) px[q*3+c]=Math.max(0,Math.min(255,out.a[o*3+c]*255+.5)); if(from) from[q]=out.src[o]; }
    return {w:cw,h:ch,px,k,from,box:[x0,y0,w,h],x:(x0+cx*sx)/E.w,y:(y0+cy*sy)/E.h,sx:sx/E.w,sy:sy/E.h}; // from: 원본 크기로 채웠을 때, 칸마다 옮겨 온 자리(box 안의 번호)
  }
  push(e){
    const E=this.E, F=this.fills.get(e.id), {R,f}=this.geo(e), b=this.spot(e), n=b.w*b.h, under=E.readSrc(b.x,b.y,b.w,b.h), over=under.slice(), d=field(E,e,b.x,b.y,1,1,b.w,b.h,R+f+1);
    const sx=F.sx*E.w, sy=F.sy*E.h, own=1/Math.max(1,sx,sy), a=new Float32Array(n), grain=new Int8Array(n*3);
    let s=1; for(const c of e.id) s=Math.imul(s,31)+c.charCodeAt(0)|0; const rnd=()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
    // 줄여서 채운 곳은 노이즈가 사라져 매끈하므로 주변만큼 되살린다
    const amp=F.from?[0,0,0]:noiseOf(under,b.w,b.h,q=>d[q]>R+f).map(v=>v*Math.sqrt(Math.max(.25,1-own*own))), G=v=>Math.max(0,v), ns=specks(b.w,b.h,rnd);
    for(let j=0,i=0;j<b.h;j++) for(let q=0;q<b.w;q++,i++){ const t=a[i]=smooth((R+f-d[i])/f); if(!t) continue;
      const u=G((b.x+q+.5-F.x*E.w)/sx-.5), v=G((b.y+j+.5-F.y*E.h)/sy-.5), x=Math.min(F.w-1,Math.floor(u)), y=Math.min(F.h-1,Math.floor(v)), x1=Math.min(F.w-1,x+1), y1=Math.min(F.h-1,y+1), fx=Math.min(1,u-x), fy=Math.min(1,v-y);
      for(let c=0;c<3;c++){ const p=(X,Y)=>F.px[(Y*F.w+X)*3+c], z=((p(x,y)*(1-fx)+p(x1,y)*fx)*(1-fy)+(p(x,y1)*(1-fx)+p(x1,y1)*fx)*fy)/255/F.k, r=(ns[3][i]*.35+ns[c][i]*.937)*amp[c];
        over[i*4+c]=Math.max(0,under[i*4+c]*(1-t)+(z+r)*t); grain[i*3+c]=Math.max(-127,Math.min(127,r*2e3)); } }
    const it={...b,id:e.id,F,a,grain,under:this.tight(under),over:this.tight(over)}; this.on.push(it); E.writeSrc(b.x,b.y,b.w,b.h,over); if(E.resOn) this.lay(it);
  }
  // 간직하는 픽셀은 원본의 정밀도에 맞춰 작게 담는다
  tight(d){ return this.E.isRaw?Uint16Array.from(d,v=>Math.max(0,Math.min(65535,(v+1)*21845+.5))):Uint8Array.from(d,v=>Math.min(255,v*255+.5)); } // RAW는 음수와 1보다 큰 값도 있어서 -1~2를 담는다
  loose(d){ return Float32Array.from(d,d instanceof Uint16Array?v=>v/21845-1:v=>v/255); }
  // AI 노이즈 제거의 차이값도 맞춘다. 옮겨 온 곳은 그곳의 차이값을 함께 옮기고, 줄여서 채운 곳은 넣어 준 노이즈를 빼는 값으로 바꾼다
  lay(it){ const E=this.E, F=it.F, d=it.res=E.readRes(it.x,it.y,it.w,it.h), o=d.slice(), k=127/2e3/E.resScale, all=F.from&&E.readRes(...F.box), fx=Math.round(F.x*E.w), fy=Math.round(F.y*E.h);
    for(let i=0;i<it.a.length;i++){ const t=it.a[i]; if(!t) continue; const x=it.x+i%it.w-fx, y=it.y+(i/it.w|0)-fy, s=all&&x>=0&&y>=0&&x<F.w&&y<F.h?F.from[y*F.w+x]*4:-1;
      for(let c=0;c<4;c++){ const v=all?(s<0?128:all[s+c]):c<3?128-it.grain[i*3+c]*k:128; o[i*4+c]=Math.max(1,Math.min(255,d[i*4+c]*(1-t)+v*t+.5)); } } E.writeRes(it.x,it.y,it.w,it.h,o); }
  layAll(){ for(const it of this.on) this.lay(it); }
  pop(){ const it=this.on.pop(), E=this.E; E.writeSrc(it.x,it.y,it.w,it.h,this.loose(it.under)); if(E.resOn&&it.res) E.writeRes(it.x,it.y,it.w,it.h,it.res); }
  // 원본 비교: 누르는 동안 채운 조각을 걷어 낸다
  hide(on){ if(on===this.hidden) return; this.hidden=on; if(!this.on.length) return; const E=this.E;
    for(const it of on?[...this.on].reverse():this.on) E.writeSrc(it.x,it.y,it.w,it.h,this.loose(on?it.under:it.over)); E.touchSrc(); }
  // 조각을 얹기 전의 값. 원본 픽셀(key: under)이나 차이값(key: res)
  // tex, on: 저장하는 동안 다른 사진을 열었을 때, 앞 사진의 차이값 텍스처와 그 위에 얹은 조각들
  before(key,x,y,w,h,tex=this.E.res,on=this.on){ const d=key==='under'?this.E.readSrc(x,y,w,h):this.E.peek(tex,x,y,w,h,0,new Uint8Array(w*h*4)); if(this.hidden&&key==='under') return d;
    for(const it of [...on].reverse()){ if(!it[key]) continue; const a=Math.max(x,it.x), b=Math.max(y,it.y), c=Math.min(x+w,it.x+it.w), e=Math.min(y+h,it.y+it.h), m=key!=='under'?v=>v:this.E.isRaw?v=>v/21845-1:v=>v/255; if(a>=c) continue;
      for(let j=b;j<e;j++) for(let i=a,o=((j-y)*w+a-x)*4,s=((j-it.y)*it.w+a-it.x)*4;i<c;i++,o+=4,s+=4) for(let q=0;q<4;q++) d[o+q]=m(it[key][s+q]); }
    return d; }
};
}

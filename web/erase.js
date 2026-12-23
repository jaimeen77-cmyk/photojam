// 지우개: 칠한 곳을 AI가 주변에 맞게 채운다. 획은 원본 좌표(0~1)로 P.erase에 두고, 채운 조각을 원본 텍스처에 덧쓴다.
// 덧쓰기 전의 픽셀을 간직해 두어서 실행 취소와 원본 비교가 된다. 원본 파일은 바꾸지 않는다.
{
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
// 여러 점을 잇는 획에서의 거리(원본 px). 칸의 가운데는 x0+(i+.5)*sx
function field(E,e,x0,y0,sx,sy,w,h,reach){
  const f=new Float32Array(w*h).fill(1e9), p=e.p, W=E.w, H=E.h;
  for(let i=0;i<p.length;i+=2){ const j=i?i-2:0, ax=p[j]*W, ay=p[j+1]*H, bx=p[i]*W, by=p[i+1]*H, dx=bx-ax, dy=by-ay, l=dx*dx+dy*dy;
    const lo=(a,b,o,s)=>Math.max(0,Math.floor((Math.min(a,b)-reach-o)/s)), hi=(a,b,o,s,n)=>Math.min(n,Math.ceil((Math.max(a,b)+reach-o)/s));
    for(let y=lo(ay,by,y0,sy),ye=hi(ay,by,y0,sy,h);y<ye;y++) for(let x=lo(ax,bx,x0,sx),xe=hi(ax,bx,x0,sx,w);x<xe;x++){
      const qx=x0+(x+.5)*sx-ax, qy=y0+(y+.5)*sy-ay, t=l?Math.max(0,Math.min(1,(qx*dx+qy*dy)/l)):0, d=Math.hypot(qx-t*dx,qy-t*dy); if(d<f[y*w+x]) f[y*w+x]=d; } }
  return f;
}
// LaMa 안의 푸리에 변환에 쓰는 행렬 (scripts/export-lama.py의 MATS와 같다)
const mats={};
function fourier(N){
  const K=N/2+1, make=(r,c,f)=>({dims:[r,c],data:Float32Array.from({length:r*c},(_,i)=>f(Math.floor(i/c),i%c))}), A=(i,j)=>2*Math.PI*((i*j)%N)/N, tw=i=>(i===0||i===K-1?1:2)/N;
  const m=mats[N]??={cw:make(N,K,(i,j)=>Math.cos(A(i,j))/N),sw:make(N,K,(i,j)=>-Math.sin(A(i,j))/N),ch:make(N,N,(i,j)=>Math.cos(A(i,j))),sh:make(N,N,(i,j)=>Math.sin(A(i,j))),
    iw:make(K,N,(i,j)=>Math.cos(A(i,j))*tw(i)),jw:make(K,N,(i,j)=>Math.sin(A(i,j))*tw(i))};
  return Object.fromEntries(Object.entries(m).map(([k,v])=>[k,{dims:v.dims,data:v.data.slice()}]));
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

self.PhotoErase = class {
  constructor(E,{small,done,fail,busy}){ Object.assign(this,{E,small,done,fail,busy,on:[],fills:new Map(),list:[],gen:0,hidden:false}); }
  reset(){ this.gen++; this.on=[]; this.fills=new Map(); this.list=[]; this.hidden=false; this.loop=null; }
  geo(e){ const R=e.r*Math.max(this.E.w,this.E.h), f=Math.max(2,R*.14); return {R,f}; }
  box(e,pad){ const {w:W,h:H}=this.E; let a=1e9,b=1e9,c=-1e9,d=-1e9; for(let i=0;i<e.p.length;i+=2){ const x=e.p[i]*W, y=e.p[i+1]*H; a=Math.min(a,x); c=Math.max(c,x); b=Math.min(b,y); d=Math.max(d,y); }
    const x=Math.max(0,Math.floor(a-pad)), y=Math.max(0,Math.floor(b-pad)); return {x,y,w:Math.min(W,Math.ceil(c+pad))-x,h:Math.min(H,Math.ceil(d+pad))-y}; }
  // 획 목록에 맞춰 조각을 빼고 더한다. 채우는 데 시간이 걸리므로 끝나면 풀리는 약속을 돌려준다
  want(list){ this.list=list; const g=this.gen; return this.loop??=this.go(g).finally(()=>{ if(g===this.gen){ this.loop=null; this.busy(null); } }); }
  async go(g){
    let dirty=false; const flush=()=>{ if(dirty){ dirty=false; this.E.touchSrc(); if(this.E.resOn) this.E.touchRes(); this.done(); } };
    for(;;){
      while(this.hidden){ await new Promise(r=>setTimeout(r,60)); if(g!==this.gen) return; }
      let n=0; while(n<this.on.length&&this.on[n].id===this.list[n]?.id) n++;
      if(this.on.length>n){ this.pop(); dirty=true; continue; }
      const e=this.list[n]; if(!e){ flush(); return; }
      if(!this.fills.has(e.id)){ flush(); this.busy(e); let r;
        try{ r=await this.fill(e); }catch(x){ if(g!==this.gen) return; if(x.name==='AbortError') continue; console.error(x); this.list=this.list.filter(i=>i!==e); this.fail(e,x); continue; }
        if(g!==this.gen) return; this.fills.set(e.id,r); if(this.list[n]!==e&&this.list[n]?.id!==e.id) this.fills.delete(e.id); continue; }
      this.push(e); dirty=true;
    }
  }
  // 둘레를 넉넉히 담은 정사각형을 모델 크기로 줄여 넣고, 칠한 자리만 받아 둔다
  async fill(e){
    const E=this.E, {R,f}=this.geo(e), b=this.box(e,R+f), big=Math.max(b.w,b.h), gpu=await photoAI.where()==='webgpu';
    const N=gpu||(!this.small&&big>120)?512:256, side=Math.max(N,Math.ceil(big*2.4)), w=Math.min(side,E.w), h=Math.min(side,E.h);
    const x0=Math.max(0,Math.min(E.w-w,Math.round(b.x+b.w/2-w/2))), y0=Math.max(0,Math.min(E.h-h,Math.round(b.y+b.h/2-h/2))), sx=w/N, sy=h/N, n=N*N, img=new Float32Array(n*3);
    for(let j=0;j<N;j++){ const a=Math.floor(j*sy), r=Math.max(1,Math.floor((j+1)*sy)-a), px=E.readSrc(x0,y0+a,w,r);
      for(let i=0;i<N;i++){ const s=Math.floor(i*sx), t=Math.max(s+1,Math.floor((i+1)*sx)); for(let c=0;c<3;c++){ let v=0; for(let y=0;y<r;y++) for(let x=s;x<t;x++) v+=px[(y*w+x)*4+c]; img[c*n+j*N+i]=v/(r*(t-s)); } } }
    const d=field(E,e,x0,y0,sx,sy,N,N,R+f+sx), mask=new Float32Array(n); for(let i=0;i<n;i++) mask[i]=d[i]<R+f+sx?1:0;
    // 어두운 RAW는 밝게 해서 넣되, 밝은 곳이 넘치지 않는 만큼만 올린다
    let top=0; for(let i=0;i<n;i++) if(!mask[i]) top=Math.max(top,img[i],img[n+i],img[2*n+i]); const k=Math.max(1,Math.min(2**(E.base/2.4),1/Math.max(top,.01)));
    for(let i=0;i<img.length;i++) img[i]=Math.min(1,img[i]*k);
    // 노이즈가 많은 사진은 노이즈를 먼저 걷어 낸다. 그대로 넣으면 모델이 노이즈를 어색한 무늬로 흉내 낸다. 걷어 낸 만큼은 push에서 되살린다
    let sig=null, pic=img;
    if(sx<2){ const px=new Float32Array(n*4); for(let i=0;i<n;i++) for(let c=0;c<3;c++) px[i*4+c]=img[c*n+i]; const v=noiseOf(px,N,N,q=>!mask[q]);
      if(Math.max(...v)>.012){ const was=img.slice(); pic=Object.values(await photoAI.run('denoise',{inp:{data:img,dims:[1,3,N,N]}}))[0].data; for(let i=0;i<pic.length;i++) pic[i]=Math.max(0,Math.min(1,pic[i]));
        sig=[0,1,2].map(c=>{ let v=0, m=0; for(let i=0;i<n;i++) if(!mask[i]){ v+=(was[c*n+i]-pic[c*n+i])**2; m++; } return Math.sqrt(v/m)/k; }); } }
    const out=Object.values(await photoAI.run('erase',{image:{data:pic,dims:[1,3,N,N]},mask:{data:mask,dims:[1,1,N,N]},...fourier(N/8)}))[0].data;
    const cx=Math.max(0,Math.floor((b.x-x0)/sx)-3), cy=Math.max(0,Math.floor((b.y-y0)/sy)-3), cw=Math.min(N,Math.ceil((b.x+b.w-x0)/sx)+3)-cx, ch=Math.min(N,Math.ceil((b.y+b.h-y0)/sy)+3)-cy, px=new Uint8Array(cw*ch*3);
    for(let j=0;j<ch;j++) for(let i=0;i<cw;i++) for(let c=0;c<3;c++) px[(j*cw+i)*3+c]=Math.max(0,Math.min(255,out[c*n+(cy+j)*N+cx+i]*255+.5));
    return {w:cw,h:ch,px,k,sig,x:(x0+cx*sx)/E.w,y:(y0+cy*sy)/E.h,sx:sx/E.w,sy:sy/E.h}; // 자리는 0~1이라 휴대폰의 절반 크기에서도 맞는다
  }
  push(e){
    const E=this.E, F=this.fills.get(e.id), {R,f}=this.geo(e), b=this.box(e,R+f+20), n=b.w*b.h, under=E.readSrc(b.x,b.y,b.w,b.h), over=under.slice(), d=field(E,e,b.x,b.y,1,1,b.w,b.h,R+f+1);
    const sx=F.sx*E.w, sy=F.sy*E.h, own=1/Math.max(1,sx,sy), a=new Float32Array(n), grain=new Int8Array(n*3);
    let s=1; for(const c of e.id) s=Math.imul(s,31)+c.charCodeAt(0)|0; const rnd=()=>{ s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
    // 줄여서 채운 곳은 노이즈가 사라져 매끈하므로 주변만큼 되살린다
    const amp=F.sig||noiseOf(under,b.w,b.h,q=>d[q]>R+f).map(v=>v*Math.sqrt(Math.max(.25,1-own*own))), G=v=>Math.max(0,v), ns=specks(b.w,b.h,rnd);
    for(let j=0,i=0;j<b.h;j++) for(let q=0;q<b.w;q++,i++){ const t=a[i]=smooth((R+f-d[i])/f); if(!t) continue;
      const u=G((b.x+q+.5-F.x*E.w)/sx-.5), v=G((b.y+j+.5-F.y*E.h)/sy-.5), x=Math.min(F.w-1,Math.floor(u)), y=Math.min(F.h-1,Math.floor(v)), x1=Math.min(F.w-1,x+1), y1=Math.min(F.h-1,y+1), fx=Math.min(1,u-x), fy=Math.min(1,v-y);
      for(let c=0;c<3;c++){ const p=(X,Y)=>F.px[(Y*F.w+X)*3+c], z=((p(x,y)*(1-fx)+p(x1,y)*fx)*(1-fy)+(p(x,y1)*(1-fx)+p(x1,y1)*fx)*fy)/255/F.k, r=(ns[3][i]*.35+ns[c][i]*.937)*amp[c];
        over[i*4+c]=Math.max(0,under[i*4+c]*(1-t)+(z+r)*t); grain[i*3+c]=Math.max(-127,Math.min(127,r*2e3)); } }
    const it={...b,id:e.id,a,grain,under:this.tight(under),over:this.tight(over)}; this.on.push(it); E.writeSrc(b.x,b.y,b.w,b.h,over); if(E.resOn) this.lay(it);
  }
  // 간직하는 픽셀은 원본의 정밀도에 맞춰 작게 담는다
  tight(d){ const m=this.E.isRaw?65535:255, T=this.E.isRaw?Uint16Array:Uint8Array; return T.from(d,v=>Math.min(m,v*m+.5)); }
  loose(d){ const m=d instanceof Uint16Array?65535:255; return Float32Array.from(d,v=>v/m); }
  // AI 노이즈 제거의 차이값에서 채운 자리는, 넣어 준 노이즈를 빼는 값으로 바꾼다
  lay(it){ const E=this.E, d=it.res=E.readRes(it.x,it.y,it.w,it.h), o=d.slice(), k=127/2e3/E.resScale;
    for(let i=0;i<it.a.length;i++){ const t=it.a[i]; if(t) for(let c=0;c<3;c++) o[i*4+c]=Math.max(1,Math.min(255,128+(d[i*4+c]-128)*(1-t)-it.grain[i*3+c]*k*t+.5)); } E.writeRes(it.x,it.y,it.w,it.h,o); }
  layAll(){ for(const it of this.on) this.lay(it); }
  pop(){ const it=this.on.pop(), E=this.E; E.writeSrc(it.x,it.y,it.w,it.h,this.loose(it.under)); if(E.resOn&&it.res) E.writeRes(it.x,it.y,it.w,it.h,it.res); }
  // 원본 비교: 누르는 동안 채운 조각을 걷어 낸다
  hide(on){ if(on===this.hidden) return; this.hidden=on; if(!this.on.length) return; const E=this.E;
    for(const it of on?[...this.on].reverse():this.on) E.writeSrc(it.x,it.y,it.w,it.h,this.loose(on?it.under:it.over)); E.touchSrc(); }
  // 조각을 얹기 전의 값. 원본 픽셀(key: under)이나 차이값(key: res)
  before(key,x,y,w,h){ const d=key==='under'?this.E.readSrc(x,y,w,h):this.E.readRes(x,y,w,h); if(this.hidden&&key==='under') return d;
    for(const it of [...this.on].reverse()){ if(!it[key]) continue; const a=Math.max(x,it.x), b=Math.max(y,it.y), c=Math.min(x+w,it.x+it.w), e=Math.min(y+h,it.y+it.h), m=key==='under'?(this.E.isRaw?65535:255):1; if(a>=c) continue;
      for(let j=b;j<e;j++) for(let i=a,o=((j-y)*w+a-x)*4,s=((j-it.y)*it.w+a-it.x)*4;i<c;i++,o+=4,s+=4) for(let q=0;q<3;q++) d[o+q]=it[key][s+q]/m; }
    return d; }
};
}

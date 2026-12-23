// 포토잼 보정 엔진. 화면 표시와 저장이 같은 셰이더를 쓰므로 결과가 같다.
// 원본 픽셀은 바꾸지 않고, 보정값(params)만으로 매번 다시 그린다.
{
const MASKS = 16; // 사진 한 장에 만들 수 있는 마스크 수
const COLOR = `const vec3 LW = vec3(.2126,.7152,.0722);
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
`;
// 사람 눈에 고른 색 공간(OKLab). 마스크에서 비슷한 색을 찾을 때 쓴다.
const LAB = `vec3 lab(vec3 c){ c=max(c,0.); vec3 l=pow(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),vec3(1./3.));
  return vec3(dot(l,vec3(.2104542553,.793617785,-.0040720468)),dot(l,vec3(1.9779984951,-2.428592205,.4505937099)),dot(l,vec3(.0259040371,.7827717662,-.808675766))); }
`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uGF;
uniform vec4 uCrop; uniform mat2 uM; uniform vec2 uFrame, uSize; uniform float uPx;
uniform sampler2DArray uMask; uniform vec4 uAdj[${MASKS*3}]; uniform int uMaskN,uShow;
uniform float uBase,uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uCla,uShp,uVig,uGrain;
${COLOR}vec3 toGam(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 shoulder(vec3 x, float k){ if(k>.999) return x; return mix(x, k+(1.-k)*(1.-exp(-(x-k)/(1.-k))), step(k,x)); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// 마스크에서 선명도를 음수로 내리면 부드럽게 흐려진다. r: 원본 픽셀 단위 반지름
vec3 soften(vec2 uv, float r){
  float lod=max(0.,log2(max(r,1.)*.7)); vec3 s=textureLod(uSrc,uv,lod).rgb;
  for(int i=1;i<20;i++){ float a=float(i)*2.39996, d=sqrt(float(i)/19.)*r; s+=textureLod(uSrc,uv+vec2(cos(a),sin(a))*d/uSize,lod).rgb; }
  return s/20.;
}
void main(){
  vec2 frame=(uCrop.xy+vUV*uCrop.zw-.5)*uFrame;
  vec2 uv=uM*frame/uSize+.5;
  vec3 c=texture(uSrc,uv).rgb;
  // 이 픽셀에 쓸 보정값 = 사진 전체 보정값 + 마스크 세기 × 마스크 보정값
  vec4 m0=vec4(uExp,uCon,uHi,uSh), m1=vec4(uWh,uBl,uTemp,uTint), m2=vec4(0.,uSat,uCla,uShp);
  for(int i=0;i<uMaskN;i++){ float w=texture(uMask,vec3(uv,float(i))).r; m0+=w*uAdj[i*3]; m1+=w*uAdj[i*3+1]; m2+=w*uAdj[i*3+2]; }
  float vExp=m0.x,vCon=m0.y,vHi=m0.z,vSh=m0.w,vWh=m1.x,vBl=m1.y,vTemp=m1.z,vTint=m1.w,vHue=m2.x,vSat=max(m2.y,-1.),vCla=m2.z,vShp=m2.w;
  if(vShp<0.) c=soften(uv,min(-vShp,1.5)*max(uSize.x,uSize.y)*.004);
  float L=dot(c,LW);
  if(vShp>0.){
    vec2 d=uPx/uSize;
    float b=dot(texture(uSrc,uv+vec2(d.x,0)).rgb+texture(uSrc,uv-vec2(d.x,0)).rgb
      +texture(uSrc,uv+vec2(0,d.y)).rgb+texture(uSrc,uv-vec2(0,d.y)).rgb,LW)*.25;
    c=max(c+clamp((L-b)*vShp*2.2,-.15,.15),0.);
  }
  vec2 ab=texture(uGF,uv).rg;
  float base=clamp(ab.x*L+ab.y,0.,1.);
  vec3 lin=toLin(c);
  vec3 wb=vec3(exp2(vTemp*.55+vTint*.12),exp2(-vTint*.28),exp2(-vTemp*.55+vTint*.12));
  lin*=wb/dot(wb,LW);
  float ev=uBase+vExp, gain=exp2(ev);
  float bl=toGam(toLin(vec3(base))*gain).x;
  float st=vSh*1.5*(1.-smoothstep(0.,.6,bl))+vHi*1.4*smoothstep(.42,1.,bl);
  lin*=gain*exp2(st);
  lin=shoulder(lin,1.-.45*clamp(ev+max(vSh,0.)*.2,0.,1.));
  c=toGam(lin);
  c+=(L-base)*vCla*1.1*(1.-pow(abs(2.*bl-1.),3.));
  float lo=-vBl*.12, hi=1.-vWh*.18;
  c=clamp((c-lo)/(hi-lo),0.,1.);
  float g=exp2(vCon*.8);
  c=mix(.5*pow(2.*c,vec3(g)),1.-.5*pow(2.*(1.-c),vec3(g)),step(.5,c));
  float y=dot(c,LW), mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
  float s=(mx-mn)/max(mx,.001);
  float sk=smoothstep(0.,.12,c.r-c.g)*smoothstep(0.,.08,c.g-c.b);
  float k=(1.+vSat)*(1.+uVib*(1.-s)*(1.-.45*sk)*(uVib>0.?1.3:.9));
  c=mix(vec3(y),c,max(k,0.));
  if(vHue!=0.){ float h=vHue*3.14159265; vec3 ax=vec3(.57735); c=c*cos(h)+cross(ax,c)*sin(h)+ax*dot(ax,c)*(1.-cos(h)); c=max(c+y-dot(c,LW),0.); }
  vec2 e=(vUV-.5)*2.;
  float v=smoothstep(.35,1.5,length(e));
  c=uVig<0.?c*(1.+uVig*v*.95):mix(c,vec3(1.),uVig*v*.9);
  if(uGrain>0.){
    vec2 p=(frame/max(uFrame.x,uFrame.y)+.5)*1500.;
    c+=(noise(p)+noise(p*2.1+17.)-1.)*uGrain*.26*(.35+.65*(1.-abs(2.*y-1.)));
  }
  if(uShow>=0) c=mix(c,vec3(.93,.11,.2),texture(uMask,vec3(uv,float(uShow))).r*.6);
  o=vec4(clamp(c,0.,1.),1.);
}`;
const VERT = `#version 300 es
in vec2 p; out vec2 vUV; uniform float uFlip;
void main(){ vUV=p*.5+.5; if(uFlip>.5) vUV.y=1.-vUV.y; gl_Position=vec4(p,0,1); }`;
const U = {uExp:['exp',1],uCon:['con',.01],uHi:['hi',.01],uSh:['sh',.01],uWh:['wh',.01],uBl:['bl',.01],uTemp:['temp',.01],uTint:['tint',.01],
  uSat:['sat',.01],uVib:['vib',.01],uCla:['cla',.01],uShp:['shp',.01],uVig:['vig',.01],uGrain:['grain',.01]};
// 마스크마다 줄 수 있는 보정값. 셰이더의 m0, m1, m2 순서와 같다.
const ADJ = [['exp',1],['con',.01],['hi',.01],['sh',.01],['wh',.01],['bl',.01],['temp',.01],['tint',.01],['hue',.01],['sat',.01],['cla',.01],['shp',.01]];
const FULL = {x:0,y:0,w:1,h:1};

// 가장자리를 지키는 밝기 분리(guided filter). 하이라이트, 섀도, 명료도가 경계에서 번지지 않게 한다.
function guided(L, w, h) {
  const n=w*h, r=Math.max(2,Math.round(Math.max(w,h)*.022)), eps=.008;
  const box=a=>{
    const t=new Float32Array(n), o=new Float32Array(n);
    for(let y=0;y<h;y++){ let s=0,c=0; const i=y*w;
      for(let x=0;x<=Math.min(r,w-1);x++){s+=a[i+x];c++}
      for(let x=0;x<w;x++){ t[i+x]=s/c; if(x+r+1<w){s+=a[i+x+r+1];c++} if(x-r>=0){s-=a[i+x-r];c--} } }
    for(let x=0;x<w;x++){ let s=0,c=0;
      for(let y=0;y<=Math.min(r,h-1);y++){s+=t[y*w+x];c++}
      for(let y=0;y<h;y++){ o[y*w+x]=s/c; if(y+r+1<h){s+=t[(y+r+1)*w+x];c++} if(y-r>=0){s-=t[(y-r)*w+x];c--} } }
    return o;
  };
  const m=box(L), sq=box(L.map(v=>v*v)), a=new Float32Array(n), b=new Float32Array(n);
  for(let i=0;i<n;i++){ const v=Math.max(0,sq[i]-m[i]*m[i]); a[i]=v/(v+eps); b[i]=m[i]*(1-a[i]); }
  const A=box(a), B=box(b), out=new Float32Array(n*4);
  for(let i=0;i<n;i++){ out[i*4]=A[i]; out[i*4+1]=B[i]; out[i*4+3]=1; }
  return out;
}

// 마스크 그리기. 마스크 하나는 조각(parts)을 차례로 더하고, 빼고, 교차해서 만든 흑백 그림이다.
// 원본 사진 좌표로 만들어 두므로 자르거나 돌려도 사진에 붙어 있고, 조각이 바뀐 마스크만 다시 그린다.
const MFRAG = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc,uA,uB; uniform int uKind,uN; uniform bool uInv; uniform float uLod,uGain; uniform vec2 uS;
uniform vec4 uG,uH; uniform vec3 uPick[8];
${COLOR}
${LAB}
vec3 src(vec2 p, float lod){ return toLin(textureLod(uSrc,p,lod).rgb)*uGain; }
float fall(float a,float b,float x){ return 1.-smoothstep(a,max(b,a+1e-4),x); }
void main(){
  float w=1.; vec2 p=vUV*uS;
  if(uKind==1){ vec2 a=uG.xy*uS, d=uG.zw*uS-a; w=fall(0.,1.,dot(p-a,d)/max(dot(d,d),1e-9)); }
  else if(uKind==2){ vec2 d=p-uG.xy*uS; float c=cos(uH.x),s=sin(uH.x); d=vec2(c*d.x+s*d.y,-s*d.x+c*d.y)/max(uG.zw,vec2(1e-4)); w=fall(1.-uH.y,1.+.004/max(uG.z,.01),length(d)); }
  else if(uKind==3){ vec3 c=lab(src(vUV,uLod+1.)); float m=9.; for(int i=0;i<uN;i++){ vec3 d=c-uPick[i]; d.x*=.4; m=min(m,length(d)); } w=fall(uH.x*.45,uH.x,m); }
  else if(uKind==4){ float l=lab(src(vUV,uLod)).x; w=smoothstep(uG.x-max(uG.z,1e-4),uG.x,l)*fall(uG.y,uG.y+uG.w,l); if(uG.x<=0.) w=fall(uG.y,uG.y+uG.w,l); if(uG.y>=1.) w=uG.x<=0.?1.:smoothstep(uG.x-max(uG.z,1e-4),uG.x,l); }
  else if(uKind==5){ float a=texture(uA,vUV).r, b=texture(uB,vUV).r*uH.x; w=uH.y>.5?a*(1.-b):a+b-a*b; }
  else if(uKind==6) w=texture(uA,vUV).r;
  else if(uKind==7){ // AI가 준 작은 그림을 사진의 경계에 맞춰 키운다
    vec2 sz=vec2(textureSize(uA,0)), q=vUV*sz-.5, b=floor(q); vec3 c=lab(src(vUV,uLod)); float t=0.,k=0.;
    float lod=uH.x; for(int y=-2;y<=3;y++) for(int x=-2;x<=3;x++){ vec2 g=b+vec2(x,y), e=g-q, at=(g+.5)/sz; vec3 d=c-lab(src(at,lod));
      float f=exp(-dot(e,e)*.28-dot(d,d)*180.)+1e-6; t+=f*texture(uA,at).r; k+=f; } w=t/k; }
  if(uInv) w=1.-w;
  o=vec4(clamp(w,0.,1.));
}`;
// 붓질: 점과 점을 잇는 둥근 막대를 가장 센 값으로 겹쳐 그린다
const SVERT = `#version 300 es
in vec4 aSeg; out vec2 vP; flat out vec4 vSeg; uniform vec2 uS; uniform float uR;
void main(){ vec2 a=aSeg.xy*uS,b=aSeg.zw*uS,d=b-a; float l=length(d); d=l>1e-7?d/l:vec2(1,0); vec2 n=vec2(-d.y,d.x);
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vP=(a+b)*.5+d*q.x*(l*.5+uR)+n*q.y*uR; vSeg=vec4(a,b); gl_Position=vec4(vP/uS*2.-1.,0,1); }`;
const SFRAG = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vP; flat in vec4 vSeg; out vec4 o;
uniform sampler2D uSrc; uniform vec2 uS; uniform float uR,uFe,uLod,uGain; uniform bool uAuto;
${COLOR}
${LAB}
void main(){
  vec2 d=vSeg.zw-vSeg.xy, n=vSeg.xy+d*clamp(dot(vP-vSeg.xy,d)/max(dot(d,d),1e-12),0.,1.);
  float w=1.-smoothstep(uR*min(1.-uFe,.97),uR,distance(vP,n));
  if(uAuto){ vec3 e=lab(toLin(textureLod(uSrc,vP/uS,uLod).rgb)*uGain)-lab(toLin(textureLod(uSrc,n/uS,uLod+2.).rgb)*uGain); w*=1.-smoothstep(.05,.11,length(e)); }
  o=vec4(w);
}`;
const KIND={linear:1,radial:2,color:3,lum:4,brush:5,ai:6};
class MaskEngine {
  constructor(E) {
    const gl=this.gl=E.gl; this.E=E; this.fmt=E.half?gl.R16F:gl.R8; this.keys=[]; this.kept=new Map();
    const locs=(pr,n)=>Object.fromEntries(n.map(k=>[k,gl.getUniformLocation(pr,k)]));
    this.mp=E.program(VERT,MFRAG); this.ml=locs(this.mp,['uSrc','uA','uB','uKind','uN','uInv','uLod','uGain','uS','uG','uH','uPick','uFlip']);
    this.sp=E.program(SVERT,SFRAG); this.sl=locs(this.sp,['uSrc','uS','uR','uFe','uLod','uGain','uAuto']);
    gl.useProgram(this.mp); gl.uniform1i(this.ml.uSrc,0); gl.uniform1i(this.ml.uA,4); gl.uniform1i(this.ml.uB,5); gl.uniform1f(this.ml.uFlip,0);
    gl.useProgram(this.sp); gl.uniform1i(this.sl.uSrc,0);
    this.fbo=gl.createFramebuffer(); this.vao=gl.createVertexArray(); this.vbo=gl.createBuffer();
    const at=gl.getAttribLocation(this.sp,'aSeg'); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo);
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at,4,gl.FLOAT,false,0,0); gl.vertexAttribDivisor(at,1); gl.bindVertexArray(null);
    this.alloc(1,1,1);
  }
  alloc(w,h,n) {
    const gl=this.gl; if(this.tex) gl.deleteTexture(this.tex); this.tex=gl.createTexture(); this.w=w; this.h=h; this.n=n; this.keys=[];
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,this.fmt,w,h,n);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
  }
  reset() { for(const k of [...this.kept.keys()]) this.drop(k); this.alloc(1,1,1); }
  drop(id) { const s=this.kept.get(id); for(const t of s.tex) this.gl.deleteTexture(t); this.kept.delete(id); }
  keep(id,make) { let s=this.kept.get(id); if(s) this.kept.delete(id); else { while(this.kept.size>3) this.drop(this.kept.keys().next().value); s=make(); } this.kept.set(id,s); return s; }
  plane() { const gl=this.gl, t=this.E.newTex(4,false); gl.texStorage2D(gl.TEXTURE_2D,1,this.fmt,this.w,this.h); this.onto(t); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); return t; }
  onto(tex,layer) { const gl=this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    if(tex) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,this.tex,0,layer);
    gl.viewport(0,0,this.w,this.h); }
  // 원본 좌표(0~1)를 긴 변이 1인 좌표로 바꾸는 배율
  get scale() { const L=Math.max(this.E.w,this.E.h); return [this.E.w/L,this.E.h/L]; }
  static key(m) { return JSON.stringify([m.inv,m.parts.map(p=>({...p,strokes:p.strokes?.map(s=>s.id+':'+s.p.length),data:p.data?.id}))]); }
  build(masks) {
    if(!masks?.length||!this.E.src) return;
    const gl=this.gl, E=this.E, n=Math.min(MASKS,masks.length), k=Math.min(1,2048/Math.max(E.w,E.h)), w=Math.max(1,Math.round(E.w*k)), h=Math.max(1,Math.round(E.h*k));
    if(this.w!==w||this.h!==h||this.n<n) this.alloc(w,h,n);
    let on=false;
    for(let i=0;i<n;i++){ const key=MaskEngine.key(masks[i]); if(this.keys[i]===key) continue;
      if(!on){ on=true; gl.disable(gl.SCISSOR_TEST); this.lod=Math.max(0,Math.log2(Math.max(E.w,E.h)/Math.max(w,h))); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,E.src); }
      this.layer(masks[i],i); this.keys[i]=key; }
    if(on){ gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.bindFramebuffer(gl.FRAMEBUFFER,null); }
  }
  layer(m,i) {
    const gl=this.gl; this.onto(null,i); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
    m.parts.forEach((p,j)=>{ this.ready(p); this.onto(null,i); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      const op=j?p.op:'add'; if(op==='sub') gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR); else if(op==='int') gl.blendFunc(gl.ZERO,gl.SRC_COLOR); else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);
      this.fill(p,!!p.inv); });
    if(m.inv){ gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE_MINUS_DST_COLOR,gl.ZERO); this.pass(0); }
  }
  pass(kind,inv=false,g=[0,0,0,0],h=[0,0,0,0],pick) { const gl=this.gl,l=this.ml; gl.useProgram(this.mp);
    gl.uniform1i(l.uKind,kind); gl.uniform1i(l.uInv,inv?1:0); gl.uniform4f(l.uG,...g); gl.uniform4f(l.uH,...h); gl.uniform2f(l.uS,...this.scale); gl.uniform1f(l.uLod,this.lod); gl.uniform1f(l.uGain,2**this.E.base);
    if(pick){ gl.uniform1i(l.uN,pick.length/3); gl.uniform3fv(l.uPick,pick); }
    gl.drawArrays(gl.TRIANGLES,0,3); }
  use(unit,t) { const gl=this.gl; gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t); }
  fill(p,inv) {
    if(p.kind==='linear') this.pass(1,inv,[p.x1,p.y1,p.x2,p.y2]);
    else if(p.kind==='radial') this.pass(2,inv,[p.x,p.y,p.rx,p.ry],[p.a,p.fe/100,0,0]);
    else if(p.kind==='color') this.pass(3,inv,undefined,[.02+p.tol/100*.2,0,0,0],p.picks.slice(-8).flat());
    else if(p.kind==='lum') this.pass(4,inv,[p.lo/100,p.hi/100,p.flo/100,p.fhi/100]);
    else if(p.kind==='brush'){ const s=this.kept.get(p.id), e=s.now; this.use(4,s.tex[0]); this.use(5,s.tex[1]); this.pass(5,inv,undefined,[e?e.flow/100:0,e?.er?1:0,0,0]); }
    else if(p.kind==='ai'){ this.use(4,this.kept.get(p.id).tex[0]); this.pass(6,inv); }
  }
  ready(p) {
    const gl=this.gl;
    if(p.kind==='brush'){
      // tex[0]: 끝난 붓질을 합친 그림(done), tex[1]: 마지막 붓질(now)의 앞쪽 n개 숫자까지 그린 그림
      const s=this.keep(p.id,()=>({tex:[this.plane(),this.plane()],done:[],now:null,n:0})), S=p.strokes, last=S.length-1;
      const same=s.done.every((d,i)=>d===S[i]?.id)&&s.done.length<=Math.max(0,last);
      if(!same){ this.onto(s.tex[0]); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); s.done=[]; this.lift(s); }
      for(let i=s.done.length;i<=last;i++){ this.stroke(s,S[i]); if(i<last){ this.settle(s); s.done.push(S[i].id); } }
      if(last<0) this.lift(s);
    } else if(p.kind==='ai'&&this.kept.get(p.id)?.data!==p.data.id){ if(this.kept.has(p.id)) this.drop(p.id); const d=p.data, low=this.E.newTex(4,false); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,d.w,d.h,0,gl.RED,gl.UNSIGNED_BYTE,unpack(d)); gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
      const s=this.keep(p.id,()=>({tex:[this.plane()],data:d.id})); this.onto(s.tex[0]); gl.disable(gl.BLEND); this.use(4,low); this.pass(7,false,undefined,[Math.max(0,Math.log2(this.E.w/d.w)),0,0,0]); gl.deleteTexture(low); }
  }
  lift(s) { const gl=this.gl; this.onto(s.tex[1]); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); s.now=null; s.n=0; }
  // 마지막 붓질을 끝난 그림에 합친다
  settle(s) { const gl=this.gl, e=s.now; this.onto(s.tex[0]); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(e.er?gl.ZERO:gl.ONE,gl.ONE_MINUS_SRC_COLOR); this.use(4,this.blank??=this.zero()); this.use(5,s.tex[1]); this.pass(5,false,undefined,[e.flow/100,0,0,0]); this.lift(s); }
  zero() { const gl=this.gl, t=this.E.newTex(4,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4)); return t; }
  // 붓질 하나를 그린다. 칠하는 중에는 새로 늘어난 점만 더 그린다.
  stroke(s,e) {
    const gl=this.gl,l=this.sl,q=e.p; if(s.now?.id!==e.id||s.n>q.length) this.lift(s); s.now=e; if(s.n>=q.length) return;
    const seg=[]; for(let i=Math.max(0,s.n-2);i<q.length;i+=2) if(i+3<q.length) seg.push(q[i],q[i+1],q[i+2],q[i+3]); if(q.length===2) seg.push(q[0],q[1],q[0],q[1]); s.n=q.length;
    this.onto(s.tex[1]); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE,gl.ONE); gl.useProgram(this.sp);
    gl.uniform2f(l.uS,...this.scale); gl.uniform1f(l.uR,e.r); gl.uniform1f(l.uFe,e.fe/100); gl.uniform1f(l.uLod,this.lod); gl.uniform1f(l.uGain,2**this.E.base); gl.uniform1i(l.uAuto,e.au?1:0);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(seg),gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,seg.length/4); gl.bindVertexArray(null);
  }
  bind(P,l,show) {
    const gl=this.gl, M=(P.masks||[]).slice(0,MASKS); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.tex); gl.uniform1i(l.uMaskN,M.length); gl.uniform1i(l.uShow,show<M.length?show:-1); if(!M.length) return;
    const a=new Float32Array(MASKS*12); M.forEach((m,i)=>{ if(!m.off) ADJ.forEach(([k,u],j)=>a[i*12+j]=(m.adj[k]||0)*u*(m.amt??100)/100); }); gl.uniform4fv(l.uAdj,a);
  }
}
// 흑백 그림을 짧은 글자로 담고 푼다. 같은 값이 이어지는 곳은 [값, 길이]로 줄인다.
function pack(px,w,h) { const o=[]; for(let i=0;i<px.length;){ let n=1; while(n<255&&px[i+n]===px[i]) n++; o.push(px[i],n); i+=n; }
  let s=''; for(let i=0;i<o.length;i+=8192) s+=String.fromCharCode(...o.slice(i,i+8192)); return {id:Math.random().toString(36).slice(2),w,h,z:btoa(s)}; }
function unpack(d) { const s=atob(d.z), o=new Uint8Array(d.w*d.h); let j=0; for(let i=0;i<s.length;i+=2){ const n=s.charCodeAt(i+1); o.fill(s.charCodeAt(i),j,j+n); j+=n; } return o; }

self.PhotoEngine = class {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('webgl2');
    this.max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    const pr=this.pr=this.program(VERT,FRAG); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    this.loc={}; for(const n of ['uSrc','uGF','uCrop','uM','uFrame','uSize','uPx','uBase','uFlip','uMask','uAdj','uMaskN','uShow',...Object.keys(U)]) this.loc[n]=gl.getUniformLocation(pr,n);
    gl.uniform1i(this.loc.uSrc,0); gl.uniform1i(this.loc.uGF,1); gl.uniform1i(this.loc.uMask,3);
    this.fbo=gl.createFramebuffer(); this.fw=this.fh=0;
    this.masks=new MaskEngine(this);
  }
  program(vert,frag) {
    const gl=this.gl, pr=gl.createProgram(), sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);
      if(!gl.getShaderParameter(x,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x};
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,vert)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,frag));
    gl.bindAttribLocation(pr,0,'p'); gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  }
  newTex(unit, mip) {
    const gl=this.gl, t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  // 일반 사진: ImageBitmap 또는 canvas
  setImage(src) {
    const gl=this.gl; let w=src.width, h=src.height;
    const f=Math.min(1,this.max/Math.max(w,h),Math.sqrt(6e7/(w*h)));
    if(f<1){ const c=document.createElement('canvas'); c.width=Math.floor(w*f); c.height=Math.floor(h*f); c.getContext('2d').drawImage(src,0,0,c.width,c.height); src=c; }
    this.shrunk=f<1; this.w=src.width; this.h=src.height; this.base=0;
    this.free(); this.src=this.newTex(0,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src); gl.generateMipmap(gl.TEXTURE_2D);
    const k=Math.min(1,420/Math.max(w,h)), sw=Math.max(1,Math.round(w*k)), sh=Math.max(1,Math.round(h*k));
    const c=document.createElement('canvas'); c.width=sw; c.height=sh; const x=c.getContext('2d'); x.drawImage(src,0,0,sw,sh);
    const d=x.getImageData(0,0,sw,sh).data, L=new Float32Array(sw*sh);
    for(let i=0;i<L.length;i++) L[i]=(d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722)/255;
    this.setGuide(L,sw,sh);
  }
  // RAW: 16비트 RGB (sRGB 감마). 밝은 영역 정보가 남도록 half float로 올린다.
  setRaw16(px, w, h) {
    if(Math.max(w,h)>this.max) throw new Error('too-large');
    const gl=this.gl, F=this.half; this.shrunk=false; this.w=w; this.h=h;
    this.free(); this.src=this.newTex(0,true);
    gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(w,h))),F?gl.RGBA16F:gl.RGBA8,w,h);
    const R=128, buf=F?new Float32Array(w*R*4):new Uint8Array(w*R*4);
    for(let y=0;y<h;y+=R){ const n=Math.min(R,h-y); let j=0,i=y*w*3;
      for(let e=i+n*w*3;i<e;i+=3,j+=4){
        if(F){buf[j]=px[i]/65535;buf[j+1]=px[i+1]/65535;buf[j+2]=px[i+2]/65535;buf[j+3]=1}
        else{buf[j]=px[i]>>8;buf[j+1]=px[i+1]>>8;buf[j+2]=px[i+2]>>8;buf[j+3]=255} }
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,w,n,gl.RGBA,F?gl.FLOAT:gl.UNSIGNED_BYTE,buf); }
    gl.generateMipmap(gl.TEXTURE_2D);
    const q=Math.max(1,Math.max(w,h)/420), sw=Math.max(1,Math.floor(w/q)), sh=Math.max(1,Math.floor(h/q)), L=new Float32Array(sw*sh);
    const step=Math.max(1,Math.floor(q/4));
    for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ let s=0,c=0;
      for(let yy=Math.floor(y*q);yy<Math.min(h,(y+1)*q);yy+=step) for(let xx=Math.floor(x*q);xx<Math.min(w,(x+1)*q);xx+=step){ const i=(yy*w+xx)*3; s+=px[i]*.2126+px[i+1]*.7152+px[i+2]*.0722; c++; }
      L[y*sw+x]=s/c/65535; }
    // RAW는 어둡게 기록되므로 밝은 쪽 2% 지점이 0.93에 오도록 기본 노출을 올린다.
    const p=Float32Array.from(L).sort()[Math.floor(L.length*.98)], lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    this.base=Math.min(3,Math.max(0,Math.log2(lin(.93)/Math.max(lin(p),1e-4))));
    this.setGuide(L,sw,sh);
  }
  setGuide(L,w,h){ const gl=this.gl; this.gf=this.newTex(1,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,guided(L,w,h)); }
  // 원본 (u,v) 둘레의 평균 색을 색상 범위 마스크가 쓰는 OKLab 값으로 읽는다
  pick(u,v) {
    const gl=this.gl, n=5, r=Math.max(1,Math.max(this.w,this.h)/1200); let s=[0,0,0]; const x=Math.round(u*this.w), y=Math.round(v*this.h), k=Math.round(r*n);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.src,0);
    const x0=Math.max(0,Math.min(this.w-1,x-(k>>1))), y0=Math.max(0,Math.min(this.h-1,y-(k>>1))), w=Math.min(k,this.w-x0), h=Math.min(k,this.h-y0), fl=this.base>0&&this.half, b=fl?new Float32Array(w*h*4):new Uint8Array(w*h*4);
    gl.readPixels(x0,y0,w,h,gl.RGBA,fl?gl.FLOAT:gl.UNSIGNED_BYTE,b); if(this.ft) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.ft,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    for(let i=0;i<b.length;i+=4) for(let c=0;c<3;c++){ const q=fl?b[i+c]:b[i+c]/255; s[c]+=(q<=.04045?q/12.92:((q+.055)/1.055)**2.4)*2**this.base; }
    const [R,G,B]=s.map(q=>q/(w*h)), l=Math.cbrt(.4122214708*R+.5363325363*G+.0514459929*B), m=Math.cbrt(.2119034982*R+.6806995451*G+.1073969566*B), t=Math.cbrt(.0883024619*R+.2817188376*G+.6299787005*B);
    return [.2104542553*l+.793617785*m-.0040720468*t,1.9779984951*l-2.428592205*m+.4505937099*t,.0259040371*l+.7827717662*m-.808675766*t].map(q=>+q.toFixed(4));
  }
  static pack(px,w,h){ return pack(px,w,h); }
  free(){ const gl=this.gl; if(this.src) gl.deleteTexture(this.src); if(this.gf) gl.deleteTexture(this.gf); this.src=this.gf=null; this.masks.reset(); }
  // 회전과 기울기를 적용한 틀의 크기(px). 기울이면 빈 모서리가 없도록 안쪽만 쓴다.
  frame(P) {
    const odd=P.rot%2, w=odd?this.h:this.w, h=odd?this.w:this.h, t=Math.abs(P.angle)*Math.PI/180;
    const s=Math.cos(t)+Math.max(w/h,h/w)*Math.sin(t);
    return {w:w/s,h:h/s};
  }
  outSize(P,full){ const f=this.frame(P), c=full?FULL:P.crop; return {w:Math.max(1,Math.round(f.w*c.w)),h:Math.max(1,Math.round(f.h*c.h))}; }
  // 틀 좌표(px, 가운데가 0)를 원본 좌표로 바꾸는 2×2 행렬(열 우선)
  matrix(P) {
    const t=P.angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
    const inv=(x,y)=>{ let a=c*x+s*y,b=-s*x+c*y; if(P.flip)a=-a; for(let i=0;i<P.rot;i++)[a,b]=[b,-a]; return [a,b]; };
    return [...inv(1,0),...inv(0,1)];
  }
  // 보이는 사진 안의 자리(0~1)와 원본 사진 안의 자리(0~1)를 서로 바꾼다. 셰이더의 uv 계산과 같아야 한다.
  toSrc(P,x,y,crop=P.crop) {
    const f=this.frame(P), m=this.matrix(P), a=(crop.x+x*crop.w-.5)*f.w, b=(crop.y+y*crop.h-.5)*f.h;
    return [(m[0]*a+m[2]*b)/this.w+.5,(m[1]*a+m[3]*b)/this.h+.5];
  }
  fromSrc(P,u,v,crop=P.crop) {
    const f=this.frame(P), m=this.matrix(P), a=(u-.5)*this.w, b=(v-.5)*this.h; // 회전과 뒤집기뿐이라 전치가 곧 역행렬이다
    return [((m[0]*a+m[1]*b)/f.w+.5-crop.x)/crop.w,((m[2]*a+m[3]*b)/f.h+.5-crop.y)/crop.h];
  }
  // show: 빨갛게 표시할 마스크 번호
  uniforms(P,crop,outW,flip,show=-1) {
    const gl=this.gl,l=this.loc,f=this.frame(P); gl.useProgram(this.pr);
    gl.uniformMatrix2fv(l.uM,false,this.matrix(P));
    gl.uniform4f(l.uCrop,crop.x,crop.y,crop.w,crop.h); gl.uniform2f(l.uFrame,f.w,f.h); gl.uniform2f(l.uSize,this.w,this.h);
    gl.uniform1f(l.uPx,Math.max(1,f.w*crop.w/outW)); gl.uniform1f(l.uBase,this.base); gl.uniform1f(l.uFlip,flip?1:0);
    for(const k in U) gl.uniform1f(l[k],P[U[k][0]]*U[k][1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.gf);
    this.masks.bind(P,l,show);
  }
  // 화면에 그리기. box: 캔버스 안에서 사진이 놓일 자리(기기 픽셀)
  draw(P,box,full,show) {
    const gl=this.gl; if(this.src) this.masks.build(P.masks); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,this.canvas.width,this.canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(.149,.149,.153,1); gl.clear(gl.COLOR_BUFFER_BIT);
    if(!this.src) return;
    const y=this.canvas.height-box.y-box.h;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(box.x,y,box.w,box.h); gl.viewport(box.x,y,box.w,box.h);
    this.uniforms(P,full?FULL:P.crop,box.w,true,show); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.SCISSOR_TEST);
  }
  // 화면 밖에서 W×H로 그렸을 때의 (tx,ty,w,h) 조각을 읽는다. 0행이 사진의 위쪽이다.
  read(P,W,H,tx=0,ty=0,w=W,h=H) {
    const gl=this.gl; this.masks.build(P.masks); gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    if(this.fw<w||this.fh<h){ if(this.ft)gl.deleteTexture(this.ft); this.fw=Math.max(w,this.fw); this.fh=Math.max(h,this.fh);
      this.ft=this.newTex(2,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,this.fw,this.fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.ft,0); }
    gl.viewport(-tx,-ty,W,H); this.uniforms(P,P.crop,W,false); gl.drawArrays(gl.TRIANGLES,0,3);
    const px=new Uint8ClampedArray(w*h*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(px.buffer));
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); return px;
  }
  // 조각으로 나눠 원본 크기 그대로 저장용 캔버스를 만든다. 기기가 큰 캔버스를 못 만들면 줄인다.
  async render(P,maxEdge,onProgress) {
    let {w,h}=this.outSize(P); const full=Math.max(w,h);
    let f=Math.min(1,this.max/full,maxEdge?maxEdge/full:1);
    for(;;){
      const W=Math.max(1,Math.round(w*f)),H=Math.max(1,Math.round(h*f)),c=document.createElement('canvas'); c.width=W;c.height=H;
      const x=c.getContext('2d'); let ok=false;
      if(x){ x.fillStyle='#fff'; x.fillRect(W-1,H-1,1,1); try{ ok=x.getImageData(W-1,H-1,1,1).data[0]===255 }catch{} }
      if(ok){ const T=1024,n=Math.ceil(W/T)*Math.ceil(H/T); let i=0;
        for(let ty=0;ty<H;ty+=T) for(let tx=0;tx<W;tx+=T){ const tw=Math.min(T,W-tx),th=Math.min(T,H-ty);
          x.putImageData(new ImageData(this.read(P,W,H,tx,ty,tw,th),tw,th),tx,ty); onProgress?.(++i/n); await new Promise(r=>setTimeout(r)); }
        return {canvas:c,reduced:!maxEdge&&f<1}; }
      if(W*H<1e6) throw new Error('canvas'); c.width=c.height=0; f*=.8;
    }
  }
};
}

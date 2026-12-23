// 포토잼 보정 엔진. 화면 표시와 저장이 같은 셰이더를 쓰므로 결과가 같다.
// 원본 픽셀은 바꾸지 않고, 보정값(params)만으로 매번 다시 그린다.
{
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uGF, uGl;
// uH: 틀 좌표(가운데가 0, 대각선 절반이 1)를 원본 방향의 좌표로 옮긴다. uLens, uCaR, uCaB, uVg: 중심에서 거리의 제곱에 대한 다항식
uniform vec4 uCrop; uniform mat3 uH; uniform vec2 uFrame, uCen, uSize; uniform vec4 uLens, uCaR, uCaB, uVg; uniform bool uCa;
uniform float uBase,uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uCla,uShp,uVig,uGrain;
uniform float uSrad,uSdet,uSmask,uNl,uNd,uNc,uFp,uFg,uGlow;
const vec3 LW = vec3(.2126,.7152,.0722);
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 toGam(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 shoulder(vec3 x, float k){ if(k>.999) return x; return mix(x, k+(1.-k)*(1.-exp(-(x-k)/(1.-k))), step(k,x)); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float poly(vec4 k, float r2){ return k.x+r2*(k.y+r2*(k.z+r2*k.w)); }
// 원본 픽셀은 모두 이 함수로 읽는다
uniform sampler2D uRes; uniform float uAi; // AI 노이즈 제거: 원본에 더할 차이값과 세기
vec3 srcAt(vec2 uv, float lod){ vec3 c=textureLod(uSrc,uv,lod).rgb; return uAi>0.?max(c+(textureLod(uRes,uv,lod).rgb-128./255.)*uAi,0.):c; }
vec2 uv, uvR, uvB; // 원본에서의 자리(0~1). 빨강과 파랑은 색수차만큼 다르다
vec3 at(vec2 d, float lod){ vec3 c=srcAt(uv+d,lod); if(uCa){ c.r=srcAt(uvR+d,lod).r; c.b=srcAt(uvB+d,lod).b; } return c; }
float lum(vec2 d, float lod){ return dot(at(d,lod),LW); }
vec2 disc(int i, float n){ float a=float(i)*2.39996323; return sqrt((float(i)+.5)/n)*vec2(cos(a),sin(a)); }
void main(){
  float vShp=uShp, vNl=uNl, vNc=uNc, vFp=uFp, vFg=uFg, vGlow=uGlow;
  vec2 fuv=uCrop.xy+vUV*uCrop.zw, frame=(fuv-.5)*uFrame;
  float hd=length(uSize)*.5;
  vec3 h=uH*vec3((frame+uCen)/hd,1.);
  vec2 q=h.xy/h.z; float r2=dot(q,q), ld=poly(uLens,r2);
  vec2 w2=q*ld*hd/uSize;
  uv=w2+.5; uvR=w2*poly(uCaR,r2)+.5; uvB=w2*poly(uCaB,r2)+.5;
  float px=max(1.,max(length(dFdx(w2)*uSize),length(dFdy(w2)*uSize))), lod=log2(px);
  vec2 d=px/uSize;
  vec3 c=at(vec2(0),lod);
  float L=dot(c,LW);
  bool fine=vShp>0.||vNl>0.||vNc>0.;
  float hf=0., gr=0.;
  if(fine){
    float s1=min(uSrad,1.);
    float e=lum(vec2(d.x*s1,0),lod), f=lum(vec2(-d.x*s1,0),lod), g=lum(vec2(0,d.y*s1),lod), k=lum(vec2(0,-d.y*s1),lod), b=(e+f+g+k)*.25;
    float ref=mix(L,b,.6), L1=L;
    gr=length(vec2(e-f,g-k));
    // 밝기 노이즈: 밝기가 비슷한 이웃끼리만 섞는다. 줄여 볼 때는 이미 섞여 있으므로 그만큼 약하게 한다
    if(vNl>0.){
      float sr=vNl*(.17-.12*uNd)/px, R=1.5+3.5*vNl, sum=0., ws=0.; sr=.5/(sr*sr);
      for(int i=0;i<28;i++){ vec2 o=disc(i,28.); float l=lum(o*R*d,lod), t=l-ref, w=exp(-t*t*sr-dot(o,o)); sum+=l*w; ws+=w; }
      float t=L-ref, w=.35*exp(-t*t*sr); sum+=L*w; ws+=w;
      L1=mix(L,(sum+ref*.02)/(ws+.02),min(1.,vNl*3.)); b=mix(b,ref,min(1.,vNl*2.)*.5);
    }
    // 색 노이즈: 색만 넓게 섞고 밝기의 경계는 넘지 않는다
    vec3 ch=c-L;
    if(vNc>0.){
      vec3 m=at(vec2(0),lod+2.); m-=dot(m,LW);
      float R=3.+11.*vNc, sc=.03+.17*vNc; vec3 sum=m*.5; float ws=.5; sc=.5/(sc*sc);
      for(int i=0;i<18;i++){ vec2 o=disc(i,18.); vec3 t=at(o*R*d,lod+1.5); float l=dot(t,LW); t-=l; vec3 e2=t-m; float w=exp(-(l-ref)*(l-ref)*90.-dot(e2,e2)*sc-dot(o,o)*.7); sum+=t*w; ws+=w; }
      ch=mix(ch,sum/ws,min(1.,vNc*2.5));
    }
    if(vNl>0.||vNc>0.) c=max(L1+ch,0.);
    if(vShp>0.){
      if(uSrad>1.){ float s=0.; for(int i=0;i<8;i++){ float a=float(i)*.7853982; s+=lum(vec2(cos(a),sin(a))*uSrad*d,lod); } b=mix(b,s*.125,1.-1./(uSrad*uSrad)); }
      hf=L1-b;
      float k2=uSdet-.25; hf*=1.+(k2>0.?k2*1.8:k2*4.)*exp(-abs(hf)*30.);
      if(uSmask>0.) hf*=mix(1.,smoothstep(uSmask*.05,uSmask*.2+.001,gr),min(1.,uSmask*5.));
      c=max(c+clamp(hf*vShp*2.2,-.15,.15),0.);
    }
    L=L1;
  }
  // 언저리 색: 밝기가 크게 바뀌는 경계의 보라색과 녹색만 뺀다
  if(vFp>0.||vFg>0.){
    float lo=L, hi=L; for(int i=0;i<10;i++){ float l=lum(disc(i,10.)*5.*d,lod); lo=min(lo,l); hi=max(hi,l); }
    float e=smoothstep(.12,.4,hi-lo);
    float p=vFp*e*smoothstep(0.,.06,c.b-c.g)*smoothstep(-.06,.03,c.r-c.g), g=vFg*e;
    c.rb-=max(c.rb-c.g,0.)*p; c.g-=max(c.g-max(c.r,c.b),0.)*g;
  }
  vec2 ab=texture(uGF,uv).rg;
  float base=clamp(ab.x*L+ab.y,0.,1.);
  vec3 lin=toLin(c);
  vec3 wb=vec3(exp2(uTemp*.55+uTint*.12),exp2(-uTint*.28),exp2(-uTemp*.55+uTint*.12));
  lin*=wb/dot(wb,LW);
  float ev=uBase+uExp+log2(max(poly(uVg,r2),.05)), gain=exp2(ev);
  float bl=toGam(toLin(vec3(base))*gain).x;
  float st=uSh*1.5*(1.-smoothstep(0.,.6,bl))+uHi*1.4*smoothstep(.42,1.,bl);
  lin*=gain*exp2(st);
  lin=shoulder(lin,1.-.45*clamp(ev+max(uSh,0.)*.2,0.,1.));
  c=toGam(lin);
  c+=(L-base)*uCla*1.1*(1.-pow(abs(2.*bl-1.),3.));
  float lo=-uBl*.12, hi=1.-uWh*.18;
  c=clamp((c-lo)/(hi-lo),0.,1.);
  float g=exp2(uCon*.8);
  c=mix(.5*pow(2.*c,vec3(g)),1.-.5*pow(2.*(1.-c),vec3(g)),step(.5,c));
  float y=dot(c,LW), mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
  float s=(mx-mn)/max(mx,.001);
  float sk=smoothstep(0.,.12,c.r-c.g)*smoothstep(0.,.08,c.g-c.b);
  float k=(1.+uSat)*(1.+uVib*(1.-s)*(1.-.45*sk)*(uVib>0.?1.3:.9));
  c=mix(vec3(y),c,max(k,0.));
  if(vGlow>0.){ vec3 l=toLin(clamp(c,0.,1.)); l=1.-(1.-l)*(1.-min(texture(uGl,fuv).rgb*vGlow*1.6,1.)); c=toGam(l); }
  vec2 e=(vUV-.5)*2.;
  float v=smoothstep(.35,1.5,length(e));
  c=uVig<0.?c*(1.+uVig*v*.95):mix(c,vec3(1.),uVig*v*.9);
  if(uGrain>0.){
    vec2 p=(frame/max(uFrame.x,uFrame.y)+.5)*1500.;
    c+=(noise(p)+noise(p*2.1+17.)-1.)*uGrain*.26*(.35+.65*(1.-abs(2.*y-1.)));
  }
  o=vec4(clamp(c,0.,1.),1.);
}`;
const VERT = `#version 300 es
in vec2 p; out vec2 vUV; uniform float uFlip;
void main(){ vUV=p*.5+.5; if(uFlip>.5) vUV.y=1.-vUV.y; gl_Position=vec4(p,0,1); }`;
// 글로우용: 밝은 곳만 골라(uPick) 한 방향으로 흐린다
const BLUR = `#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uD; uniform bool uPick;
void main(){ vec3 s=vec3(0); float w=0.;
  for(int i=-16;i<=16;i++){ float x=float(i)/16., k=exp(-x*x*3.1); vec3 c=texture(uT,vUV+uD*x).rgb;
    if(uPick){ float y=dot(c,vec3(.2126,.7152,.0722)); c=pow(c,vec3(2.2))*smoothstep(.25,.85,y); } s+=c*k; w+=k; }
  o=vec4(s/w,1.); }`;
const U = {uExp:['exp',1],uCon:['con',.01],uHi:['hi',.01],uSh:['sh',.01],uWh:['wh',.01],uBl:['bl',.01],uTemp:['temp',.01],uTint:['tint',.01],
  uSat:['sat',.01],uVib:['vib',.01],uCla:['cla',.01],uShp:['shp',.01],uVig:['vig',.01],uGrain:['grain',.01],
  uSrad:['srad',1],uSdet:['sdet',.01],uSmask:['smask',.01],uNl:['nl',.01],uNd:['nd',.01],uNc:['nc',.01],uFp:['fp',.01],uFg:['fg',.01],uGlow:['glow',.01]};
const FULL = {x:0,y:0,w:1,h:1}, ONE=[1,0,0,0];
const poly=(k,r2)=>k[0]+r2*(k[1]+r2*(k[2]+r2*k[3]));
const mul=(a,b)=>[0,1,2].flatMap(i=>[0,1,2].map(j=>a[i*3]*b[j]+a[i*3+1]*b[j+3]+a[i*3+2]*b[j+6])); // 3×3, 행 우선
// 카메라를 기울인 만큼 되돌리는 원근 변환. 세로(pv)와 가로(ph)는 -100~100, 초점거리는 대각선 절반의 F배
const F=1.4, TILT=.4*Math.PI/180;
function tilt(P,back){
  const f=F*2**(P.pf||0), x=(P.pv||0)*TILT, y=(P.ph||0)*TILT, t=Math.hypot(x,y); if(!t) return [1,0,0,0,1,0,0,0,1];
  const a=x/t, b=y/t, c=Math.cos(t), s=(back?-1:1)*Math.sin(t), v=1-c;
  return [c+a*a*v,a*b*v,b*s*f, a*b*v,c+b*b*v,-a*s*f, -b*s/f,a*s/f,c];
}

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

self.PhotoEngine = class {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('webgl2');
    this.max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    const sh=this.shader=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);
      if(!gl.getShaderParameter(x,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x};
    const pr=this.pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,VERT)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FRAG));
    gl.bindAttribLocation(pr,0,'p'); gl.linkProgram(pr); gl.useProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    this.loc={}; for(const n of ['uSrc','uGF','uCrop','uGl','uH','uFrame','uCen','uSize','uLens','uCaR','uCaB','uVg','uCa','uBase','uFlip','uRes','uAi',...Object.keys(U)]) this.loc[n]=gl.getUniformLocation(pr,n);
    gl.uniform1i(this.loc.uSrc,0); gl.uniform1i(this.loc.uGF,1); gl.uniform1i(this.loc.uGl,6); gl.uniform1i(this.loc.uRes,7);
    this.fbo=gl.createFramebuffer(); this.fw=this.fh=0; this.lens=null;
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
    this.shrunk=f<1; this.isRaw=false; this.w=src.width; this.h=src.height; this.base=0;
    this.free(); this.src=this.newTex(0,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src); gl.generateMipmap(gl.TEXTURE_2D);
    const k=Math.min(1,420/Math.max(w,h)), sw=Math.max(1,Math.round(w*k)), sh=Math.max(1,Math.round(h*k));
    const c=document.createElement('canvas'); c.width=sw; c.height=sh; const x=c.getContext('2d'); x.drawImage(src,0,0,sw,sh);
    const d=x.getImageData(0,0,sw,sh).data, L=new Float32Array(sw*sh);
    for(let i=0;i<L.length;i++) L[i]=(d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722)/255;
    this.setGuide(L,sw,sh);
  }
  // RAW: 16비트 RGB (sRGB 감마). 밝은 영역 정보가 남도록 half float로 올린다.
  setRaw16(px, w, h, lens) {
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
    this.lens=lens||null; this.isRaw=true; // free()가 앞 사진의 것을 지운 뒤에 둔다
    // RAW는 어둡게 기록되므로 밝은 쪽 2% 지점이 0.93에 오도록 기본 노출을 올린다.
    const p=Float32Array.from(L).sort()[Math.floor(L.length*.98)], lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    this.base=Math.min(3,Math.max(0,Math.log2(lin(.93)/Math.max(lin(p),1e-4))));
    this.setGuide(L,sw,sh);
  }
  setGuide(L,w,h){ const gl=this.gl; if(this.gf) gl.deleteTexture(this.gf); this.gf=this.newTex(1,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,guided(L,w,h)); }
  free(){ const gl=this.gl; this.onFree?.(); this.dropRes(); this.lens=this.fringe=this.geoKey=null; if(this.src) gl.deleteTexture(this.src); if(this.gf) gl.deleteTexture(this.gf); this.src=this.gf=null; }
  // 원본 텍스처의 일부를 읽고 쓴다. 값은 0~1 RGBA. 지우개와 AI 노이즈 제거가 쓰고, 쓴 뒤에는 touchSrc()를 부른다
  peek(tex,x,y,w,h,lv,buf){ const gl=this.gl; this.pfb??=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,this.pfb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,lv);
    gl.readPixels(x,y,w,h,gl.RGBA,buf instanceof Float32Array?gl.FLOAT:gl.UNSIGNED_BYTE,buf); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,null,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null); return buf; }
  poke(tex,x,y,w,h,buf){ const gl=this.gl; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,tex); gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,w,h,gl.RGBA,buf instanceof Float32Array?gl.FLOAT:gl.UNSIGNED_BYTE,buf); }
  readSrc(x,y,w,h,lv=0){ if(this.isRaw&&this.half) return this.peek(this.src,x,y,w,h,lv,new Float32Array(w*h*4)); return Float32Array.from(this.peek(this.src,x,y,w,h,lv,new Uint8Array(w*h*4)),v=>v/255); }
  writeSrc(x,y,w,h,d){ this.poke(this.src,x,y,w,h,this.isRaw&&this.half?d:Uint8Array.from(d,v=>Math.max(0,Math.min(255,v*255+.5)))); }
  touchSrc(){ const gl=this.gl; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.generateMipmap(gl.TEXTURE_2D);
    let lv=0, w=this.w, h=this.h; while(Math.max(w,h)>640){ lv++; w=Math.max(1,w>>1); h=Math.max(1,h>>1); }
    const d=this.readSrc(0,0,w,h,lv), L=new Float32Array(w*h); for(let i=0;i<L.length;i++) L[i]=d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722; this.setGuide(L,w,h); }
  // AI 노이즈 제거의 차이값. 8비트이고 128이 0, 끝값이 ±scale이다
  startRes(scale){ const gl=this.gl; this.dropRes(); while(gl.getError()); const t=this.newTex(7,true); gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(this.w,this.h))),gl.RGBA8,this.w,this.h);
    if(gl.getError()){ gl.deleteTexture(t); throw new Error('memory'); } this.res=t; this.resScale=scale; this.resOn=false; }
  readRes(x,y,w,h){ return this.peek(this.res,x,y,w,h,0,new Uint8Array(w*h*4)); }
  writeRes(x,y,w,h,d){ this.poke(this.res,x,y,w,h,d); }
  touchRes(){ const gl=this.gl; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.res); gl.generateMipmap(gl.TEXTURE_2D); this.resOn=true; }
  dropRes(){ if(this.res) this.gl.deleteTexture(this.res); this.res=null; this.resOn=false; }
  // 회전, 기울기, 원근, 렌즈 교정을 적용한 틀. w,h: 크기(px), cx,cy: 가운데가 옮겨진 거리, H: 틀에서 원본 방향으로 가는 3×3
  // 빈 모서리가 없도록 안쪽만 쓴다
  frame(P) {
    const key=[P.rot,P.flip,P.angle,P.pv,P.ph,P.pf,P.lens,P.dist,P.lvig,this.w,this.h].join(); if(key===this.geoKey) return this.geo;
    const odd=P.rot%2, w=odd?this.h:this.w, h=odd?this.w:this.h, hd=Math.hypot(w,h)/2, t=P.angle*Math.PI/180, c=Math.cos(t), s=Math.sin(t);
    let O=P.flip?[-1,0,0,0,1,0,0,0,1]:[1,0,0,0,1,0,0,0,1]; for(let i=0;i<P.rot;i++) O=mul([0,1,0,-1,0,0,0,0,1],O);
    const H=mul(O,mul(tilt(P,true),[c,s,0,-s,c,0,0,0,1])), L=[...(P.lens&&this.lens?.d||ONE)], V=[...(P.lens&&this.lens?.v||ONE)];
    L[1]-=(P.dist||0)*.0016; V[1]+=(P.lvig||0)*(P.lvig>0?.015:.007);
    const g=this.geo={w,h,cx:0,cy:0,H,L,V,hd}, bent=L.some((v,i)=>v!==ONE[i]); this.geoKey=key;
    if(!bent&&!P.pv&&!P.ph){ const k=Math.cos(Math.abs(t))+Math.max(w/h,h/w)*Math.sin(Math.abs(t)); g.w=w/k; g.h=h/k; return g; }
    // 틀의 둘레가 모두 사진 안에 들어오는 가장 큰 크기를 찾고, 원근이 있으면 가운데도 옮겨 본다
    const n=bent?12:1, edge=[]; for(let i=0;i<n;i++){ const a=i*2/n-1; edge.push([a,-1],[1,a],[-a,1],[-1,-a]); }
    const X=this.w/2/hd*1.000001, Y=this.h/2/hd*1.000001, W=w/2/hd, Z=h/2/hd;
    const inside=(k,x,y)=>edge.every(([a,b])=>{ const p=this.lay(g,a*W*k+x,b*Z*k+y); return p&&Math.abs(p[0])<=X&&Math.abs(p[1])<=Y; });
    const size=(x,y)=>{ let lo=0, hi=3; for(let i=0;i<22;i++){ const m=(lo+hi)/2; if(inside(m,x,y)) lo=m; else hi=m; } return lo; };
    const M=tilt(P), u=M[2]/M[8], v=M[5]/M[8]; // 사진 가운데가 옮겨 간 자리에서 시작한다
    let x=c*u-s*v, y=s*u+c*v, k=size(x,y); if(P.pv||P.ph) for(let d=.16;d>.002;d/=2) for(let again=true;again;){ again=false; for(const [a,b] of [[d,0],[-d,0],[0,d],[0,-d]]){ const v=size(x+a,y+b); if(v>k+1e-5){ k=v; x+=a; y+=b; again=true; } } }
    g.w=w*k; g.h=h*k; g.cx=x*hd; g.cy=y*hd; return g;
  }
  // 틀의 점(대각선 절반이 1)이 원본 방향에서 놓이는 자리
  lay(g,x,y){ const H=g.H, z=H[6]*x+H[7]*y+H[8]; if(z<.05) return null; const a=(H[0]*x+H[1]*y+H[2])/z, b=(H[3]*x+H[4]*y+H[5])/z, r2=a*a+b*b, k=poly(g.L,r2); return k+2*r2*(g.L[1]+r2*(2*g.L[2]+r2*3*g.L[3]))<.05?null:[a*k,b*k]; } // 왜곡식이 되접히는 곳은 쓰지 않는다
  // 자르기 틀 안의 자리(0~1)와 원본 사진의 자리(0~1)를 오간다. 마스크와 지우개가 쓴다
  toSrc(P,x,y,crop=P.crop){ const g=this.frame(P), p=this.lay(g,((crop.x+x*crop.w-.5)*g.w+g.cx)/g.hd,((crop.y+y*crop.h-.5)*g.h+g.cy)/g.hd); return p?[p[0]*g.hd/this.w+.5,p[1]*g.hd/this.h+.5]:[NaN,NaN]; }
  fromSrc(P,u,v,crop=P.crop){
    const g=this.frame(P), H=g.H, a=(u-.5)*this.w/g.hd, b=(v-.5)*this.h/g.hd, r=Math.hypot(a,b); let q=r;
    for(let i=0;i<12;i++){ const e=1e-4, f=t=>t*poly(g.L,t*t)-r, d=(f(q+e)-f(q-e))/(2*e); q=Math.max(0,Math.min(3,q-f(q)/(d||1))); }
    const m=r?q/r:1, X=a*m, Y=b*m, [A,B,C,D,E,G,I,J,K]=H, // 역행렬을 곱한다
      x=(E*K-G*J)*X+(C*J-B*K)*Y+(B*G-C*E), y=(G*I-D*K)*X+(A*K-C*I)*Y+(C*D-A*G), z=(D*J-E*I)*X+(B*I-A*J)*Y+(A*E-B*D);
    return [((x/z*g.hd-g.cx)/g.w+.5-crop.x)/crop.w,((y/z*g.hd-g.cy)/g.h+.5-crop.y)/crop.h];
  }
  outSize(P,full){ const f=this.frame(P), c=full?FULL:P.crop; return {w:Math.max(1,Math.round(f.w*c.w)),h:Math.max(1,Math.round(f.h*c.h))}; }
  uniforms(P,crop,flip) {
    const gl=this.gl,l=this.loc,f=this.frame(P),v=(n,a)=>gl.uniform4f(l[n],...a), ca=P.ca?this.fringe:null;
    gl.useProgram(this.pr); gl.uniformMatrix3fv(l.uH,true,f.H); gl.uniform2f(l.uCen,f.cx,f.cy);
    v('uLens',f.L); v('uVg',f.V); v('uCaR',ca?.r||ONE); v('uCaB',ca?.b||ONE); gl.uniform1i(l.uCa,ca?1:0);
    gl.uniform4f(l.uCrop,crop.x,crop.y,crop.w,crop.h); gl.uniform2f(l.uFrame,f.w,f.h); gl.uniform2f(l.uSize,this.w,this.h);
    gl.uniform1f(l.uBase,this.base); gl.uniform1f(l.uFlip,flip?1:0);
    for(const k in U) gl.uniform1f(l[k],P[U[k][0]]*U[k][1]);
    gl.uniform1f(l.uAi,this.resOn?(P.ai||0)/100*this.resScale*255/127:0); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.resOn?this.res:this.src);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.gf);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D,P.glow>0&&this.gl1||this.src);
  }
  // 그리기 전에 한 번: 색수차를 재고, 글로우에 쓸 흐린 그림을 만든다
  prepare(P) {
    if(P.ca&&!this.fringe) this.fringe=this.lens?.r?{r:this.lens.r,b:this.lens.b}:self.PhotoFringe?.(this,P)||{r:ONE,b:ONE};
    if(!(P.glow>0)) return;
    const gl=this.gl, S=320, f=this.frame(P), k=S/Math.max(f.w,f.h), w=Math.max(8,Math.round(f.w*k)), h=Math.max(8,Math.round(f.h*k)), F=this.half;
    if(!this.blur){ const p=this.blur=gl.createProgram(); gl.attachShader(p,this.shader(gl.VERTEX_SHADER,VERT)); gl.attachShader(p,this.shader(gl.FRAGMENT_SHADER,BLUR)); gl.bindAttribLocation(p,0,'p'); gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p,'uT'),6); this.bl={d:gl.getUniformLocation(p,'uD'),pick:gl.getUniformLocation(p,'uPick')}; this.gfb=gl.createFramebuffer(); }
    if(this.gw!==w||this.gh!==h){ gl.deleteTexture(this.gl1||null); gl.deleteTexture(this.gl2||null); this.gw=w; this.gh=h;
      for(const n of ['gl1','gl2']){ this[n]=this.newTex(6,false); gl.texImage2D(gl.TEXTURE_2D,0,F?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,F?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null); } }
    const to=t=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.gfb); gl.disable(gl.SCISSOR_TEST); gl.viewport(0,0,w,h); 
    this.uniforms({...P,glow:0,vig:0,grain:0,shp:0,nl:0,nc:0,fp:0,fg:0},FULL,false); to(this.gl1); gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(this.blur); gl.activeTexture(gl.TEXTURE6); const r=S*(.02+.0013*(P.glr??50));
    for(const [a,b,x,y,pick] of [[this.gl1,this.gl2,r/w,0,1],[this.gl2,this.gl1,0,r/h,0]]){ to(b); gl.bindTexture(gl.TEXTURE_2D,a); gl.uniform2f(this.bl.d,x,y); gl.uniform1i(this.bl.pick,pick); gl.drawArrays(gl.TRIANGLES,0,3); }
    gl.useProgram(this.pr); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  // 화면에 그리기. box: 캔버스 안에서 사진이 놓일 자리(기기 픽셀)
  draw(P,box,full) {
    const gl=this.gl; if(this.src) this.prepare(P); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,this.canvas.width,this.canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(.149,.149,.153,1); gl.clear(gl.COLOR_BUFFER_BIT);
    if(!this.src) return;
    const y=this.canvas.height-box.y-box.h;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(box.x,y,box.w,box.h); gl.viewport(box.x,y,box.w,box.h);
    this.uniforms(P,full?FULL:P.crop,true); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.SCISSOR_TEST);
  }
  // 화면 밖에서 W×H로 그렸을 때의 (tx,ty,w,h) 조각을 읽는다. 0행이 사진의 위쪽이다.
  read(P,W,H,tx=0,ty=0,w=W,h=H,ready) {
    const gl=this.gl; if(!ready) this.prepare(P); gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
    if(this.fw<w||this.fh<h){ if(this.ft)gl.deleteTexture(this.ft); this.fw=Math.max(w,this.fw); this.fh=Math.max(h,this.fh);
      this.ft=this.newTex(2,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,this.fw,this.fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.ft,0); }
    gl.viewport(-tx,-ty,W,H); this.uniforms(P,P.crop,false); gl.drawArrays(gl.TRIANGLES,0,3);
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
          x.putImageData(new ImageData(this.read(P,W,H,tx,ty,tw,th,i>0),tw,th),tx,ty); onProgress?.(++i/n); await new Promise(r=>setTimeout(r)); }
        return {canvas:c,reduced:!maxEdge&&f<1}; }
      if(W*H<1e6) throw new Error('canvas'); c.width=c.height=0; f*=.8;
    }
  }
};
self.PhotoEngine.tilt=tilt; self.PhotoEngine.F=F;
}

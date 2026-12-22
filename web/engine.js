// 포토잼 보정 엔진. 화면 표시와 저장이 같은 셰이더를 쓰므로 결과가 같다.
// 원본 픽셀은 바꾸지 않고, 보정값(params)만으로 매번 다시 그린다.
{
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uGF;
uniform vec4 uCrop; uniform mat2 uM; uniform vec2 uFrame, uSize; uniform float uPx;
uniform float uBase,uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uCla,uShp,uVig,uGrain;
const vec3 LW = vec3(.2126,.7152,.0722);
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 toGam(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 shoulder(vec3 x, float k){ if(k>.999) return x; return mix(x, k+(1.-k)*(1.-exp(-(x-k)/(1.-k))), step(k,x)); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 frame=(uCrop.xy+vUV*uCrop.zw-.5)*uFrame;
  vec2 uv=uM*frame/uSize+.5;
  vec3 c=texture(uSrc,uv).rgb;
  float L=dot(c,LW);
  if(uShp>0.){
    vec2 d=uPx/uSize;
    float b=dot(texture(uSrc,uv+vec2(d.x,0)).rgb+texture(uSrc,uv-vec2(d.x,0)).rgb
      +texture(uSrc,uv+vec2(0,d.y)).rgb+texture(uSrc,uv-vec2(0,d.y)).rgb,LW)*.25;
    c=max(c+clamp((L-b)*uShp*2.2,-.15,.15),0.);
  }
  vec2 ab=texture(uGF,uv).rg;
  float base=clamp(ab.x*L+ab.y,0.,1.);
  vec3 lin=toLin(c);
  vec3 wb=vec3(exp2(uTemp*.55+uTint*.12),exp2(-uTint*.28),exp2(-uTemp*.55+uTint*.12));
  lin*=wb/dot(wb,LW);
  float ev=uBase+uExp, gain=exp2(ev);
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
const U = {uExp:['exp',1],uCon:['con',.01],uHi:['hi',.01],uSh:['sh',.01],uWh:['wh',.01],uBl:['bl',.01],uTemp:['temp',.01],uTint:['tint',.01],
  uSat:['sat',.01],uVib:['vib',.01],uCla:['cla',.01],uShp:['shp',.01],uVig:['vig',.01],uGrain:['grain',.01]};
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

self.PhotoEngine = class {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
    if(!gl) throw new Error('webgl2');
    this.max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);
      if(!gl.getShaderParameter(x,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x};
    const pr=this.pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,VERT)); gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FRAG));
    gl.bindAttribLocation(pr,0,'p'); gl.linkProgram(pr); gl.useProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    this.loc={}; for(const n of ['uSrc','uGF','uCrop','uM','uFrame','uSize','uPx','uBase','uFlip',...Object.keys(U)]) this.loc[n]=gl.getUniformLocation(pr,n);
    gl.uniform1i(this.loc.uSrc,0); gl.uniform1i(this.loc.uGF,1);
    this.fbo=gl.createFramebuffer(); this.fw=this.fh=0;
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
  free(){ const gl=this.gl; if(this.src) gl.deleteTexture(this.src); if(this.gf) gl.deleteTexture(this.gf); this.src=this.gf=null; }
  // 회전과 기울기를 적용한 틀의 크기(px). 기울이면 빈 모서리가 없도록 안쪽만 쓴다.
  frame(P) {
    const odd=P.rot%2, w=odd?this.h:this.w, h=odd?this.w:this.h, t=Math.abs(P.angle)*Math.PI/180;
    const s=Math.cos(t)+Math.max(w/h,h/w)*Math.sin(t);
    return {w:w/s,h:h/s};
  }
  outSize(P,full){ const f=this.frame(P), c=full?FULL:P.crop; return {w:Math.max(1,Math.round(f.w*c.w)),h:Math.max(1,Math.round(f.h*c.h))}; }
  uniforms(P,crop,outW,flip) {
    const gl=this.gl,l=this.loc,f=this.frame(P),t=P.angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
    const inv=(x,y)=>{ let a=c*x+s*y,b=-s*x+c*y; if(P.flip)a=-a; for(let i=0;i<P.rot;i++)[a,b]=[b,-a]; return [a,b]; };
    gl.uniformMatrix2fv(l.uM,false,[...inv(1,0),...inv(0,1)]);
    gl.uniform4f(l.uCrop,crop.x,crop.y,crop.w,crop.h); gl.uniform2f(l.uFrame,f.w,f.h); gl.uniform2f(l.uSize,this.w,this.h);
    gl.uniform1f(l.uPx,Math.max(1,f.w*crop.w/outW)); gl.uniform1f(l.uBase,this.base); gl.uniform1f(l.uFlip,flip?1:0);
    for(const k in U) gl.uniform1f(l[k],P[U[k][0]]*U[k][1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.gf);
  }
  // 화면에 그리기. box: 캔버스 안에서 사진이 놓일 자리(기기 픽셀)
  draw(P,box,full) {
    const gl=this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,this.canvas.width,this.canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(.149,.149,.153,1); gl.clear(gl.COLOR_BUFFER_BIT);
    if(!this.src) return;
    const y=this.canvas.height-box.y-box.h;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(box.x,y,box.w,box.h); gl.viewport(box.x,y,box.w,box.h);
    this.uniforms(P,full?FULL:P.crop,box.w,true); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.SCISSOR_TEST);
  }
  // 화면 밖에서 W×H로 그렸을 때의 (tx,ty,w,h) 조각을 읽는다. 0행이 사진의 위쪽이다.
  read(P,W,H,tx=0,ty=0,w=W,h=H) {
    const gl=this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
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

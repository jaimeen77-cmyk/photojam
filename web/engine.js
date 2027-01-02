// 포토잼 보정 엔진. 화면 표시와 저장이 같은 셰이더를 쓰므로 결과가 같다.
// 원본 픽셀은 바꾸지 않고, 보정값(params)만으로 매번 다시 그린다.
{
const MASKS = 16, EYES = 16; // 사진 한 장에 만들 수 있는 마스크와 고칠 수 있는 눈의 수
const COLOR = `const vec3 LW = vec3(.2126,.7152,.0722);
vec3 toLin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
`;
// 사람 눈에 고른 색 공간(OKLab). 마스크에서 비슷한 색을 찾을 때 쓴다.
const LAB = `vec3 lab(vec3 c){ c=max(c,0.); vec3 l=pow(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),vec3(1./3.));
  return vec3(dot(l,vec3(.2104542553,.793617785,-.0040720468)),dot(l,vec3(1.9779984951,-2.428592205,.4505937099)),dot(l,vec3(.0259040371,.7827717662,-.808675766))); }
`;
// OKLab에서 되돌리기와 포인트 색상: 고른 색(uPtA: OKLab 값, 범위)과 비슷한 색만 바꾼다(uPtB: 색조, 채도, 휘도, 분산)
const POINTS = 6, STARS = 12;
const POINT = `uniform int uPtN,uPtShow; uniform vec4 uPtA[${POINTS}],uPtB[${POINTS}];
vec3 unlab(vec3 q){ vec3 l=vec3(q.x+.3963377774*q.y+.2158037573*q.z,q.x-.1055613458*q.y-.0638541728*q.z,q.x-.0894841775*q.y-1.291485548*q.z); l*=l*l;
  return vec3(dot(l,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(l,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(l,vec3(-.0041960863,-.7034186147,1.707614701))); }
// q에 색 하나를 더 바꾼다. o: 바꾸기 전의 색, t: 고른 색과 범위, k: 바꿀 양. 고른 색과 비슷한 정도를 돌려준다
float point(inout vec3 q, vec3 o, vec4 t, vec4 k){
  float dC=length(o.yz)-length(t.yz), dL=(o.x-t.x)*.5, dH=max(dot(o.yz-t.yz,o.yz-t.yz)-dC*dC,0.), w=1.-smoothstep(t.w*.4,t.w,sqrt(dL*dL+dC*dC*.5+dH*2.5));
  if(k.w<0.) q=mix(q,vec3(t.x+(q.x-t.x)*.5,t.yz),min(-k.w*w,1.)); else q+=(q-t.xyz)*vec3(.35,1.,1.)*k.w*w;
  float a=k.x*w*.9, C=cos(a), S=sin(a); q.yz=vec2(C*q.y-S*q.z,S*q.y+C*q.z)*max(1.+k.y*w,0.); q.x+=k.z*w*.18; return w; }
vec3 points(vec3 c){ vec3 o=lab(toLin(clamp(c,0.,1.))), q=o; float see=0.;
  for(int i=0;i<uPtN;i++){ float w=point(q,o,uPtA[i],uPtB[i]); if(i==uPtShow) see=w; }
  if(uPtShow>=0) return mix(vec3(dot(c,LW)*.6+.1),c,see);
  return q==o?c:toGam(unlab(q)); }
`;
// 효과 탭의 값들. 네 개씩 묶어 uFx로 보내고, 셰이더에서는 f_이름으로 읽는다. [이름, 값이 없을 때]. 모두 0.01을 곱한 값이다
const FX=[['ss',0],['sra',0],['srl',50],['srn',50],['srw',30],['srk',30],['srs',40],['srf',50],['sro',50],['tw',0],['twt',0],['atm',0],['att',0],['atd',50],['atb',60],['ml',0],['mls',40],['mln',8],['mlr',0],['mlw',20],['mlf',30],['my',0],['mys',0],['myw',0],['lga',0],['lgt',0],['lgs',50],['lgb',0],['lgc',0],['lgw',0],['gls',1],['glt',50],['glw',0],['gld',0],['glf',30],['vhl',0],['crs',100],['bw',0]];
const FXON=['ss','sra','tw','atm','ml','my','lga'], FXOFF={...Object.fromEntries([...FXON,'glow'].map(k=>[k,0])),maskFx:0}; // 0이면 아무것도 하지 않는 세기 막대들. maskFx가 0이면 마스크에 든 효과도 끈다
const FXDEF=`uniform vec4 uFx[${FX.length+3>>2}];
`+FX.map(([k],i)=>`#define f_${k} uFx[${i>>2}].${'xyzw'[i&3]}`).join('\n')+'\n';
// uGl은 흐린 그림 네 장을 이어 붙인 것이다. 0: 광선, 1: 사진 전체를 흐린 것, 2: 해에서 뻗는 빛, 3: 안개가 낄 자리
// 마스크마다 주는 색상 혼합, 포인트 색상, 신비로운 효과, 글로우. 값이 많아 uniform 대신 작은 그림(uMd)에 담는다. 한 줄이 마스크 하나다
// 0~7: 색마다 색조, 채도, 휘도(0의 w: 색상 혼합을 쓰는지, 1의 w: 포인트 색상의 수, 2의 w: 마스크 번호)  8: 신비로운 효과의 세기, 어두운 곳, 따뜻함, 흐린 그림 번호
// 9: 글로우의 세기, 종류, 밝기, 대비  10: 따뜻함, 흐린 그림 번호  11~: 포인트 색상의 uPtA, 그다음 uPtB. uMs: 부드럽게 값마다 사진 전체를 흐린 것
const MD=11+POINTS*2, MFX={mix:[0,1,2,3,4,5,6,7].flatMap(i=>['hue'+i,'sa'+i,'lu'+i]),my:['my','mys','myw'],lga:['lga','lgt','lgs','lgb','lgc','lgw']};
const mfx=(P,soft)=>(P.masks||[]).slice(0,MASKS).map((m,i)=>({i,a:m.adj,k:(m.amt??100)/100,off:m.off})).filter(({a,k,off})=>!off&&k>0&&((P.maskFx!==0&&(a.my>0||a.lga>0))||!soft&&(a.pts?.length||MFX.mix.some(n=>a[n]))));
const MFXGLSL = `uniform sampler2D uMd; uniform highp sampler2DArray uMs; uniform int uMfN;
vec4 md(int x, int j){ return texelFetch(uMd,ivec2(x,j),0); }
float maskAt(int j){ return texture(uMask,vec3(uv,md(2,j).w)).r; }
vec3 maskColor(vec3 c){ if(uPtShow<0) for(int j=0;j<uMfN;j++){ float w=maskAt(j); if(w<=0.) continue;
    if(md(0,j).w>0.){ vec3 k[8]; for(int i=0;i<8;i++) k[i]=max(md(i,j).rgb*w,-1.); c=mixer(c,k); }
    int n=int(md(1,j).w+.5); if(n>0){ vec3 o=lab(toLin(clamp(c,0.,1.))), q=o; for(int i=0;i<n;i++) point(q,o,md(11+i,j),md(${11+POINTS}+i,j)*w); if(q!=o) c=toGam(unlab(q)); } }
  return c; }
`;
const FXGLSL = `uniform vec4 uStar[${STARS}]; uniform int uStarN; uniform vec3 uSun; // uSun: 틀에서의 해의 자리, 해가 보이는지
vec3 soft(vec2 p, int q){ vec2 h=1./vec2(textureSize(uGl,0)); return textureLod(uGl,(clamp(p,h,1.-h)+vec2(q&1,q>>1))*.5,0.).rgb; }
vec3 screen(vec3 a, vec3 b){ return 1.-(1.-min(a,1.))*(1.-clamp(b,0.,1.)); }
vec3 warm(float w){ return vec3(1.+.3*w,1.+.04*w,1.-.42*w); }
float clouds(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+19.7; a*=.5; } return s/.9375; }
// 신비로운 효과와 글로우. b: 흐린 사진, k: 세기
vec3 mystic(vec3 c, vec3 b, float k, float dark, float wm){ vec3 v=mix(2.*c*b,1.-2.*(1.-c)*(1.-b),step(.5,b)); v=screen(v,b*b*.28); float y=dot(v,LW); v=mix(vec3(y),v,1.18); v+=dark*.22*(1.-y)*(1.-y)*(dark>0.?vec3(1):v*2.); return mix(c,clamp(v*mix(vec3(1),warm(wm),.5),0.,1.),k*.8); }
vec3 gloss(vec3 c, vec3 b, float k, int t, float br, float con, float wm){ b=clamp((b*warm(wm*.6)-.5)*(1.+con*.8)+.5+br*.25,0.,1.); vec3 v;
  if(t==0) v=mix(c,b,.5)+.06*b; else if(t==1) v=screen(c,b*b*.75); else { vec3 x=screen(c,c), z=screen(b,b); v=x*z; if(t==3) v=mix(v,screen(c,b*.5),.5); }
  return mix(c,clamp(v,0.,1.),k); }
vec3 effects(vec3 c, vec2 fuv, vec2 frame){
  float big=max(uFrame.x,uFrame.y); vec2 p=frame/big; // p: 긴 변이 1인 자리
  if(f_tw>0.){ // 해 진 뒤의 푸른 하늘빛. 밝은 불빛과 지평선 쪽에는 따뜻한 빛을 남긴다
    float y=dot(c,LW), lit=smoothstep(.72,1.,y)*smoothstep(.02,.2,c.r-c.b+.1), up=1.-fuv.y; vec3 t=mix(vec3(.86,.72,.96),vec3(.56,.72,1.12),smoothstep(.25,.95,up))*mix(vec3(1),warm(f_twt),.6);
    vec3 n=c*t; n=mix(vec3(dot(n,LW)),n,1.2); n=n*.93+vec3(.012,.014,.05)*(1.-y); c=mix(c,mix(n,c*vec3(1.06,.95,.78),lit),f_tw*.85); }
  if(f_atm>0.){ // 멀리 있는 곳(사진의 위쪽, 이미 뿌연 곳)일수록 짙게 낀다
    int t=int(f_att*100.+.5); vec3 h=soft(fuv,3); float far=clamp(h.r*.75+(1.-fuv.y)*.45,0.,1.), d=smoothstep(f_atd*.7-.35,f_atd*.7+.45,far);
    float n=clouds(p*vec2(3.,7.)+3.), k=t==0?mix(.55,1.,n)*d:t==1?smoothstep(.32,.72,clouds(p*vec2(1.6,11.)+7.))*mix(.25,1.,smoothstep(.0,.75,fuv.y))*mix(.5,1.,d):t==2?mix(.35,.6,d):d*.85;
    vec3 fog=(t==3?vec3(.93,.86,.76):vec3(.9,.93,.96))*mix(.35,1.04,f_atb); fog=mix(fog,fog*(.4+h.g),.35); c=mix(c,fog,min(k*f_atm,1.)*.92); }
  if(f_sra>0.){ vec2 d=p-uSun.xy; float r=length(d), m=mix(1.7,7.,f_srn), amp=pow(f_sra,1.2)*mix(.35,1.,uSun.z)*mix(1.7,2.5,f_srk); vec2 u=d/max(r,1e-4), way=soft(fuv,2).rg; // 방향(u)으로 무늬를 만들어서 한 바퀴 돌아도 이어진다
    // h: 방향마다 빛이 얼마나 잘 뚫고 오는지. 굵은 결에 가는 결을 얹고 해 둘레의 실제 밝고 어두운 모양(way.g)을 섞는다. 번짐(srf)만큼 옆 각도와 섞어서 경계를 풀고, 해에서 멀수록 가는 결을 줄인다
    float k1=mix(.75,.5,f_srf), k2=mix(.6,.2,f_srf)*mix(1.,.45,smoothstep(0.,.5,r)), h=0., e=mix(.12,.26,f_srf), t=mix(.7,.42,f_srk);
    for(int i=-2;i<=2;i++){ vec2 q=normalize(u+vec2(-u.y,u.x)*float(i)*mix(.13,.05,f_srn)*f_srf)*m; h+=(noise(q+50.)+noise(q*2.1+90.)*k1+noise(q*4.6+20.)*k2)*(i==0?.3:abs(i)==1?.23:.12); }
    h=mix(h/(1.+k1+k2),way.g,.2);
    // 빛줄기 사이에도 옅은 빛(v)이 깔린다. 해 바로 둘레와 광선 수 0에서는 줄기 없이 고르게 퍼진다
    float v=mix(.04,.42,f_srk)+.06*f_srf, ray=mix(mix(.35,.8,f_srk),mix(v,1.,smoothstep(t-e,t+e,h)),smoothstep(0.,.25,f_srn)*smoothstep(0.,.16,r+.03));
    float R=mix(.2,.72,f_srl)*mix(.8,1.1,f_srk)*mix(1.,mix(.72,1.25,noise(u*m*.8+130.)),smoothstep(0.,.25,f_srn)), near=exp(-pow(r/R,1.8)), s=mix(.012,.075,f_srs), light=ray*near*mix(way.r,1.,.6+.35*f_srk);
    // 전체 모습(sro): 빛이 안 닿는 곳. 작으면 어둡고 진하게, 크면 뿌옇고 밝게
    float off=(1.-min(light*1.5,1.))*f_sra, lo=max(1.-2.*f_sro,0.), hi=max(2.*f_sro-1.,0.); c=clamp(c,0.,1.);
    c-=c*(1.-c)*off*(.4*(1.-hi)+.9*lo); if(lo>0.){ float y=dot(c,LW); c=clamp(mix(vec3(y),c,1.+.15*lo*off),0.,1.); c=mix(c,c*c*(3.-2.*c),lo*off*.7); }
    c=mix(c,vec3(.8,.79,.77),hi*f_sra*(.16+.3*near));
    // 빛은 새하얗게 날아가기 전에 멈춰서(z) 뒤의 사진이 비치고, 해의 자리만 하얗게 넘친다. 해도 테두리 없이 번진 빛이다
    vec3 col=f_srw>0.?vec3(1.,1.-.4*f_srw,1.-.95*f_srw):vec3(1.+.8*f_srw,1.+.35*f_srw,1.); vec3 g=exp(-max(col,.06)*amp*light), z=vec3(.96,.94,.91); c=max(c,mix(z,c,g)); c=1.-(1.-c)*exp(-max(col,.06)*amp*(exp(-r*r/(s*s))+.3*exp(-r/(s*2.5)))); }
  if(f_ml>0.) for(int i=0;i<uStarN;i++){ vec4 q=uStar[i]; vec2 d=p-q.xy; float r=length(d), R=mix(.03,.34,f_mls)*q.z; if(r>R) continue;
    float n=max(floor(f_mln*100.+.5),2.), st=6.2831853/n, a=mod(atan(d.y,d.x)+f_mlr*3.14159265+st*.5,st)-st*.5, w=R*mix(.006,.035,f_mlf), al=r*cos(a), pe=r*sin(a), e=1.-r/R;
    float I=exp(-pe*pe/(w*w*(.25+e)))*exp(-al/R*3.6)*e*1.3+exp(-r*r/(R*R*.006))*1.1+exp(-r/R*7.)*.22*e; c=screen(c,warm(f_mlw)*I*f_ml*q.w); }
  if(f_my>0.) c=mystic(c,soft(fuv,1),f_my,f_mys,f_myw);
  for(int j=0;j<uMfN;j++){ vec4 a=md(8,j); if(a.x>0.) c=mystic(c,texture(uMs,vec3(fuv,a.w)).rgb,min(a.x*maskAt(j),1.),a.y,a.z); }
  if(f_lga>0.) c=gloss(c,soft(fuv,1),f_lga,int(f_lgt*100.+.5),f_lgb,f_lgc,f_lgw);
  for(int j=0;j<uMfN;j++){ vec4 a=md(9,j), e=md(10,j); if(a.x>0.) c=gloss(c,texture(uMs,vec3(fuv,e.y)).rgb,min(a.x*maskAt(j),1.),int(a.y+.5),a.z,a.w,e.x); }
  if(uGlow>0.){ int t=int(f_gls*100.+.5); vec3 b=soft(fuv,0); vec3 k=t==2?vec3(1.5,.42,.16):vec3(1); k*=warm(f_glw);
    if(t==0) c=mix(c,c*.86+b*.42+.02,uGlow*.8); vec3 l=toLin(clamp(c,0.,1.)); if(t==2) k*=1.-.6*smoothstep(.55,.95,dot(c,LW)); l=1.-(1.-l)*(1.-min(b*k*uGlow*(t==0?.7:t>2?2.6:1.6),1.)); c=toGam(l); }
  return c;
}
`;
// 피부 보정. 사진을 얼굴 크기에 맞춘 굵기로 나눠(결, 잔 얼룩, 큰 얼룩, 얼굴빛) 굵기마다 따로 줄인다.
// uSkin: 피부만 남긴 사진(색×세기, 세기)과 그 축소본. 세기로 나눠 읽으므로 머리카락이나 배경의 색이 섞이지 않는다.
// uSkinAt: 층 0은 자리마다 얼굴 피부, 몸 피부, 눈 밑, 미간의 세기. uSkinF: 눈 모양 때문에 읽을 자리가 옮겨지는 거리(rg)와, 얼굴 너비(원본 픽셀)를 log2로 담은 값(b)
// uSkA: 부드럽게, 질감, 모공, 잡티  uSkB: 주근깨, 톤 고르게, 번들거림, 밝기  uSkC: 미간, 다크서클, 몸에도, 켜짐
const SKIN = `vec3 skTap(vec2 px, float sig){ vec4 s=textureLod(uSkin,uv+px/uSize,max(0.,log2(sig/uSkPx))); return s.rgb/max(s.a,1e-4); }
vec3 skWide(float sig){ vec4 s=vec4(0); float l=max(0.,log2(sig*.8/uSkPx));
  for(int i=0;i<14;i++){ vec2 o=disc(i,14.); s+=textureLod(uSkin,uv+o*sig*2.1/uSize,l)*exp(-dot(o,o)*2.2); } return s.rgb/max(s.a,1e-4); }
float skDark(vec3 c){ return dot(c,LW)-.7*(c.r-c.g); } // 어둡거나 붉을수록 작다
// 둘레가 거의 다 자기보다 밝은 점이면 (둘레의 색, 점인 정도). 그늘의 경계는 둘레의 한쪽이, 주름과 윤곽선은 마주 보는 양쪽이 어두워서 걸리지 않는다
vec4 skSpot(vec3 b, float r, float lo, float hi, bool wide){ vec3 s=vec3(0); float n=0., v=skDark(b), ln=0., dv=0., ks[12];
  for(int i=0;i<12;i++){ float a=float(i)*.5235988; vec4 t=textureLod(uSkin,uv+vec2(cos(a),sin(a))*r/uSize,max(0.,log2(r*.3/uSkPx))); vec3 q=t.rgb/max(t.a,1e-4)*uSkinGain; float k=smoothstep(lo,hi,skDark(q)-v)*step(.05,t.a); s+=q*k; n+=k; ks[i]=k; dv+=(skDark(q)-v)*k; }
  float di=0.; if(wide) for(int i=0;i<6;i++){ float a=float(i)*1.0471976+.26; di+=skDark(skTap(vec2(cos(a),sin(a))*r*.62,r*.2)*uSkinGain)-v; } // 완만하게 파인 그늘은 가까운 둘레와 차이가 작다
  for(int i=0;i<6;i++) ln=max(ln,(1.-ks[i])*(1.-ks[i+6]));
  return vec4(s/max(n,1e-3),smoothstep(.55,.8,n/12.)*(1.-smoothstep(.1,.5,ln))*(wide?smoothstep(.42,.62,di/6./max(dv/max(n,1e-3),1e-4)):1.)); }
float skNear(vec3 d, float t){ return exp(-dot(d,d)/(t*t)); } // 크게 다른 곳(이목구비의 윤곽)은 남긴다
// uSkinAt의 층 1~4(more면 있다). 1: 흰자, 눈동자, 눈썹, 입안  2: 이마, 수염, 머리카락, 옷  3: 입술, 볼, 눈두덩, 아이라인  4: 음영, 하이라이트, 머리선
// 늘어난 값은 uMd의 마지막 줄에 담는다(SkinEngine.row). 휴대폰은 uniform 자리가 모자란다
vec4 pk(int i){ return texelFetch(uMd,ivec2(i,${MASKS}),0); }
vec4 skAt(int i){ return texture(uSkinAt,vec3(uv,float(i))); }
vec3 skin(vec3 c0){
  vec4 m=skAt(0); float bw=min(m.g,textureLod(uSkin,uv,0.).a), w=max(m.r,bw); if(w<.004) return c0;
  // bd: 이 자리가 몸 피부인 정도. 몸에 적용하지 않으면 얼굴 피부의 값만 뺀다
  float bd=bw/(bw+m.r+1e-4), z=mix(1.,uSkC.z,bd), F=exp2(texture(uSkinF,uv).b*16.), G=uSkinGain; vec3 c=c0*G;
  vec4 A=uSkA*z, B=uSkB*z, s1=pk(1), s2=pk(2), s3=pk(3), p=s2.w>0.?skAt(2):vec4(0);
  A.x=max(A.x,s3.y*bd); B.w+=s3.x*bd; float mole=max(s1.w*(1.-bd),s3.z*bd), sl=s2.x*z, beard=s1.z*p.g*(1.-bd), bag=s1.x*m.b; mole*=1.-min(s1.y*p.r,1.);
  vec3 b1=skWide(.007*F)*G, b2=skWide(.02*F)*G, b3=skWide(.055*F)*G, b4=skWide(.2*F)*G;
  vec3 d0=c-b1, d1=b1-b2, d2=b2-b3; float l2=dot(b2,LW), l4=dot(b4,LW), gl=max(uSkC.x*m.a,s1.y*p.r);
  vec3 sp=vec3(0); float sk=0.; // 점을 지운 자리: 둘레의 색과의 차이, 세기
  if(A.w>0.){ vec4 t=skSpot(b1,.05*F,.012,.035,true); sk=A.w*t.a; sp=(t.rgb-b1)*sk; }
  if(A.w>0.||B.x>0.){ vec3 b0=skTap(vec2(0),.0035*F)*G; vec4 t=skSpot(b0,.024*F,.006,.02,false); float v=skDark(t.rgb)-skDark(b0), k=t.a*max(B.x,A.w*smoothstep(.05,.12,v)); if(k>sk){ sp=(t.rgb-b1)*k; sk=k; } }
  if(mole>0.){ // 점: 가까운 둘레에 아주 어두운 곳이 있는 얼룩만. 가장자리도 함께 지워야 테가 남지 않는다
    vec4 t=skSpot(b1,.05*F,.012,.035,false); float v=skDark(b1); for(int i=0;i<8;i++){ float a=float(i)*.7853982; v=min(v,skDark(skTap(vec2(cos(a),sin(a))*.02*F,.007*F)*G)); } float k=mole*t.a*smoothstep(.06,.13,skDark(t.rgb)-v); if(k>sk){ sp=(t.rgb-b1)*k; sk=k; } }
  d0=mix(d0,clamp(d0,-.012,.012),sk); d2=mix(d2,d1+d2+sp/max(sk,1e-3),sk); d1*=1.-sk;
  d0*=1.-.3*A.x*skNear(d0,.12); d1*=1.-.92*A.x*skNear(d1,.1); d2*=1.-.5*A.x*skNear(d2,.09);
  d0*=1.-.7*sl*skNear(d0,.16); d1*=1.-.95*sl*skNear(d1,.14); d2*=1.-.75*sl*skNear(d2,.12);
  d0*=1.+A.y*(A.y>0.?1.3:.85); d1*=1.+A.y*(A.y>0.?.4:.3);
  d0-=min(dot(d0,LW),0.)*A.z*.85; d1-=min(dot(d1,LW),0.)*A.z*.4;
  d2*=1.-.5*B.y; d0*=1.-.5*gl; d1*=1.-.92*gl; d2*=1.-.8*gl;
  d1*=1.-.6*bag; d2*=1.-.8*bag; d0*=1.-.6*beard; d1*=1.-.85*beard; // 눈밑 지방: 볼록한 곳의 밝은 쪽과 그늘을 함께 편다
  c=b3+(b4-b3)*.55*bag+d2+d1+d0;
  vec3 ch=(b4-l4)-(b2-l2);
  c+=ch*B.y*.75;
  float dk=uSkC.y*m.b; c+=dk*(max(l4-l2,0.)*.85+ch*.6);
  float h=max(dot(b1,LW)-l4-.03,0.), hk=B.z*smoothstep(.0,.12,h); c-=h*B.z*.62+max(dot(d0,LW),0.)*hk*.5; float l=dot(c,LW); c=mix(c,l*(b4/max(l4,.02)),hk*.3);
  if(beard>0.&&pk(10).a>0.){ vec3 t=pk(10).rgb; float y=dot(c,LW); y=mix(y,max(y,l4),.7*beard); c=mix(c,t*y/max(dot(t,LW),.02),.75*beard); }
  if(s2.z>0.&&pk(10).a*pk(11).a>0.) c*=mix(vec3(1.),clamp(pk(10).rgb/max(pk(11).rgb,.02),.5,2.),s2.z*bd);
  if(s2.y>0.) c+=(max(l2-l4,0.)*1.6+.16*smoothstep(-.03,.1,l2-l4)*l2)*s2.y*z*max(1.-c,0.);
  c+=c*max(1.-c,0.)*B.w*.55;
  return mix(c0,max(c,0.)/G,w);
}
vec3 skHue(vec3 t){ return t/max(max(t.r,t.g),max(t.b,.02)); }
// 밝기의 비율(r)은 두고 색만 t로 바꾼다. 밝은 곳은 하얀 쪽으로 간다
vec3 skDye(vec3 t, float r){ return r<1.?t*r:1.-(1.-t)/(1.+(r-1.)*.9); }
// 눈, 입, 머리카락, 옷, 화장
vec3 look(vec3 c0){
  vec4 a=skAt(1), b=skAt(2), m=skAt(3), n=skAt(4), s0=pk(0), hr=pk(4), k5=pk(5), k6=pk(6), k7=pk(7), k8=pk(8); if(max(max(max(a.r,a.g),max(a.b,a.a)),max(max(max(b.b,b.a),max(m.r,m.g)),max(max(m.b,m.a),max(max(n.r,n.g),n.b))))<.004) return c0;
  float F=exp2(texture(uSkinF,uv).b*16.), G=uSkinGain; vec3 c=c0*G; float y=dot(c,LW), k;
  vec3 near=srcAt(uv,max(0.,log2(.02*F)))*G, wide=srcAt(uv,max(0.,log2(.07*F)))*G; float yw=dot(wide,LW);
  vec4 s13=pk(13), k14=pk(14), k15=pk(15), s16=pk(16);
  if(s13.x*b.a>0.){ // 옷 주름: 결과 옷의 큰 음영은 두고 그 사이 굵기의 밝기 차이만 편다
    float l1=0., l2=0.; for(int i=0;i<12;i++){ vec2 o=disc(i,12.)/uSize; l1+=dot(srcAt(uv+o*.02*F,max(0.,log2(.009*F))),LW); l2+=dot(srcAt(uv+o*.22*F,max(0.,log2(.07*F))),LW); }
    float q=(l1-l2)/12.*G; c=max(c-q*exp(-q*q*30.)*s13.x*b.a*b.a*.85,0.); y=dot(c,LW); }
  if(k14.a*b.a>0.&&pk(17).a>0.) c=mix(c,skDye(k14.rgb,y/max(dot(pk(17).rgb,LW)*G,.04)),k14.a*b.a);
  if(k15.a*b.b>0.&&pk(12).a>0.) c=mix(c,skDye(k15.rgb,y/max(dot(pk(12).rgb,LW)*G*1.5,.04)),k15.a*b.b*.9);
  if(s13.y*n.b>0.){ // 머리선 채우기: 위쪽의 머리카락을 가져온다. 가장자리는 잔머리처럼 고르지 않게 한다
    vec2 up=s16.xy, ox=uv*uSize, ax=normalize(up*uSize); float g=noise(vec2(dot(ox,vec2(-ax.y,ax.x)),dot(ox,ax)*.12)/(.007*F)), w=smoothstep(.45*g,.45*g+.5,n.b)*(1.-b.b)*s13.y; vec3 t=pk(12).rgb*(.8+.4*g); float got=pk(12).a;
    for(int i=4;i>0;i--){ vec2 e=uv+up*(float(i)*.13+.03*g); if(e.x>0.&&e.y>0.&&e.x<1.&&e.y<1.){ float h=smoothstep(.85,1.,texture(uSkinAt,vec3(e,2.)).b); t=mix(t,srcAt(e,max(0.,log2(length(fwidth(uv)*uSize)))),h); got=max(got,h); } }
    c=mix(c,t*G,w*got); y=dot(c,LW); }
  k=s0.x*a.r*smoothstep(.12,.35,y); c=mix(c,vec3(y),k*.65); c+=c*max(1.-c,0.)*k*.55;
  k=s0.y*a.g; c+=(c-near)*k*.8+c*max(1.-c,0.)*k*.35*smoothstep(.06,.25,y);
  k=max(s0.z,k8.y)*a.b; c+=(c-near)*k*.5; c*=1.-k*.5*(pk(10).a>0.?1.-smoothstep(.45,.8,y/max(dot(pk(10).rgb,LW)*G,.05)):0.); // 피부보다 어두운 눈썹 털만
  k=s0.w*a.a*smoothstep(.2,.4,y)*(1.-smoothstep(.22,.42,(c.r-c.g)/max(c.r,.01))); y=dot(c,LW); c=mix(c,vec3(y),k*.65); c+=c*max(1.-c,0.)*k*.5;
  if(b.b*(hr.x+hr.y)>0.&&pk(12).a>0.){ // 흰머리: 이 사람의 머리 색(pk(12))보다 밝고 색이 옅은 곳
    vec3 t=pk(12).rgb*G; float mx=max(c.r,max(c.g,c.b)), sat=(mx-min(c.r,min(c.g,c.b)))/max(mx,.02), yt=dot(t,LW), g=b.b*smoothstep(.05,.2,y-yt+hr.z*.07)*(1.-smoothstep(.22+hr.z*.1,.45+hr.z*.1,sat));
    c=mix(c,c*max(yt*1.25/max(y,.02),.25),hr.x*g*smoothstep(-.01,.05,y-yw)*.85); c=mix(c,t*(.75+.7*clamp(y/max(yw,.05)-.5,0.,1.5)),hr.y*g*.92); }
  float lip=m.r*(1.-smoothstep(.3,.45,y)*(1.-smoothstep(.12,.24,(c.r-c.g)/max(c.r,.01)))); // 입술 사이로 보이는 이는 뺀다
  k=k5.a*lip; if(k>0.) c=mix(c,k5.rgb*clamp(y/max(yw,.05),.35,2.)*mix(1.,yw*1.8,.4),k*.72);
  k=pk(9).x*lip; c+=k*(smoothstep(.0,.14,y-yw)*.4+.04)*max(1.-c,0.);
  c=mix(c,c*skHue(k6.rgb)*1.06,k6.a*m.g*.62);
  c=mix(c,c*mix(skHue(k7.rgb),k7.rgb,.55),k7.a*m.b*.8);
  c*=1.-k8.x*m.a*.86;
  c*=1.-vec3(.2,.27,.3)*k8.z*n.r; c+=c*max(1.-c,0.)*k8.w*n.g*.6;
  return max(c,0.)/G;
}
`;
// full: 포인트 색상과 효과, 인물수정까지 든 것. 셰이더를 준비하는 시간이 길어지므로, 그 기능을 쓸 때만 만든다
const FRAG = full => `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray;
in vec2 vUV; out vec4 o;
uniform sampler2D uSrc, uGF, uGl, uSharp; uniform float uAis; // uSharp: AI 선명 효과가 더할 밝기 차이(web/sharpen.js)
// uH: 틀 좌표(가운데가 0, 대각선 절반이 1)를 원본 방향의 좌표로 옮긴다. uLens, uCaR, uCaB, uVg: 중심에서 거리의 제곱에 대한 다항식
uniform vec4 uCrop; uniform mat3 uH; uniform vec2 uFrame, uCen, uSize; uniform vec4 uLens, uCaR, uCaB, uVg; uniform bool uCa;
uniform sampler2DArray uMask; uniform vec4 uAdj[${MASKS*4}]; uniform int uMaskN,uShow;
uniform float uBase,uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uCla,uShp,uVig,uGrain;
// 카메라 프로필(profile.js). uTo: sRGB → ProPhoto, uHs: 색조·채도·밝기 표, uLk: 노출 뒤에 쓰는 표, uPcv: 톤 곡선. 표의 크기(채도, 색조, 밝기)가 0이면 없는 표다
uniform bool uProf; uniform mat3 uTo,uFrom; uniform highp sampler3D uHs,uLk; uniform vec4 uHsN,uLkN; uniform sampler2D uPcv;
uniform bool uLut; // JPEG에 쓰는 프로필: uHs에 색을 옮길 양이 들어 있다 (PhotoProfile.swap)
uniform float uSrad,uSdet,uSmask,uNl,uNd,uNc,uFp,uFg,uGlow;
uniform float uTex,uDhz,uVmid,uVrnd,uVfe,uGsz,uGfr,uCst;
uniform sampler2D uTone; // 톤 커브: rgb는 채널별, a는 전체
uniform bool uCv,uMix,uGrd,uCal; uniform vec3 uHsl[8]; uniform vec4 uGr[4]; uniform vec2 uGb; uniform mat3 uPrim;
${COLOR}vec3 toGam(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 shoulder(vec3 x, float k){ if(k>.999) return x; return mix(x, k+(1.-k)*(1.-exp(-max(x-k,0.)/(1.-k))), step(k,x)); }
vec4 tone(float x){ return textureLod(uTone,vec2((clamp(x,0.,1.)*255.+.5)/256.,.5),0.); }
// 색 혼합: 빨강, 주황, 노랑, 녹색, 바다색, 파랑, 자주, 자홍의 색조, 채도, 휘도. 회색에는 닿지 않는다
const float HUE[9]=float[9](0.,.5,1.,2.,3.,4.,4.5,5.,6.);
vec3 mixer(vec3 c, vec3 k[8]){
  c=clamp(c,0.,1.); float a=max(c.r,max(c.g,c.b)), b=min(c.r,min(c.g,c.b)), d=a-b, y=dot(c,LW); if(d<.002) return c;
  float h=a==c.r?mod((c.g-c.b)/d+6.,6.):a==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; vec3 q=k[0];
  for(int i=0;i<8;i++) if(h>=HUE[i]&&h<HUE[i+1]) q=mix(k[i],k[(i+1)%8],smoothstep(HUE[i],HUE[i+1],h));
  q*=vec3(smoothstep(0.,.1,d),1.,smoothstep(0.,.35,d/a)*smoothstep(0.,.25,d)); // 색이 옅은 곳은 색조가 들쭉날쭉하므로 약하게
  h=mod(h+q.x*.55+6.,6.); c=b+d*clamp(abs(mod(h+vec3(0,4,2),6.)-3.)-1.,0.,1.); c*=y/max(dot(c,LW),.001);
  c=max(mix(vec3(y),c,1.+q.y),0.); y=clamp(dot(c,LW),.001,.999);
  return c*pow(y,exp2(-q.z*1.3))/y;
}
// 컬러 그레이딩: 어두운, 중간, 밝은 영역과 전체에 색과 밝기를 더한다
vec3 grade(vec3 c){
  float y=clamp(dot(c,LW),.001,.999), p=.5-.3*uGb.x, w=.12+.5*uGb.y, H=smoothstep(p-w,p+w,y), S=1.-H;
  vec4 t=uGr[0]*S+uGr[1]*4.*H*S+uGr[2]*H+uGr[3];
  c*=pow(y,exp2(-t.a*.7))/y; return c+t.rgb*.4*(1.-pow(abs(2.*y-1.),4.));
}
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
${LAB}${full?POINT:''}${FXDEF}float poly(vec4 k, float r2){ return k.x+r2*(k.y+r2*(k.z+r2*k.w)); }
// 원본 픽셀은 모두 이 함수로 읽는다
uniform sampler2D uSkin,uSkinF; uniform sampler2DArray uSkinAt; uniform vec4 uSkA,uSkB,uSkC; uniform float uSkPx,uSkinGain; // 인물수정(SKIN)
uniform sampler2D uRes; uniform vec4 uAi; // AI 노이즈 제거: 원본에 더할 차이값과 세기. 투명도 자리는 굵은 노이즈의 밝기로, 빨강, 초록, 파랑에 똑같이 더한다
// RAW에는 sRGB로 나타낼 수 없는 진한 색이 음수나 1보다 큰 값으로 들어 있다. 프로필을 쓸 때만 살리고, 아니면 자른다
vec3 fit(vec3 c){ return uProf?c:max(c,0.); }
// 적목현상: 눈동자 안(uEye: 가운데와 반지름)에서 붉은 픽셀만 회색으로 바꾸고 uEyeK만큼 어둡게 한다. 눈에 비친 흰 빛은 붉지 않아서 남는다
uniform vec4 uEye[${EYES}]; uniform float uEyeK[${EYES}]; uniform int uEyeN; int eye=-1; // eye: 이 픽셀에서 가장 가까운 눈
float eyeAt(vec2 uv, int i){ return length((uv-uEye[i].xy)*uSize/max(uSize.x,uSize.y)/uEye[i].zw); }
vec3 srcAt(vec2 uv, float lod){ vec3 c=textureLod(uSrc,uv,lod).rgb; if(!uProf) c=clamp(c,0.,1.); if(uAi.r>0.){ vec4 t=(textureLod(uRes,uv,lod)-128./255.)*uAi; c=fit(c+t.rgb+t.a); }
  if(eye>=0){ float k=smoothstep(.1,.28,(c.r-max(c.g,c.b))/max(c.r,.002))*(1.-smoothstep(.84,1.,eyeAt(uv,eye))); c=mix(c,vec3((c.g+c.b)*.5*uEyeK[eye]),k); }
  return c; }
// 색조, 채도, 밝기 표를 찾아 색을 옮긴다 (DNG 규격의 HueSatMap, LookTable). n.w가 1이면 밝기를 sRGB 감마로 바꿔서 찾는다
vec3 table(vec3 c, highp sampler3D t, vec4 n){
  float v=max(c.r,max(c.g,c.b)), d=v-min(c.r,min(c.g,c.b)), h=0.; if(v<=0.) return c;
  if(d>0.) h=(v==c.r?(c.g-c.b)/d:v==c.g?2.+(c.b-c.r)/d:4.+(c.r-c.g)/d)/6.;
  float e=n.w>.5?toGam(vec3(v)).x:v; vec3 q=textureLod(t,vec3((d/v*(n.x-1.)+.5)/n.x,h+.5/n.y,(min(e,1.)*(n.z-1.)+.5)/n.z),0.).rgb;
  h+=q.r/360.; float s=min(d/v*q.g,1.); e=min(e*q.b,1.); v=n.w>.5?toLin(vec3(e)).x:e;
  return v*mix(vec3(1.),clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.),s);
}
float pcurve(float x){ return texture(uPcv,vec2((sqrt(clamp(x,0.,1.))*1023.+.5)/1024.,.5)).r; }
// 가장 큰 값과 작은 값만 곡선에 넣고 가운데 값은 비율대로 두어 색조를 지킨다
vec3 ptone(vec3 c){ float a=max(c.r,max(c.g,c.b)), b=min(c.r,min(c.g,c.b)), A=pcurve(a), B=pcurve(b); return a>b?B+(A-B)*(c-b)/(a-b):vec3(A); }
vec3 swap(vec3 c){ c=clamp(c,0.,1.); float n=float(textureSize(uHs,0).x); return clamp(c+textureLod(uHs,(c*(n-1.)+.5)/n,0.).rgb,0.,1.); }
vec2 uv, uvR, uvB; // 원본에서의 자리(0~1). 빨강과 파랑은 색수차만큼 다르다
${full?MFXGLSL+FXGLSL:''}vec3 at(vec2 d, float lod){ vec3 c=srcAt(uv+d,lod); if(uCa){ c.r=srcAt(uvR+d,lod).r; c.b=srcAt(uvB+d,lod).b; } return c; }
float lum(vec2 d, float lod){ return dot(at(d,lod),LW); }
vec2 disc(int i, float n){ float a=float(i)*2.39996323; return sqrt((float(i)+.5)/n)*vec2(cos(a),sin(a)); }
// 마스크에서 선명도를 음수로 내리면 부드럽게 흐려진다. r: 원본 픽셀 단위 반지름
vec3 soften(vec2 uv, float r){
  float lod=max(0.,log2(max(r,1.)*.7)); vec3 s=srcAt(uv,lod);
  for(int i=1;i<20;i++){ float a=float(i)*2.39996, d=sqrt(float(i)/19.)*r; s+=srcAt(uv+vec2(cos(a),sin(a))*d/uSize,lod); }
  return s/20.;
}
${full?SKIN:''}void main(){
  float vNl=uNl, vNc=uNc, vFp=uFp, vFg=uFg;
  vec2 fuv=uCrop.xy+vUV*uCrop.zw, frame=(fuv-.5)*uFrame;
  float hd=length(uSize)*.5;
  vec3 h=uH*vec3((frame+uCen)/hd,1.);
  vec2 q=h.xy/h.z; float r2=dot(q,q), ld=poly(uLens,r2);
  vec2 w2=q*ld*hd/uSize;
  uv=w2+.5; uvR=w2*poly(uCaR,r2)+.5; uvB=w2*poly(uCaB,r2)+.5;
${full?'  if(uSkC.w>1.5){ vec2 t=texture(uSkinF,uv).rg; uv+=t; uvR+=t; uvB+=t; }\n':''}  float px=max(1.,max(length(dFdx(w2)*uSize),length(dFdy(w2)*uSize))), lod=log2(px);
  vec2 d=px/uSize;
  { float near=1e9; for(int i=0;i<uEyeN;i++){ float t=eyeAt(uv,i); if(t<near){ near=t; eye=i; } } }
  vec3 c=at(vec2(0),lod);
  // 이 픽셀에 쓸 보정값 = 사진 전체 보정값 + 마스크 세기 × 마스크 보정값
  vec4 m0=vec4(uExp,uCon,uHi,uSh), m1=vec4(uWh,uBl,uTemp,uTint), m2=vec4(0.,uSat,uCla,uShp), m3=vec4(uTex,uDhz,0.,0.);
  for(int i=0;i<uMaskN;i++){ float w=texture(uMask,vec3(uv,float(i))).r; m0+=w*uAdj[i*4]; m1+=w*uAdj[i*4+1]; m2+=w*uAdj[i*4+2]; m3+=w*uAdj[i*4+3]; }
  float vExp=m0.x,vCon=m0.y,vHi=m0.z,vSh=m0.w,vWh=m1.x,vBl=m1.y,vTemp=m1.z,vTint=m1.w,vHue=m2.x,vSat=max(m2.y,-1.),vCla=m2.z,vShp=m2.w,vTex=clamp(m3.x,-1.,1.5),vDhz=clamp(m3.y,-1.,1.);
  if(vShp<0.) c=soften(uv,min(-vShp,1.5)*max(uSize.x,uSize.y)*.004);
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
      float sn=vNl*(.15-.1*uNd)/px, sr=.5/(sn*sn*4.), R=1.5+3.*vNl, sum=ref*.3, sq=ref*ref*.3, ws=.3;
      for(int i=0;i<28;i++){ vec2 o=disc(i,28.); float l=lum(o*R*d,lod), t=l-ref, w=exp(-t*t*sr-dot(o,o)*1.2); sum+=l*w; sq+=l*l*w; ws+=w; }
      float m=sum/ws, v=max(sq/ws-m*m-sn*sn,0.); // 노이즈보다 크게 변하는 곳은 무늬로 보고 남긴다
      L1=mix(L,m+(L-m)*v/(v+sn*sn),min(1.,vNl*4.)); b=mix(b,ref,min(1.,vNl*2.)*.5);
    }
    // 색 노이즈: 색만 넓게 섞고 밝기의 경계는 넘지 않는다
    vec3 ch=c-L;
    if(vNc>0.){
      vec3 m=at(vec2(0),lod+2.); m-=dot(m,LW);
      float R=3.+11.*vNc, sc=.03+.17*vNc; vec3 sum=m*.5; float ws=.5; sc=.5/(sc*sc);
      for(int i=0;i<18;i++){ vec2 o=disc(i,18.); vec3 t=at(o*R*d,lod+1.5); float l=dot(t,LW); t-=l; vec3 e2=t-m; float w=exp(-(l-ref)*(l-ref)*90.-dot(e2,e2)*sc-dot(o,o)*.7); sum+=t*w; ws+=w; }
      ch=mix(ch,sum/ws,min(1.,vNc*2.5));
    }
    if(vNl>0.||vNc>0.) c=fit(L1+ch);
    if(vShp>0.){
      if(uSrad>1.){ float s=0.; for(int i=0;i<8;i++){ float a=float(i)*.7853982; s+=lum(vec2(cos(a),sin(a))*uSrad*d,lod); } b=mix(b,s*.125,1.-1./(uSrad*uSrad)); }
      hf=L1-b;
      float k2=uSdet-.25; hf*=1.+(k2>0.?k2*1.8:k2*4.)*exp(-abs(hf)*30.);
      if(uSmask>0.) hf*=mix(1.,smoothstep(uSmask*.05,uSmask*.2+.001,gr),min(1.,uSmask*5.));
      // 한 픽셀 굵기의 무늬만 살리면 화소가 많은 사진에서 거의 보이지 않으므로 조금 굵은 무늬도 함께 살린다. 큰 경계는 눌러서 테두리가 하얗게 뜨지 않게 하고, 아주 작은 차이는 노이즈로 보고 덜 살린다
      float wide=0.; for(int i=0;i<8;i++){ float a=float(i)*.7853982+.39; wide+=lum(vec2(cos(a),sin(a))*2.4*max(uSrad,1.)*d,lod); }
      wide=L1-wide*.125; if(uSmask>0.) wide*=mix(1.,smoothstep(uSmask*.05,uSmask*.2+.001,gr),min(1.,uSmask*5.));
      hf=(hf*(3.+2.*vShp)+wide*1.5)*vShp*mix(.4,1.,smoothstep(.003,.018,abs(hf)+abs(wide))); c=fit(c+hf/(1.+abs(hf)*3.5));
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
${full?'  if(uSkC.w>0.){ c=skin(c); if(pk(2).w>0.) c=look(c); L=dot(c,LW); }':''}
  // 텍스처: 선명도보다 굵고 명료도보다 가는 무늬. 큰 경계는 건드리지 않는다
  float tx=0.;
  if(vTex!=0.){ float R=max(px,max(uSize.x,uSize.y)*.0024), l=max(lod,log2(R*.45)), b=0.; for(int i=0;i<14;i++) b+=lum(disc(i,14.)*R/uSize,l); tx=L-b/14.; tx*=exp(-abs(tx)*7.)*vTex*(vTex>0.?1.5:.95); }
  if(uAis>0.) tx+=(textureLod(uSharp,uv,lod).r-128./255.)*uAis;
${full?`  // 수퍼샤프: 굵기가 다른 세 겹의 무늬를 한꺼번에 살린다. 아주 작은 차이는 노이즈로 보고 두고, 큰 경계는 덜 건드려 테두리가 하얗게 뜨지 않게 한다
  if(f_ss>0.) for(int k=0;k<3;k++){ float R=k==0?1.1:k==1?2.4:5., b=0.; for(int i=0;i<10;i++) b+=lum(disc(i,10.)*R*1.3*d,lod); float h=L-b*.1; tx+=h*exp(-abs(h)*(k==0?5.:8.))*smoothstep(.002,.014,abs(h))*f_ss*(k==0?1.5:k==1?1.1:.7); }`:''}
  vec2 ab=texture(uGF,uv).rg;
  float base=clamp(ab.x*L+ab.y,0.,1.);
  float bs=base; if(uLut){ c=swap(c); bs=dot(swap(vec3(base)),LW); }
  vec3 lin=uProf?sign(c)*toLin(abs(c)):toLin(c);
  vec3 wb=vec3(exp2(vTemp*.55+vTint*.12),exp2(-vTint*.28),exp2(-vTemp*.55+vTint*.12));
  lin*=wb/dot(wb,LW);
  if(uCal) lin=fit(uPrim*lin);
  if(uProf){ lin=clamp(uTo*lin,0.,1.); if(uHsN.x>0.) lin=table(lin,uHs,uHsN); }
  float ev=uBase+vExp+log2(max(poly(uVg,r2),.05)), gain=exp2(ev);
  float bl=toLin(vec3(bs)).x*gain; bl=toGam(vec3(uProf?pcurve(bl):bl)).x;
  float st=vSh*1.5*(1.-smoothstep(0.,.6,bl))+vHi*1.4*smoothstep(.42,1.,bl);
  lin*=gain*exp2(st);
  lin=shoulder(lin,1.-.45*clamp(ev+max(vSh,0.)*.2,0.,1.));
  if(uProf){ lin=min(lin,1.); if(uLkN.x>0.) lin=table(lin,uLk,uLkN); lin=uFrom*ptone(lin); }
  c=toGam(lin);
  c+=(L-base)*vCla*1.1*(1.-pow(abs(2.*bl-1.),3.))+tx;
  // 디헤이즈: 뿌연 막(가장 어두운 채널)을 걷어 내거나 덮는다
  if(vDhz>0.){ float w=vDhz*.6*clamp(min(min(c.r,min(c.g,c.b)),bl),0.,1.); c=(c-w)/(1.-w); } else if(vDhz<0.) c=mix(c,vec3(.8),-vDhz*.35);
  float lo=-vBl*.12, hi=1.-vWh*.18;
  c=clamp((c-lo)/(hi-lo),0.,1.);
  float g=exp2(vCon*.8);
  c=mix(.5*pow(2.*c,vec3(g)),1.-.5*pow(2.*(1.-c),vec3(g)),step(.5,c));
  if(uCv){ // 전체 커브는 색이 틀어지지 않게 가장 밝은 채널과 어두운 채널에만 쓰고 가운데는 비율대로 둔다
    float a=max(c.r,max(c.g,c.b)), b=min(c.r,min(c.g,c.b)), A=tone(a).a, B=tone(b).a; c=a-b>.0005?B+(c-b)*(A-B)/(a-b):vec3(A);
    c=vec3(tone(c.r).r,tone(c.g).g,tone(c.b).b);
    if(f_crs<1.){ float x=max(c.r,max(c.g,c.b)), s0=(a-b)/max(a,.001), s1=(x-min(c.r,min(c.g,c.b)))/max(x,.001); c=mix(vec3(dot(c,LW)),c,mix(min(s0/max(s1,.001),1.),1.,f_crs)); } } // 채도 미세 조정: 커브 때문에 진해진 만큼을 덜어 낸다
  if(uCst!=0.){ float w=1.-dot(c,LW); c=clamp(c+vec3(.5,-1.,.5)*uCst*.12*w*w*w,0.,1.); }
  float y=dot(c,LW), mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
  float s=(mx-mn)/max(mx,.001);
  float sk=smoothstep(0.,.12,c.r-c.g)*smoothstep(0.,.08,c.g-c.b);
  float k=(1.+vSat)*(1.+uVib*(1.-s)*(1.-.45*sk)*(uVib>0.?1.3:.9));
  c=mix(vec3(y),c,max(k,0.));
  if(vHue!=0.){ float h=vHue*3.14159265; vec3 ax=vec3(.57735); c=c*cos(h)+cross(ax,c)*sin(h)+ax*dot(ax,c)*(1.-cos(h)); c=max(c+y-dot(c,LW),0.); }
  if(uMix) c=mixer(c,uHsl);
${full?'  if(uPtN>0) c=points(c);\n  c=maskColor(c);':''}
  if(f_bw>0.) c=vec3(dot(clamp(c,0.,1.),LW));
  if(uGrd) c=grade(c);
${full?'  c=effects(c,fuv,frame);':''}
  vec2 e=(vUV-.5)*2.;
  float el=length(e); // 비네팅의 모양: 1이면 원, -1이면 네모에 가깝다
  if(uVrnd>0.){ vec2 k=uFrame*uCrop.zw; el=length(e*mix(vec2(1),k/length(k)*1.41421356,uVrnd)); } else if(uVrnd<0.){ float n=2.-uVrnd*6.; vec2 k=pow(abs(e),vec2(n)); el=pow(k.x+k.y,1./n)*exp2(.5-1./n); }
  float vm=.925+(uVmid-.5)*.9, vf=max(uVfe*1.15,.02), v=smoothstep(max(vm-vf,0.),vm+vf,el);
  if(uVig<0.) v*=1.-f_vhl*smoothstep(.5,.95,max(c.r,max(c.g,c.b))); // 밝은 영역: 어둡게 할 때 밝은 불빛은 남긴다
  c=uVig<0.?c*(1.+uVig*v*.95):mix(c,vec3(1.),uVig*v*.9);
  if(uGrain>0.){
    vec2 p=(frame/max(uFrame.x,uFrame.y)+.5)*1500.*exp2((.25-uGsz)*2.5);
    c+=(noise(p)-.5+(noise(p*2.1+17.)-.5)*uGfr*2.)*uGrain*.26*(.35+.65*(1.-abs(2.*y-1.)));
  }
  if(uShow>=0) c=mix(c,vec3(.93,.11,.2),texture(uMask,vec3(uv,float(uShow))).r*.6);
  o=vec4(clamp(c,0.,1.),1.);
}`;
const VERT = `#version 300 es
in vec2 p; out vec2 vUV; uniform float uFlip; uniform vec4 uPart; // uPart: 사진의 일부만 그릴 때 그 시작(xy)과 잘라 낸 크기(zw). 0이면 전체
void main(){ vUV=p*.5+.5; if(uFlip>.5) vUV.y=1.-vUV.y; vUV=uPart.xy+vUV*(1.-uPart.zw); gl_Position=vec4(p,0,1); }`;
// 효과용 흐린 그림. uMode 0: 그대로, 1: 밝은 곳만 골라서, 2: 해(uS)에서 뻗어 오는 빛, 3: 가장 어두운 채널과 밝기, 4: 한쪽으로만 끌리게, 5: 해(uS)를 가운데 두고 도는 쪽으로 흐리기(uD: 각도, 가로세로 비율). 0, 1, 3, 4는 uD 방향으로 흐린다
const BLUR = `#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uD,uS; uniform int uMode; uniform float uPick;
vec3 bright(vec3 c){ float y=dot(c,vec3(.2126,.7152,.0722)); return pow(c,vec3(2.2))*smoothstep(.25-uPick,.85-uPick,y); }
void main(){ vec3 s=vec3(0); float w=0., t=0., u=0.;
  // 해를 어두운 곳에 놓아도 빛이 뻗도록, 그 자리의 밝기를 기준으로 가린 곳을 가른다
  if(uMode==2){ float ref=0.; for(int i=0;i<8;i++) ref=max(ref,dot(texture(uT,clamp(uS+.02*vec2(cos(float(i)*.785),sin(float(i)*.785)),0.,1.)).rgb,vec3(.25,.45,.3))); ref=uS==clamp(uS,0.,1.)?clamp(ref,.12,.95):.95; for(int i=0;i<56;i++){ float x=float(i)/55., k=exp(-x*1.2), z=exp((x-1.)*4.); u+=z; vec2 q=mix(vUV,uS,x); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec3 c=texture(uT,q).rgb; float b=dot(c,vec3(.25,.45,.3)); s+=k*smoothstep(ref*.47,ref,b); t+=z*smoothstep(ref*.25,ref*.95,b); } else { s+=k; t+=z; } w+=k; } o=vec4(s.r/w,t/u,0.,1.); return; } // r: 이 자리까지 가리지 않고 닿는 정도, g: 해 둘레의 모양
  if(uMode==5){ vec2 a=vec2(uD.y,1.), d=(vUV-uS)*a; for(int i=-16;i<=16;i++){ float x=float(i)/16., g=x*uD.x, k=exp(-x*x*3.1); vec2 q=uS+vec2(d.x*cos(g)-d.y*sin(g),d.x*sin(g)+d.y*cos(g))/a; if(i!=0&&q!=clamp(q,0.,1.)) continue; s+=texture(uT,q).rgb*k; w+=k; } o=vec4(s/w,1.); return; }
  for(int i=-16;i<=16;i++){ if(uMode==4&&i<0) continue; float x=float(i)/16., k=exp(-x*x*3.1); vec3 c=texture(uT,vUV+uD*x).rgb; if(uPick>-5.) c=bright(c); if(uMode==3) c=vec3(min(c.r,min(c.g,c.b)),dot(c,vec3(.2126,.7152,.0722)),0.); s+=c*k; w+=k; }
  o=vec4(s/w,1.); }`;
// RAW 올리기: 카메라의 색(흰색을 맞춘 16비트, sRGB 감마)을 sRGB로 바꾼다. 음수는 부호를 살려 감마를 씌운다
const RAWF = `#version 300 es
precision highp float; precision highp usampler2D; out vec4 o; uniform usampler2D uPx; uniform mat3 uM; uniform int uY;
${COLOR}
void main(){ vec3 c=uM*toLin(vec3(texelFetch(uPx,ivec2(gl_FragCoord.xy)-ivec2(0,uY),0).rgb)/65535.), a=abs(c); o=vec4(sign(c)*mix(a*12.92,1.055*pow(a,vec3(1./2.4))-.055,step(.0031308,a)),1.); }`;
const U = {uExp:['exp',1],uCon:['con',.01],uHi:['hi',.01],uSh:['sh',.01],uWh:['wh',.01],uBl:['bl',.01],uTemp:['temp',.01],uTint:['tint',.01],
  uSat:['sat',.01],uVib:['vib',.01],uCla:['cla',.01],uShp:['shp',.01],uVig:['vig',.01],uGrain:['grain',.01],
  uSrad:['srad',1,1],uSdet:['sdet',.01],uSmask:['smask',.01],uNl:['nl',.01],uNd:['nd',.01],uNc:['nc',.01],uFp:['fp',.01],uFg:['fg',.01],uGlow:['glow',.01],
  uTex:['tex',.01],uDhz:['dhz',.01],uVmid:['vmid',.01,50],uVrnd:['vrnd',.01],uVfe:['vfe',.01,50],uGsz:['gsz',.01,25],uGfr:['gfr',.01,50],uCst:['cst',.01]}; // 이름, 배율, 값이 없을 때
// 톤 커브 지점 [[x,y],…](0~255)을 잇는 곡선. 라이트룸처럼 자연 3차 스플라인을 쓴다. 0~1을 받아 0~1을 준다
function spline(p){
  if(!p||p.length<2) return p?.length?()=>p[0][1]/255:x=>x;
  const n=p.length, X=p.map(a=>a[0]/255), Y=p.map(a=>a[1]/255), m=new Array(n).fill(0), u=new Array(n).fill(0);
  for(let i=1;i<n-1;i++){ const s=(X[i]-X[i-1])/(X[i+1]-X[i-1]), q=s*m[i-1]+2; m[i]=(s-1)/q; u[i]=(6*((Y[i+1]-Y[i])/(X[i+1]-X[i])-(Y[i]-Y[i-1])/(X[i]-X[i-1]))/(X[i+1]-X[i-1])-s*u[i-1])/q; }
  for(let i=n-2;i>=0;i--) m[i]=m[i]*m[i+1]+u[i];
  return x=>{ if(x<=X[0]) return Y[0]; if(x>=X[n-1]) return Y[n-1]; let i=1; while(x>X[i]) i++; const h=X[i]-X[i-1], a=(X[i]-x)/h, b=1-a; return Math.max(0,Math.min(1,a*Y[i-1]+b*Y[i]+((a**3-a)*m[i-1]+(b**3-b)*m[i])*h*h/6)); };
}
// 영역별 커브: 어두운 영역, 어두움, 밝음, 밝은 영역 막대와 세 경계를 하나의 곡선으로 바꾼다
const REGION=['cvs','cvd','cvl','cvh'];
function region(P){
  const [a,b,c]=['cv1','cv2','cv3'].map((k,i)=>(P[k]??[25,50,75][i])/100), z=[[0,b],[0,c],[a,1],[b,1]], v=REGION.map(k=>(P[k]||0)/100), o=new Float32Array(256); let top=0;
  for(let i=0;i<256;i++){ const x=i/255; let y=x; z.forEach(([l,h],j)=>{ if(v[j]&&x>l&&x<h) y+=v[j]*(h-l)*.2*Math.sin(Math.PI*(x-l)/(h-l))**2; }); o[i]=top=Math.max(top,Math.min(1,y)); }
  return x=>{ const t=Math.max(0,Math.min(1,x))*255, i=Math.min(254,t|0); return o[i]+(o[i+1]-o[i])*(t-i); };
}
const curved=P=>!!P.curve||REGION.some(k=>P[k]), master=P=>{ const r=region(P), m=spline(P.curve?.m); return x=>m(r(x)); };
// 카메라 보정: 빨강, 녹색, 파랑 원색의 색조와 채도를 바꾸는 3×3. 회색은 그대로 남는다
const CAL=['c0h','c0s','c1h','c1s','c2h','c2s'];
function primaries(P){
  const lw=[.2126,.7152,.0722], col=[0,1,2].map(i=>{ const h=(P['c'+i+'h']||0)/100*.35, s=1+(P['c'+i+'s']||0)/100*.6, e=[0,0,0]; e[i]=1-Math.abs(h)*.3; e[(i+(h>0?1:2))%3]=Math.abs(h); const y=e[0]*lw[0]+e[1]*lw[1]+e[2]*lw[2]; return e.map(v=>y+(v-y)*s); });
  return [0,1,2].flatMap(r=>{ const w=col.map(c=>c[r]), t=w[0]+w[1]+w[2]; return w.map((v,c)=>v+(c===r?1-t:0)); });
}
const tint=(h,s)=>{ const c=[0,4,2].map(k=>Math.max(0,Math.min(1,Math.abs((h/60+k)%6-3)-1))), y=c[0]*.2126+c[1]*.7152+c[2]*.0722; return c.map(v=>(v-y)*s/100); };
// 색과 톤을 바꾸는 값 가운데 기본 막대(빛, 색)에 없는 것들. 사진을 재는 코드가 잠시 끌 때 쓴다
const EXTRA={...FXOFF,bw:0,pts:null,tex:0,dhz:0,curve:null,cst:0,...Object.fromEntries([...REGION,...CAL,...[0,1,2,3,4,5,6,7].flatMap(i=>['hue'+i,'sa'+i,'lu'+i]),...[0,1,2,3].flatMap(i=>['g'+i+'s','g'+i+'l'])].map(k=>[k,0]))};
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
// 마스크마다 줄 수 있는 보정값. 셰이더의 m0~m3 순서와 같다.
const ADJ = [['exp',1],['con',.01],['hi',.01],['sh',.01],['wh',.01],['bl',.01],['temp',.01],['tint',.01],['hue',.01],['sat',.01],['cla',.01],['shp',.01],['tex',.01],['dhz',.01]];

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
vec3 src(vec2 p, float lod){ return toLin(clamp(textureLod(uSrc,p,lod).rgb,0.,1.))*uGain; }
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
  if(uAuto){ vec3 e=lab(toLin(clamp(textureLod(uSrc,vP/uS,uLod).rgb,0.,1.))*uGain)-lab(toLin(clamp(textureLod(uSrc,n/uS,uLod+2.).rgb,0.,1.))*uGain); w*=1.-smoothstep(.05,.11,length(e)); }
  o=vec4(w);
}`;
// 인물수정: 얼굴과 피부의 자리(person-find.js가 찾은 것)를 받아, 피부만 남긴 사진과 그 축소본을 만들어 둔다
const SKFRAG = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DArray; in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform sampler2DArray uAt; uniform float uLod,uHue;
// 몸 피부의 자리는 성글어서 손가락 사이의 배경이 섞인다. 살빛(uHue: 피부의 붉은 정도)이 없는 픽셀은 뺀다
void main(){ vec4 m=texture(uAt,vec3(vUV,0.)); vec3 c=clamp(textureLod(uSrc,vUV,uLod).rgb,0.,1.); float g=uHue>.04?smoothstep(.2,.5,(c.r-c.b)/max(c.r+c.g+c.b,1e-4)/uHue):1., w=max(m.r,m.g*g); o=vec4(c*w,w); }`;
const BODY_SHAPE=['wd','ws','ar','lg','hp','sw','tr','nk','ll','hd','ch','cu'];
const EYE_SHAPE=['ez','ex','ey','el','ea','eg'], TINT={l:'#c0566a',c:'#f08c8c',s:'#b98470',w:'#3a5a8c',h:'#5a3a28'}; // 눈 크기, 좌우, 위아래, 가로 길이, 눈꼬리, 간격(뒤에 R, L이 붙는다). 입술, 볼, 섀도, 옷, 머리의 처음 색. BODY_SHAPE: 몸매, 비율, 가슴
const SKIN_KEYS=['sm','tx','po','bl','fr','ev','sh','br','gl','dk']; // uSkA, uSkB, uSkC의 순서
const SKIN_MAX={bl:.2,fr:.3,br:.3,dk:.5}; // 막대를 끝까지 밀었을 때의 세기. 여기 없는 항목은 1이다
// 몸의 점(격자의 칸 단위 [x, y, 보이는 정도])과 값으로 옮길 자리들을 만든다. 점 번호: 귀 7·8, 어깨 11·12, 팔꿈치 13·14, 손목 15·16, 엉덩이 23·24, 무릎 25·26, 발목 27·28
const bump=r=>r<1?(1-r)**2:0, ease=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
// 머리를 두르는 타원. 1 안쪽은 머리카락과 귀까지 든 머리, 턱끝이 1이다. face: 얼굴의 점(칸 단위로 읽는 함수), 없으면 귀와 어깨로 어림한다
function headOf(at,p){ let top,chin,rx,ry,c,u;
  if(at){ top=at(10); chin=at(152); const L=Math.hypot(top[0]-chin[0],top[1]-chin[1])||1, a=at(234), b=at(454), F=Math.max(Math.hypot(a[0]-b[0],a[1]-b[1]),L*.72); u=[(top[0]-chin[0])/L,(top[1]-chin[1])/L]; ry=L*.7; rx=F*.7; c=[chin[0]+u[0]*ry,chin[1]+u[1]*ry]; c.F=F; }
  else { const e=[(p[7][0]+p[8][0])/2,(p[7][1]+p[8][1])/2], s=[(p[11][0]+p[12][0])/2,(p[11][1]+p[12][1])/2], L=Math.hypot(e[0]-s[0],e[1]-s[1])||1, S=Math.max(Math.hypot(p[11][0]-p[12][0],p[11][1]-p[12][1]),L); u=[(e[0]-s[0])/L,(e[1]-s[1])/L]; rx=S*.28; ry=Math.min(S*.36,L*.8); c=[e[0]+u[0]*ry*.15,e[1]+u[1]*ry*.15]; c.F=rx/.7; chin=[c[0]-u[0]*ry,c[1]-u[1]*ry]; }
  return {c,u,rx,ry,chin,F:c.F,far:Math.max(rx,ry)*1.45,r:(x,y)=>{ const X=x-c[0], Y=y-c[1]; return Math.hypot((-X*u[1]+Y*u[0])/rx,(X*u[0]+Y*u[1])/ry); }}; }
const guard=(heads,x,y)=>{ let g=1; for(const h of heads) if(g>0&&Math.abs(x-h.c[0])<h.far&&Math.abs(y-h.c[1])<h.far) g=Math.min(g,ease((h.r(x,y)-1)/.45)); return g; }; // 머리 안은 0, 목으로 내려가며 1
// heads: 사진 속 모든 머리, mine: 이 몸의 머리. 몸을 바꿀 때 머리는 그대로 두고, 목 길이와 머리 크기만 이 머리를 움직인다
function bodySpots(p,B,w,h,heads,mine){
  // 사진 밖에 있다고 어림한 점은 믿지 않는다. 얼굴이 크게 나온 사진에서는 그 점이 몸을 엉뚱한 쪽으로 끈다
  const see=(...l)=>l.every(i=>p[i][2]>.4&&p[i][0]>-.12*w&&p[i][0]<1.12*w&&p[i][1]>-.12*h&&p[i][1]<1.12*h), mid=(a,b)=>[(p[a][0]+p[b][0])/2,(p[a][1]+p[b][1])/2], out=[]; if(!see(11,12)) return out;
  const sh=mid(11,12), hips=see(23,24), S=Math.hypot(p[11][0]-p[12][0],p[11][1]-p[12][1]), hip=mid(23,24), T=hips?Math.hypot(hip[0]-sh[0],hip[1]-sh[1]):0, W=Math.max(S,T*.62,mine.F*1.6,2);
  // 몸의 위쪽 방향. 엉덩이가 보이지 않으면 어깨선에 수직으로 잡는다. 고개만 기울인 사진에서 몸까지 기울었다고 보지 않게 한다
  let up; if(hips) up=[(sh[0]-hip[0])/(T||1),(sh[1]-hip[1])/(T||1)]; else { const a=[mine.c[0]-sh[0],mine.c[1]-sh[1]], l=Math.hypot(...a)||1, n=[-(p[11][1]-p[12][1])/(S||1),(p[11][0]-p[12][0])/(S||1)], g=Math.sign(n[0]*a[0]+n[1]*a[1])||1, k=ease((S/mine.F-.6)/.8), x=n[0]*g*k+a[0]/l*(1-k), y=n[1]*g*k+a[1]/l*(1-k), m=Math.hypot(x,y)||1; up=[x/m,y/m]; }
  const hp=hips?hip:[sh[0]-up[0]*W*1.5,sh[1]-up[1]*W*1.5];
  const put=(cx,cy,R,f)=>out.push([cx,cy,R,(X,Y)=>{ const g=guard(heads,cx+X,cy+Y); if(!g) return [0,0]; const [a,b]=f(X,Y); return [a*g,b*g]; }]);
  // 축 a→b의 둘레를 가늘게(k<0) 하거나 굵게 한다. half: 그 부위 너비의 절반, t0~t1: 축에서 닿는 곳(끝은 fade만큼 서서히), core: 축에서 이만큼은 그대로
  const tube=(a,b,half,k,t0=0,t1=1,fade=.25,core=0)=>{ const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(!k||L<2) return; const ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L, r=half*2.3, m=(t0+t1)/2, cx=a[0]+ux*L*m, cy=a[1]+uy*L*m, R=Math.hypot(((t1-t0)/2+fade)*L,r);
    put(cx,cy,R,(X,Y)=>{ const t=(X*ux+Y*uy)/L+m, e=-X*uy+Y*ux, f=bump((e/r)**2)*ease((t-t0+fade)/fade)*ease((t1+fade-t)/fade)*(core?ease((Math.abs(e)/core-.4)/1.2):1), q=-k*e*f; return [-uy*q,ux*q]; }); };
  const push=(c,r,x,y)=>{ if(x||y) put(c[0],c[1],r,(X,Y)=>{ const f=bump((X*X+Y*Y)/(r*r)); return [-x*f,-y*f]; }); }, swell=(c,r,k)=>{ if(k) put(c[0],c[1],r,(X,Y)=>{ const f=-k*bump((X*X+Y*Y)/(r*r)); return [X*f,Y*f]; }); };
  const arm=.28*(B.ar+B.wd*.4), leg=.24*(B.lg+B.wd*.5);
  for(const [s,e,h] of [[11,13,15],[12,14,16]]){ if(see(s,e)) tube(p[s],p[e],W*.15,arm,.35,.9,.2); if(see(e,h)) tube(p[e],p[h],W*.12,arm,.1,.65,.2); }
  for(const [s,e,f] of [[23,25,27],[24,26,28]]){ if(see(s,e)) tube(p[s],p[e],W*.22,leg,.35,.9,.2); if(see(e,f)) tube(p[e],p[f],W*.19,leg,.1,.6,.3); }
  tube(sh,hp,W*.55,.22*B.wd,.12,1.1,.24); if(hips){ tube(sh,hp,W*.5,.24*B.ws,.66,.72,.3); tube(sh,hp,W*.56,.2*B.hp,1.02,1.1,.26); }
  const low=[sh[0]-up[0]*W,sh[1]-up[1]*W]; tube(sh,low,W*.62,.24*B.sw,-.02,.14,.26,W*.2);
  if(B.tr) for(const s of [11,12]){ const c=[p[s][0]*.5+sh[0]*.5+up[0]*W*.13,p[s][1]*.5+sh[1]*.5+up[1]*W*.13]; push(c,W*.3,-up[0]*W*.06*B.tr,-up[1]*W*.06*B.tr); }
  if(B.ch||B.cu) for(const s of [-1,1]){ const c=[sh[0]-up[0]*W*.52-up[1]*W*.23*s,sh[1]-up[1]*W*.52+up[0]*W*.23*s]; swell(c,W*.36,.2*B.ch); push(c,W*.4,up[0]*W*.07*B.cu,up[1]*W*.07*B.cu); }
  if(B.nk||B.hd){ const {c,u,rx,ry,chin}=mine, rest=heads.filter(h=>h!==mine), far=Math.max(.45,Math.min(1.1,mine.r(...sh)-1)), g=B.nk*Math.min(W*.13,far*ry*.42), k=.22*B.hd, R=Math.max(rx,ry);
    const free=(reach,f)=>out.push([c[0],c[1],R*(1+reach),(X,Y)=>{ const x=c[0]+X, y=c[1]+Y, q=(1-ease((mine.r(x,y)-1)/reach))*guard(rest,x,y); return q?f(x,y,q):[0,0]; }]); // 머리 안은 모양 그대로 옮기거나 키운다
    if(g) free(far,(x,y,q)=>[-u[0]*g*q,-u[1]*g*q]); if(k) free(1.4,(x,y,q)=>[(chin[0]-x)*k*q,(chin[1]-y)*k*q]); }
  return out; }
// 다리 길이: 엉덩이와 발목 사이를 늘이고, 그 위는 통째로 위로 올린다. 배경의 곧은 선이 휘지 않게 사진의 가로세로 방향으로만 하므로, 누워 있거나 앉은 사람에게는 하지 않는다
function legStretch(p,k,w,h){ if(!(k>0)||[23,24,25,26].some(i=>p[i][2]<.4)) return null; const m=(a,b,c)=>(p[a][c]+p[b][c])/2, foot=p[27][2]>.4&&p[28][2]>.4?[27,28]:[25,26], dx=m(...foot,0)-m(23,24,0), dy=m(...foot,1)-m(23,24,1), c=Math.abs(dy)>Math.abs(dx)?1:0, main=c?dy:dx, side=c?dx:dy; if(Math.abs(side)>Math.abs(main)*.5) return null;
  const sg=Math.sign(main), len=c?h:w, at=v=>sg>0?v:len-v, hip=at(m(23,24,c)), end=Math.min(len,at(m(...foot,c))), L=end-hip, T=Math.hypot(m(11,12,0)-m(23,24,0),m(11,12,1)-m(23,24,1)); if(L<T*.6) return null;
  const top=Math.max(0,at(m(7,8,c))-T*.4), D=Math.min(k*.16*L,top*.9); if(D<.5) return null; // 머리가 잘리지 않을 만큼만
  const f=s=>s>=end?s:s>=hip-D?end-(end-s)*L/(L+D):s+D; return c?(x,y)=>[x,at(f(at(y)))]:(x,y)=>[at(f(at(x))),y]; }
class SkinEngine {
  constructor(E){ this.E=E; this.max=SKIN_MAX; this.at=this.size=this.tex=null; }
  // plane()의 결과를 받는다. at: w×h RGBA8 한 장(얼굴, 몸, 눈 밑, 미간)이나 다섯 장, size: sw×sh의 얼굴 너비(원본 픽셀, log2/16), hue: 피부의 붉은 정도, faces: 얼굴마다 점(원본 0~1)
  set({at,w,h,size,sw,sh,hue=0,faces=[],eyes,poses=[],up=null}){ const gl=this.E.gl, n=at.length/(w*h*4); this.reset(); this.hue=hue; this.more=n>1; this.up=up; this.wide={size,sw,sh,faces,eyes,poses};
    this.at=gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.at); gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,w,h,n,0,gl.RGBA,gl.UNSIGNED_BYTE,at);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
    // 얼굴, 몸, 머리카락의 평균 색을 잴 때 쓰는 작은 자리 그림
    let lv=0, a=this.E.w, b=this.E.h; while(Math.max(a,b)>400){ lv++; a=Math.max(1,a>>1); b=Math.max(1,b>>1); } const o=this.spots={lv,w:a,h:b,m:[0,1,2,3].map(()=>new Uint8Array(a*b))};
    for(let y=0,i=0;y<b;y++) for(let x=0;x<a;x++,i++){ const z=Math.min(h-1,Math.floor((y+.5)/b*h))*w+Math.min(w-1,Math.floor((x+.5)/a*w)); o.m[0][i]=at[z*4]; o.m[1][i]=at[z*4+1]; if(n>1){ o.m[2][i]=at[(w*h*2+z)*4+2]; o.m[3][i]=at[(w*h*2+z)*4+3]; } }
    this.size=this.E.newTex(14,false); this.bent=null; this.bend(null); }
  // 눈과 몸의 모양: 보이는 자리마다 원본의 어디를 읽을지. 값이 바뀔 때만 다시 만든다
  bend(P){ const {size,sw,sh,faces,eyes,poses}=this.wide, E=this.E, v=P?.person?.v||{}, E6=EYE_SHAPE.flatMap(k=>[(v[k+'R']||0)/100,(v[k+'L']||0)/100]), B=Object.fromEntries(BODY_SHAPE.map(k=>[k,(v[k]||0)/100])), body=poses.length>0&&BODY_SHAPE.some(k=>B[k]), key=E6.join()+'|'+Object.values(B).join(); if(key===this.bent) return; this.bent=key; this.bends=faces.length>0&&E6.some(Boolean)||body;
    // 몸의 모양은 완만하므로 눈을 바꾸지 않을 때는 성근 격자로 계산해 막대가 바로 따라오게 한다
    const gl=E.gl, k=this.bends?Math.min(1,(E6.some(Boolean)?768:384)/Math.max(E.w,E.h)):0, w=k?Math.max(2,Math.round(E.w*k)):sw, h=k?Math.max(2,Math.round(E.h*k)):sh, d=new Float32Array(w*h*4);
    for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4){ if(!k){ d[i+2]=size[y*w+x]; continue; } const X=Math.max(0,Math.min(sw-1.001,(x+.5)/w*sw-.5)), Y=Math.max(0,Math.min(sh-1.001,(y+.5)/h*sh-.5)), a=X|0, b=Y|0, f=X-a, g=Y-b, z=b*sw+a; d[i+2]=(size[z]*(1-f)+size[z+1]*f)*(1-g)+(size[z+sw]*(1-f)+size[z+sw+1]*f)*g; }
    this.grid=k?{w,h,d}:null;
    // spots: [가운데 x, y, 닿는 반지름, (dx, dy)→옮길 거리]. 모두 격자의 칸 단위이고, 끝으로 갈수록 0이 된다
    const spots=[]; let long=null;
    // 눈마다 바깥 눈꼬리 쪽을 +x로 하는 좌표에서 계산한다. 눈 너비의 절반이 1이다
    if(k) for(const p of faces) eyes.forEach((l,s)=>{ const [size6,ex,ey,el,ea,eg]=EYE_SHAPE.map((_,i)=>E6[i*2+s]); if(![size6,ex,ey,el,ea,eg].some(Boolean)) return;
      const at=i=>[p[i*2]*w,p[i*2+1]*h], [ox,oy]=at(l[0]), [ix,iy]=at(l[8]), cx=(ox+ix)/2, cy=(oy+iy)/2, R=Math.hypot(ox-ix,oy-iy)/2; if(R<1) return; const ux=(ox-cx)/R, uy=(oy-cy)/R, down=s?1:-1, vx=-uy*down, vy=ux*down;
      spots.push([cx,cy,R*2.2,(X,Y)=>{ const a=(X*ux+Y*uy)/R, b=(X*vx+Y*vy)/R, r=(a*a+b*b*1.7)/4, q=((a-1)**2+b*b*1.4)/1.4; let da=0, db=0;
        if(r<1){ const f=(1-r)**2; da-=f*a*(size6*.2+ex*.2)+f*eg*.16; db-=f*b*(size6*.2+ey*.28); } if(q<1){ const f=(1-q)**2; da-=f*el*.22; db+=f*ea*.24; }
        return [(da*ux+db*vx)*R,(da*uy+db*vy)*R]; }]); });
    if(body) this.people(w,h).forEach(({p,heads,mine},i)=>{ spots.push(...bodySpots(p,B,w,h,heads,mine)); if(!i) long=legStretch(p,B.ll,w,h); });
    const add=(x,y,i,[cx,cy,R,f],px,py)=>{ const X=px-cx, Y=py-cy; if(X*X+Y*Y>=R*R) return; const [a,b]=f(X,Y); d[i]+=a/w; d[i+1]+=b/h; };
    if(long) for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4){ const [a,b]=long(x+.5,y+.5); d[i]=(a-x-.5)/w; d[i+1]=(b-y-.5)/h; for(const s of spots) add(x,y,i,s,a,b); }
    else for(const s of spots){ const [cx,cy,R]=s; for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(h-1,cy+R);y++) for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(w-1,cx+R);x++) add(x,y,(y*w+x)*4,s,x+.5,y+.5); }
    // 사진 밖을 읽지 않게, 가장자리에 가까울수록 덜 옮긴다. 몸이 사진 끝에 닿아 있으면 끝에 붙은 채로 바뀐다
    if(k) for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4) for(const [c,q] of [[0,(x+.5)/w],[1,(y+.5)/h]]){ const v=d[i+c], a=v<0?q:1-q, u=a/(3*Math.abs(v)||1); if(v&&u<1) d[i+c]=v*u*(2-u); }
    // 여러 막대를 끝까지 밀면 옮길 자리가 서로 엇갈려 그림이 접힌다. 접히지 않을 만큼 전체를 줄인다
    if(body) for(let n=0;n<12;n++){ let least=1; for(let y=0;y<h-1;y++) for(let x=0,i=y*w*4;x<w-1;x++,i+=4){ const j=(1+(d[i+4]-d[i])*w)*(1+(d[i+w*4+1]-d[i+1])*h)-(d[i+w*4]-d[i])*w*(d[i+5]-d[i+1])*h; if(j<least) least=j; } if(least>.2) break; for(let i=0;i<d.length;i+=4){ d[i]*=.9; d[i+1]*=.9; } }
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D,this.size); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,d); }
  // 몸마다 점과 머리(w×h의 칸 단위). 얼굴을 찾은 몸은 그 얼굴로, 못 찾은 몸은 귀로 머리를 잡는다
  people(w,h){ const {faces,poses}=this.wide, F=faces.map(f=>headOf(i=>[f[i*2]*w,f[i*2+1]*h])), l=poses.map(q=>{ const p=q.map(([x,y,v])=>[x*w,y*h,v]), near=F.filter(o=>o.r(p[0][0],p[0][1])<1.2).sort((a,b)=>a.r(p[0][0],p[0][1])-b.r(p[0][0],p[0][1]))[0]; return {p,mine:near||headOf(null,p)}; }), heads=[...new Set([...F,...l.map(o=>o.mine)])]; return l.map(o=>({...o,heads})); }
  // 이 사진에서 쓸 수 있는 몸 항목. 그 부위가 사진에 나오지 않으면 막대를 밀어도 바뀌는 곳이 없다
  can(k){ const {w,h}=this.E, B=Object.fromEntries(BODY_SHAPE.map(q=>[q,q===k?1:0])); if(!this.wide?.poses.length) return false;
    return this.people(w,h).some(({p,heads,mine},i)=>k==='ll'?!i&&!!legStretch(p,1,w,h):bodySpots(p,B,w,h,heads,mine).some(([cx,cy,R,f])=>{ for(let y=.5;y<40;y++) for(let x=.5;x<40;x++){ const X=x*w/40-cx, Y=y*h/40-cy; if(X*X+Y*Y<R*R&&Math.hypot(...f(X,Y))>mine.F*.02) return true; } return false; })); }
  // 보이는 자리(원본 0~1)에서 실제로 읽는 자리까지의 거리
  shift(P,u,v){ if(!this.at||!this.tex||!P.person) return [0,0]; this.bend(P); const g=this.grid; if(!g||!(u>=0&&v>=0&&u<=1&&v<=1)) return [0,0]; const X=Math.max(0,Math.min(g.w-1.001,u*g.w-.5)), Y=Math.max(0,Math.min(g.h-1.001,v*g.h-.5)), a=X|0, b=Y|0, f=X-a, t=Y-b, at=(x,y,c)=>g.d[(y*g.w+x)*4+c];
    return [0,1].map(c=>(at(a,b,c)*(1-f)+at(a+1,b,c)*f)*(1-t)+(at(a,b+1,c)*(1-f)+at(a+1,b+1,c)*f)*t); }
  // 얼굴, 몸, 머리카락, 옷의 평균 색. 머리카락은 흰머리가 섞이지 않게 어두운 쪽에서 잰다
  tones(){ const {lv,w,h,m}=this.spots, d=this.E.readSrc(0,0,w,h,lv); return this.tone=m.map((a,j)=>{ let l=[]; for(let i=0;i<w*h;i++) if(a[i]>200) l.push([d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722,i]); if(l.length<12) return [0,0,0,0]; l.sort((x,y)=>x[0]-y[0]); l=l.slice(...(j===2?[l.length*.1|0,Math.ceil(l.length*.45)]:[l.length*.2|0,Math.ceil(l.length*.9)]));
    return [...[0,1,2].map(c=>Math.max(0,l.reduce((s,[,i])=>s+d[i*4+c],0)/l.length)),1]; }); }
  // 셰이더의 pk(i)가 읽는 줄
  row(P){ const {v={},c={}}=P.person||{}, n=k=>(v[k]||0)/100, mk=k=>this.bare?0:n(k), hex=(s,z)=>{ const x=parseInt((/^#[0-9a-f]{6}$/i.test(s)?s:z).slice(1),16); return [x>>16&255,x>>8&255,x&255].map(q=>q/255); }, T=this.tone;
    return [n('wh'),n('ir'),n('bw'),n('te'), n('bg'),n('fo'),n('bd'),n('mo'), n('sl'),n('go'),n('mt'),this.more?1:0, n('bb'),n('bs'),n('bm'),0, n('gr'),n('gc'),n('gn'),0,
      ...hex(c.l,TINT.l),mk('ml'), ...hex(c.c,TINT.c),mk('mc'), ...hex(c.s,TINT.s),mk('ms'), mk('mi'),mk('mb'),mk('mk'),mk('mh'), mk('mg'),0,0,0, ...T[0],...T[1],...T[2],
      n('cw'),n('hl'),0,0, ...hex(c.w,TINT.w),n('cc'), ...hex(c.h,TINT.h),n('hc'), ...(this.up||[0,0]),0,0, ...T[3]]; }
  reset(){ const gl=this.E.gl; for(const k of ['at','size','tex']){ if(this[k]) gl.deleteTexture(this[k]); this[k]=null; } }
  // 지우개처럼 원본 픽셀이 바뀌면 다시 만든다
  stale(){ if(this.tex) this.E.gl.deleteTexture(this.tex); this.tex=null; }
  build(){ if(!this.at||this.tex) return; const E=this.E, gl=E.gl, k=Math.min(1,2048/Math.max(E.w,E.h)), w=Math.max(1,Math.round(E.w*k)), h=Math.max(1,Math.round(E.h*k));
    if(!this.pr){ this.pr=E.program(VERT,SKFRAG); this.l={}; for(const n of ['uSrc','uAt','uLod','uHue','uFlip']) this.l[n]=gl.getUniformLocation(this.pr,n); this.fbo=gl.createFramebuffer(); }
    this.tex=E.newTex(12,true); this.px=E.w/w; gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(w,h))),E.half?gl.RGBA16F:gl.RGBA8,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.tex,0); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.viewport(0,0,w,h);
    gl.useProgram(this.pr); gl.uniform1i(this.l.uSrc,0); gl.uniform1i(this.l.uAt,13); gl.uniform1f(this.l.uFlip,0); gl.uniform1f(this.l.uLod,Math.log2(this.px)); gl.uniform1f(this.l.uHue,this.hue);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,E.src); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.at); gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D,this.tex); gl.generateMipmap(gl.TEXTURE_2D); this.tones(); }
  ready(P){ return !!(P.person?.v&&this.tex); }
  bind(P,l){ const gl=this.E.gl, v=P.person?.v, on=this.ready(P), a=on?(this.bend(P),SKIN_KEYS.map(k=>(v[k]||0)/100)):[]; for(const i of [3,4]) if(on) a[i]=1-(1-a[i])**2; // 잡티와 주근깨는 가운데 값에서도 눈에 띄게 준다
    SKIN_KEYS.forEach((k,i)=>{ if(on) a[i]*=this.max[k]??1; });
    gl.uniform4f(l.uSkC,a[8]||0,a[9]||0,P.person?.body===0?0:1,on?this.bends?2:1:0); if(!on) return;
    gl.uniform4f(l.uSkA,...a.slice(0,4)); gl.uniform4f(l.uSkB,...a.slice(4,8)); gl.uniform1f(l.uSkPx,this.px); gl.uniform1f(l.uSkinGain,2**(this.E.base/2.3));
    for(const [u,t] of [[12,this.tex],[14,this.size]]){ gl.activeTexture(gl.TEXTURE0+u); gl.bindTexture(gl.TEXTURE_2D,t); } gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.at); }
}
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
    const a=new Float32Array(MASKS*16); M.forEach((m,i)=>{ if(!m.off) ADJ.forEach(([k,u],j)=>a[i*16+j]=(m.adj[k]||0)*u*(m.amt??100)/100); }); gl.uniform4fv(l.uAdj,a);
  }
}
// 흑백 그림을 짧은 글자로 담고 푼다. 같은 값이 이어지는 곳은 [값, 길이]로 줄인다.
function pack(px,w,h) { const o=[]; for(let i=0;i<px.length;){ let n=1; while(n<255&&px[i+n]===px[i]) n++; o.push(px[i],n); i+=n; }
  let s=''; for(let i=0;i<o.length;i+=8192) s+=String.fromCharCode(...o.slice(i,i+8192)); return {id:Math.random().toString(36).slice(2),w,h,z:btoa(s)}; }
function unpack(d) { const s=atob(d.z), o=new Uint8Array(d.w*d.h); let j=0; for(let i=0;i<s.length;i+=2){ const n=s.charCodeAt(i+1); o.fill(s.charCodeAt(i),j,j+n); j+=n; } return o; }

// 긴 일을 하다가 화면이 움직일 틈을 준다. setTimeout은 창이나 탭이 가려지면 1초에서 1분까지 늦춰져서 쓰지 않는다
const gap=new MessageChannel(), queue=[]; gap.port1.onmessage=()=>queue.shift()?.();
const rest=()=>new Promise(r=>{ queue.push(r); gap.port2.postMessage(0); });
self.PhotoEngine = class {
  constructor(canvas) {
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:self.PhotojamSettings?.power||'high-performance'});
    if(!gl) throw new Error('webgl2');
    this.max=gl.getParameter(gl.MAX_TEXTURE_SIZE); this.span=Math.min(...gl.getParameter(gl.MAX_VIEWPORT_DIMS),32768);
    this.half=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    this.main=[]; this.use(false);
    this.fbo=gl.createFramebuffer(); this.fw=this.fh=0; this.lens=null;
    this.masks=new MaskEngine(this); this.skin=new SkinEngine(this);
  }
  // 사진을 그리는 셰이더를 고른다
  use(full) {
    if(!this.main[+full]){
      const gl=this.gl, pr=this.program(VERT,FRAG(full)), loc={}; gl.useProgram(pr); for(const n of ['uSrc','uGF','uCrop','uPart','uGl','uH','uFrame','uCen','uSize','uLens','uCaR','uCaB','uVg','uCa','uBase','uFlip','uRes','uAi','uMask','uAdj','uMaskN','uShow','uTone','uCv','uMix','uGrd','uCal','uHsl','uGr','uGb','uPrim','uProf','uLut','uTo','uFrom','uHs','uLk','uHsN','uLkN','uPcv','uEye','uEyeK','uEyeN','uSharp','uAis','uFx','uPtN','uPtShow','uPtA','uPtB','uStar','uStarN','uSun','uSkin','uSkinAt','uSkinF','uSkA','uSkB','uSkC','uSkPx','uSkinGain','uMd','uMs','uMfN',...Object.keys(U)]) loc[n]=gl.getUniformLocation(pr,n);
      gl.uniform1i(loc.uSrc,0); gl.uniform1i(loc.uGF,1); gl.uniform1i(loc.uGl,6); gl.uniform1i(loc.uMask,3); gl.uniform1i(loc.uRes,7); gl.uniform1i(loc.uTone,8); gl.uniform1i(loc.uHs,9); gl.uniform1i(loc.uLk,10); gl.uniform1i(loc.uPcv,11); gl.uniform1i(loc.uSharp,15); gl.uniform1i(loc.uSkin,12); gl.uniform1i(loc.uSkinAt,13); gl.uniform1i(loc.uSkinF,14); gl.uniform1i(loc.uMs,4); gl.uniform1i(loc.uMd,5);
      this.main[+full]={pr,loc}; }
    ({pr:this.pr,loc:this.loc}=this.main[+full]);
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
    this.shrunk=f<1; this.isRaw=false; this.w=src.width; this.h=src.height; this.base=0;
    this.free(); this.src=this.newTex(0,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src); gl.generateMipmap(gl.TEXTURE_2D);
    const k=Math.min(1,420/Math.max(w,h)), sw=Math.max(1,Math.round(w*k)), sh=Math.max(1,Math.round(h*k));
    const c=document.createElement('canvas'); c.width=sw; c.height=sh; const x=c.getContext('2d'); x.drawImage(src,0,0,sw,sh);
    const d=x.getImageData(0,0,sw,sh).data, L=new Float32Array(sw*sh);
    for(let i=0;i<L.length;i++) L[i]=(d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722)/255;
    this.setGuide(L,sw,sh);
  }
  // RAW: 흰색을 맞춘 카메라 색 16비트 RGB (sRGB 감마). cam: {m: 카메라 → sRGB 행렬, mul: 흰색 배율}. 밝은 영역과 진한 색이 남도록 half float로 올린다.
  setRaw16(px, w, h, lens, cam) {
    if(Math.max(w,h)>this.max) throw new Error('too-large');
    const gl=this.gl, F=this.half, M=cam?.m||[1,0,0,0,1,0,0,0,1]; this.shrunk=false; this.w=w; this.h=h;
    this.free(); this.src=this.newTex(0,true);
    gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(w,h))),F?gl.RGBA16F:gl.RGBA8,w,h);
    if(!this.up){ const p=this.up=this.program(VERT,RAWF); this.ul=Object.fromEntries(['uPx','uM','uY'].map(k=>[k,gl.getUniformLocation(p,k)])); }
    const R=Math.min(h,512), t=this.newTex(7,false), fb=gl.createFramebuffer(); for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGB16UI,w,R); gl.pixelStorei(gl.UNPACK_ALIGNMENT,2);
    gl.useProgram(this.up); gl.uniform1i(this.ul.uPx,7); gl.uniformMatrix3fv(this.ul.uM,true,M); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.viewport(0,0,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.src,0);
    for(let y=0;y<h;y+=R){ const n=Math.min(R,h-y); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,n,gl.RGB_INTEGER,gl.UNSIGNED_SHORT,px.subarray(y*w*3,(y+n)*w*3)); gl.scissor(0,y,w,n); gl.uniform1i(this.ul.uY,y); gl.drawArrays(gl.TRIANGLES,0,3); }
    gl.disable(gl.SCISSOR_TEST); gl.pixelStorei(gl.UNPACK_ALIGNMENT,4); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(fb); gl.deleteTexture(t);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.generateMipmap(gl.TEXTURE_2D);
    const q=Math.max(1,Math.max(w,h)/420), sw=Math.max(1,Math.floor(w/q)), sh=Math.max(1,Math.floor(h/q)), L=new Float32Array(sw*sh);
    const step=Math.max(1,Math.floor(q/4)), lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4, gam=v=>v<=0?0:v>=1?1:v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
    for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){ let s=0,c=0;
      for(let yy=Math.floor(y*q);yy<Math.min(h,(y+1)*q);yy+=step) for(let xx=Math.floor(x*q);xx<Math.min(w,(x+1)*q);xx+=step){ const i=(yy*w+xx)*3, r=lin(px[i]/65535), g=lin(px[i+1]/65535), b=lin(px[i+2]/65535);
        s+=gam(M[0]*r+M[1]*g+M[2]*b)*.2126+gam(M[3]*r+M[4]*g+M[5]*b)*.7152+gam(M[6]*r+M[7]*g+M[8]*b)*.0722; c++; }
      L[y*sw+x]=s/c; }
    this.lens=lens||null; this.isRaw=true; // free()가 앞 사진의 것을 지운 뒤에 둔다
    // RAW는 어둡게 기록되므로 밝은 쪽 2% 지점이 0.93에 오도록 기본 노출을 올린다.
    const p=Float32Array.from(L).sort()[Math.floor(L.length*.98)];
    this.base=Math.min(3,Math.max(0,Math.log2(lin(.93)/Math.max(lin(p),1e-4))));
    this.setGuide(L,sw,sh);
  }
  setGuide(L,w,h){ const gl=this.gl; if(this.gf) gl.deleteTexture(this.gf); this.gf=this.newTex(1,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.FLOAT,guided(L,w,h)); }
  // 원본 (u,v) 둘레의 평균 색을 색상 범위 마스크가 쓰는 OKLab 값으로 읽는다
  pick(u,v) {
    const gl=this.gl, n=5, r=Math.max(1,Math.max(this.w,this.h)/1200); let s=[0,0,0]; const x=Math.round(u*this.w), y=Math.round(v*this.h), k=Math.round(r*n);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.src,0);
    const x0=Math.max(0,Math.min(this.w-1,x-(k>>1))), y0=Math.max(0,Math.min(this.h-1,y-(k>>1))), w=Math.min(k,this.w-x0), h=Math.min(k,this.h-y0), fl=this.base>0&&this.half, b=fl?new Float32Array(w*h*4):new Uint8Array(w*h*4);
    gl.readPixels(x0,y0,w,h,gl.RGBA,fl?gl.FLOAT:gl.UNSIGNED_BYTE,b); if(this.ft) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.ft,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    for(let i=0;i<b.length;i+=4) for(let c=0;c<3;c++){ const q=fl?Math.max(0,Math.min(1,b[i+c])):b[i+c]/255; s[c]+=(q<=.04045?q/12.92:((q+.055)/1.055)**2.4)*2**this.base; }
    const [R,G,B]=s.map(q=>q/(w*h)), l=Math.cbrt(.4122214708*R+.5363325363*G+.0514459929*B), m=Math.cbrt(.2119034982*R+.6806995451*G+.1073969566*B), t=Math.cbrt(.0883024619*R+.2817188376*G+.6299787005*B);
    return [.2104542553*l+.793617785*m-.0040720468*t,1.9779984951*l-2.428592205*m+.4505937099*t,.0259040371*l+.7827717662*m-.808675766*t].map(q=>+q.toFixed(4));
  }
  static pack(px,w,h){ return pack(px,w,h); } static unpack(d){ return unpack(d); }
  // 이 사진에 쓸 수 있는 프로필들. list: Map(이름 → RAW는 PhotoProfile.develop, 그 밖의 사진은 swap의 결과). 표는 처음 쓸 때 올린다
  setProfiles(list){ const gl=this.gl; for(const p of this.profs?.values()||[]) for(const t of p?.tex||[]) gl.deleteTexture(t); this.profs=list; }
  profile(name){
    let p=name&&this.profs?self.PhotoProfile.pick(this.profs,name):null; if(!p||p.tex) return p||null; const gl=this.gl, t3=(unit,m)=>{ if(!m) return null; const t=gl.createTexture(), d=new Float32Array(m.h*m.s*m.v*4); for(let i=0;i<d.length/4;i++) for(let c=0;c<3;c++) d[i*4+c]=m.data[i*3+c];
      gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_3D,t); gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA16F,m.s,m.h,m.v,0,gl.RGBA,gl.FLOAT,d);
      for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.REPEAT],[gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D,k,v); return t; };
    if(p.lut){ const t=gl.createTexture(), n=p.n; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_3D,t); gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA16F,n,n,n,0,gl.RGBA,gl.FLOAT,p.lut);
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D,k,gl.LINEAR); for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D,k,gl.CLAMP_TO_EDGE); p.tex=[t]; return p; }
    const c=this.newTex(11,false), d=new Float32Array(p.curve.length*4); p.curve.forEach((v,i)=>d[i*4]=v); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,p.curve.length,1,0,gl.RGBA,gl.FLOAT,d);
    p.tex=[t3(9,p.hs),t3(10,p.look),c]; return p;
  }
  free(){ const gl=this.gl; this.onFree?.(); this.setProfiles(null); this.dropRes(); this.dropSharp(); this.glints=null; this.lens=this.fringe=this.geoKey=null; if(this.src) gl.deleteTexture(this.src); if(this.gf) gl.deleteTexture(this.gf); this.src=this.gf=null; this.masks.reset(); this.skin.reset(); }
  // 원본 텍스처의 일부를 읽고 쓴다. 값은 0~1 RGBA. 지우개와 AI 노이즈 제거가 쓰고, 쓴 뒤에는 touchSrc()를 부른다
  peek(tex,x,y,w,h,lv,buf){ const gl=this.gl; this.pfb??=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,this.pfb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,lv);
    gl.readPixels(x,y,w,h,gl.RGBA,buf instanceof Float32Array?gl.FLOAT:gl.UNSIGNED_BYTE,buf); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,null,0); gl.bindFramebuffer(gl.FRAMEBUFFER,null); return buf; }
  poke(tex,x,y,w,h,buf){ const gl=this.gl; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,tex); gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,w,h,gl.RGBA,buf instanceof Float32Array?gl.FLOAT:gl.UNSIGNED_BYTE,buf); }
  readSrc(x,y,w,h,lv=0){ if(this.isRaw&&this.half) return this.peek(this.src,x,y,w,h,lv,new Float32Array(w*h*4)); return Float32Array.from(this.peek(this.src,x,y,w,h,lv,new Uint8Array(w*h*4)),v=>v/255); }
  writeSrc(x,y,w,h,d){ if(this.sharp) this.pokeSharp(x,y,w,h,new Uint8Array(w*h).fill(128)); // 지우개가 바꾼 자리에는 AI 선명 효과가 맞지 않는다
    this.poke(this.src,x,y,w,h,this.isRaw&&this.half?d:Uint8Array.from(d,v=>Math.max(0,Math.min(255,v*255+.5)))); }
  touchSrc(){ const gl=this.gl; this.glints=null; if(this.sharp) this.touchSharp(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.generateMipmap(gl.TEXTURE_2D);
    let lv=0, w=this.w, h=this.h; while(Math.max(w,h)>640){ lv++; w=Math.max(1,w>>1); h=Math.max(1,h>>1); }
    const d=this.readSrc(0,0,w,h,lv).map(v=>Math.max(0,Math.min(1,v))), L=new Float32Array(w*h); for(let i=0;i<L.length;i++) L[i]=d[i*4]*.2126+d[i*4+1]*.7152+d[i*4+2]*.0722; this.setGuide(L,w,h); this.masks.reset(); this.skin.stale(); }
  // AI 노이즈 제거의 차이값. 8비트이고 128이 0, 끝값이 ±scale이다. 네 번째 값은 굵은 노이즈의 밝기다
  startRes(scale){ const gl=this.gl; this.dropRes(); while(gl.getError()); const t=this.newTex(7,true); gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(this.w,this.h))),gl.RGBA8,this.w,this.h);
    if(gl.getError()){ gl.deleteTexture(t); throw new Error('memory'); } this.res=t; this.resScale=scale; this.resOn=false; }
  readRes(x,y,w,h){ return this.peek(this.res,x,y,w,h,0,new Uint8Array(w*h*4)); }
  writeRes(x,y,w,h,d){ this.poke(this.res,x,y,w,h,d); }
  touchRes(){ const gl=this.gl; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.res); gl.generateMipmap(gl.TEXTURE_2D); this.resOn=true; }
  // AI 선명 효과의 밝기 차이. 8비트이고 128이 0이다
  startSharp(){ const gl=this.gl; this.dropSharp(); while(gl.getError()); const t=this.newTex(15,true); gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(Math.max(this.w,this.h))),gl.R8,this.w,this.h); if(gl.getError()){ gl.deleteTexture(t); throw new Error('memory'); } this.sharp=t; this.sharpOn=false; }
  pokeSharp(x,y,w,h,d){ const gl=this.gl; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D,this.sharp); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,w,h,gl.RED,gl.UNSIGNED_BYTE,d); gl.pixelStorei(gl.UNPACK_ALIGNMENT,4); }
  touchSharp(){ const gl=this.gl; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D,this.sharp); gl.generateMipmap(gl.TEXTURE_2D); this.sharpOn=true; }
  dropSharp(){ this.toss(this.sharp); this.sharp=null; this.sharpOn=false; }
  // AI 결과를 저장하는 동안 다른 사진을 열어도 그 텍스처를 끝까지 읽을 수 있게 붙잡아 둔다. 돌려준 함수를 부르면 놓는다
  hold(tex){ (this.held??=new Map()).set(tex,false); return ()=>{ const gone=this.held.get(tex); this.held.delete(tex); if(gone) this.gl.deleteTexture(tex); }; }
  toss(tex){ if(!tex) return; if(this.held?.has(tex)) this.held.set(tex,true); else this.gl.deleteTexture(tex); }
  dropRes(){ this.toss(this.res); this.res=null; this.resOn=false; }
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
  toSrc(P,x,y,crop=P.crop){ const g=this.frame(P), p=this.lay(g,((crop.x+x*crop.w-.5)*g.w+g.cx)/g.hd,((crop.y+y*crop.h-.5)*g.h+g.cy)/g.hd); if(!p) return [NaN,NaN]; const u=p[0]*g.hd/this.w+.5, v=p[1]*g.hd/this.h+.5, [a,b]=this.skin.shift(P,u,v); return [u+a,v+b]; }
  fromSrc(P,u,v,crop=P.crop){
    { const U=u, V=v; if(P.person) for(let i=0;i<5;i++){ const [a,b]=this.skin.shift(P,u,v); u=U-a; v=V-b; } }
    const g=this.frame(P), H=g.H, a=(u-.5)*this.w/g.hd, b=(v-.5)*this.h/g.hd, r=Math.hypot(a,b); let q=r;
    for(let i=0;i<12;i++){ const e=1e-4, f=t=>t*poly(g.L,t*t)-r, d=(f(q+e)-f(q-e))/(2*e); q=Math.max(0,Math.min(3,q-f(q)/(d||1))); }
    const m=r?q/r:1, X=a*m, Y=b*m, [A,B,C,D,E,G,I,J,K]=H, // 역행렬을 곱한다
      x=(E*K-G*J)*X+(C*J-B*K)*Y+(B*G-C*E), y=(G*I-D*K)*X+(A*K-C*I)*Y+(C*D-A*G), z=(D*J-E*I)*X+(B*I-A*J)*Y+(A*E-B*D);
    return [((x/z*g.hd-g.cx)/g.w+.5-crop.x)/crop.w,((y/z*g.hd-g.cy)/g.h+.5-crop.y)/crop.h];
  }
  outSize(P,full){ const f=this.frame(P), c=full?FULL:P.crop; return {w:Math.max(1,Math.round(f.w*c.w)),h:Math.max(1,Math.round(f.h*c.h))}; }
  // show: 빨갛게 표시할 마스크 번호
  uniforms(P,crop,flip,show=-1) {
    this.use(PhotoEngine.needsFull(P));
    const gl=this.gl,l=this.loc,f=this.frame(P),v=(n,a)=>gl.uniform4f(l[n],...a), ca=P.ca?this.fringe:null;
    gl.useProgram(this.pr); gl.uniformMatrix3fv(l.uH,true,f.H); gl.uniform2f(l.uCen,f.cx,f.cy);
    v('uLens',f.L); v('uVg',f.V); v('uCaR',ca?.r||ONE); v('uCaB',ca?.b||ONE); gl.uniform1i(l.uCa,ca?1:0);
    gl.uniform4f(l.uCrop,crop.x,crop.y,crop.w,crop.h); gl.uniform2f(l.uFrame,f.w,f.h); gl.uniform2f(l.uSize,this.w,this.h);
    const any=this.profile(P.cam), pr=any?.lut?null:any, n=(m,e)=>m?[m.s,m.h,m.v,e?1:0]:[0,0,0,0]; gl.uniform1i(l.uProf,pr?1:0); gl.uniform1i(l.uLut,any?.lut?1:0);
    if(any?.lut){ gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_3D,any.tex[0]); }
    if(pr){ gl.uniformMatrix3fv(l.uTo,true,pr.to); gl.uniformMatrix3fv(l.uFrom,true,pr.from); v('uHsN',n(pr.hs,pr.hsEnc)); v('uLkN',n(pr.look,pr.lookEnc)); [gl.TEXTURE_3D,gl.TEXTURE_3D,gl.TEXTURE_2D].forEach((k,i)=>{ gl.activeTexture(gl.TEXTURE9+i); gl.bindTexture(k,pr.tex[i]); }); }
    gl.uniform1f(l.uBase,pr?pr.ev:this.base); gl.uniform1f(l.uFlip,flip?1:0); gl.uniform4f(l.uPart,0,0,0,0);
    for(const k in U) gl.uniform1f(l[k],(P[U[k][0]]??U[k][2]??0)*U[k][1]);
    this.colors(P); this.effects(P,f);
    { const k=this.resOn?this.resScale*255/127:0, p=PhotoDenoise.power(P.ai)*k; gl.uniform4f(l.uAi,p,p,p,PhotoDenoise.deep(P.ai)*k); } gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D,this.resOn?this.res:this.src);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,this.src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,this.gf);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D,PhotoEngine.needsSoft(P)&&this.soft||this.src);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D,this.sharpOn?this.sharp:this.src); gl.uniform1f(l.uAis,this.sharpOn?(P.ais||0)/100*self.PhotoSharpen.GAIN:0);
    const y=(P.eyes||[]).slice(0,EYES); gl.uniform1i(l.uEyeN,y.length);
    if(y.length){ gl.uniform4fv(l.uEye,y.flatMap(e=>{ const k=.65+e.size*.0112; return [e.x,e.y,e.rx*k,e.ry*k]; })); gl.uniform1fv(l.uEyeK,y.map(e=>1-e.dark*.009)); }
    this.masks.bind(P,l,show); this.maskFx(P); this.skin.bind(P,l);
  }
  // 마스크마다 주는 색상 혼합과 효과. 마스크 그림을 만들 때 쓴 자리(4, 5)를 이어서 쓴다
  maskFx(P) {
    const gl=this.gl,l=this.loc; if(!l.uMfN) return; const M=mfx(P); gl.uniform1i(l.uMfN,M.length); const skin=this.skin.ready(P); if(!M.length&&!skin) return;
    const soft=this.softs(P), d=new Float32Array(MD*(MASKS+1)*4), fx=P.maskFx!==0;
    M.forEach(({i,a,k},j)=>{ const put=(x,...v)=>d.set(v,(j*MD+x)*4), n=(q,z=0)=>(a[q]??z)/100, pts=(a.pts||[]).slice(0,POINTS), mix=MFX.mix.some(q=>a[q]);
      for(let c=0;c<8;c++) put(c,n('hue'+c)*k,n('sa'+c)*k,n('lu'+c)*k,[mix?1:0,pts.length,i][c]||0);
      if(fx&&a.my>0) put(8,n('my')*k,n('mys'),n('myw'),soft.indexOf(50)); if(fx&&a.lga>0){ put(9,n('lga')*k,a.lgt||0,n('lgb'),n('lgc')); put(10,n('lgw'),soft.indexOf(a.lgs??50),0,0); }
      pts.forEach((p,c)=>{ put(11+c,...p.c,.035+.0023*p.r); put(11+POINTS+c,p.h/100*k,p.s/100*k,p.l/100*k,p.v/100*k); }); });
    if(skin) d.set(this.skin.row(P),MASKS*MD*4); // 인물수정의 값(SKIN의 pk)
    if(!this.md){ this.md=this.newTex(5,false); for(const q of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,q,gl.NEAREST); }
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D,this.md); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,MD,MASKS+1,0,gl.RGBA,gl.FLOAT,d);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY,soft.length?this.msoft:null);
  }
  // 마스크의 효과에 필요한 흐린 그림들: 서로 다른 "부드럽게" 값. 신비로운 효과는 50을 쓴다
  softs(P){ return [...new Set(mfx(P,true).flatMap(({a})=>[...a.my>0?[50]:[],...a.lga>0?[a.lgs??50]:[]]))]; }
  // 톤 커브, 색 혼합, 컬러 그레이딩, 카메라 보정
  colors(P) {
    const gl=this.gl,l=this.loc,n=k=>(P[k]||0)/100, cv=curved(P), mix=[0,1,2,3,4,5,6,7].flatMap(i=>[n('hue'+i),n('sa'+i),n('lu'+i)]), cal=CAL.some(k=>P[k]);
    gl.activeTexture(gl.TEXTURE8); if(!this.tone) { this.tone=this.newTex(8,false); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,256,1,0,gl.RGBA,gl.FLOAT,new Float32Array(1024)); } gl.bindTexture(gl.TEXTURE_2D,this.tone);
    if(cv){ const key=JSON.stringify([P.curve,...REGION.map(k=>P[k]),P.cv1,P.cv2,P.cv3]); if(key!==this.toneKey){ this.toneKey=key; const f=[...['r','g','b'].map(c=>spline(P.curve?.[c])),master(P)], d=new Float32Array(1024); for(let i=0;i<256;i++) f.forEach((g,c)=>d[i*4+c]=g(i/255)); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RGBA,gl.FLOAT,d); } }
    gl.uniform1i(l.uCv,cv?1:0); gl.uniform1i(l.uMix,mix.some(Boolean)?1:0); gl.uniform3fv(l.uHsl,mix);
    const g=[0,1,2,3].flatMap(i=>[...tint(P['g'+i+'h']||0,P['g'+i+'s']||0),n('g'+i+'l')]); gl.uniform1i(l.uGrd,g.some(Boolean)?1:0); gl.uniform4fv(l.uGr,g); gl.uniform2f(l.uGb,n('gbal'),(P.gbl??50)/100);
    gl.uniform1i(l.uCal,cal?1:0); if(cal) gl.uniformMatrix3fv(l.uPrim,true,primaries(P));
  }
  // 효과 탭의 값, 포인트 색상, 해와 불빛의 자리
  effects(P,f) {
    const gl=this.gl,l=this.loc, a=new Float32Array(FX.length+3&~3), big=Math.max(f.w,f.h), at=(u,v)=>{ const [x,y]=this.fromSrc(P,u,v,FULL); return [(x-.5)*f.w/big,(y-.5)*f.h/big]; }; FX.forEach(([k,d],i)=>a[i]=(P[k]??d)/100); a[FX.length-1]=P.bw?1:0; gl.uniform4fv(l.uFx,a);
    const pts=(P.pts||[]).slice(0,POINTS); gl.uniform1i(l.uPtN,pts.length); gl.uniform1i(l.uPtShow,P.ptShow??-1);
    if(pts.length){ gl.uniform4fv(l.uPtA,pts.flatMap(p=>[...p.c,.035+.0023*p.r])); gl.uniform4fv(l.uPtB,pts.flatMap(p=>[p.h/100,p.s/100,p.l/100,p.v/100])); }
    if(P.sra>0){ const [u,v]=this.sunAt(P), out=u<0||v<0||u>1||v>1; gl.uniform3f(l.uSun,...at(u,v),out?0:1); }
    if(P.ml>0){ const s=this.lights().stars.slice(0,STARS).map(q=>[...at(q.x,q.y),q.size,q.k]).filter(q=>q.every(isFinite)); gl.uniform1i(l.uStarN,s.length); if(s.length) gl.uniform4fv(l.uStar,s.flat()); }
  }
  static needsFull(P){ return !!P.person||P.pts?.length>0||P.glow>0||FXON.some(k=>P[k]>0)||mfx(P).length>0; }
  static needsSoft(P){ return P.glow>0||P.sra>0||P.atm>0||P.my>0||P.lga>0||mfx(P,true).length>0; }
  // 해의 자리(원본의 0~1). 고르지 않았으면 가장 밝은 곳
  sunAt(P){ return P.sun||this.lights().sun; }
  // 원본에서 작고 밝은 불빛들과 가장 밝은 곳을 찾는다. 사진마다 한 번만 한다
  lights() {
    if(this.glints) return this.glints; let lv=0,w=this.w,h=this.h; while(Math.max(w,h)>800){ lv++; w=Math.max(1,w>>1); h=Math.max(1,h>>1); }
    const d=this.readSrc(0,0,w,h,lv), n=w*h, g=2**(this.base/2.4), Y=new Float32Array(n); for(let i=0;i<n;i++) Y[i]=Math.min(1,Math.max(0,d[i*4]*.3+d[i*4+1]*.5+d[i*4+2]*.2)*g);
    // 누적합으로 네모 안의 평균을 바로 구한다
    const S=new Float64Array((w+1)*(h+1)); for(let y=0;y<h;y++){ let r=0; for(let x=0;x<w;x++){ r+=Y[y*w+x]; S[(y+1)*(w+1)+x+1]=S[y*(w+1)+x+1]+r; } }
    const mean=(x,y,r)=>{ const a=Math.max(0,x-r),b=Math.min(w,x+r+1),c=Math.max(0,y-r),e=Math.min(h,y+r+1); return (S[e*(w+1)+b]-S[c*(w+1)+b]-S[e*(w+1)+a]+S[c*(w+1)+a])/((b-a)*(e-c)); };
    let sun=[.5,.1], top=-1; const R=Math.round(Math.max(w,h)*.03); for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4){ const v=mean(x,y,R)-y/h*.12-Math.abs(x/w-.5)*.02; if(v>top){ top=v; sun=[(x+.5)/w,(y+.5)/h]; } }
    const seen=new Uint8Array(n), stars=[], max=n*.004, far=Math.round(Math.max(w,h)*.035);
    for(let s=0;s<n;s++){ if(seen[s]||Y[s]<.8) continue; const st=[s]; seen[s]=1; let k=0,X=0,Z=0,m=0; while(st.length){ const p=st.pop(), x=p%w, y=(p-x)/w; k++; X+=x; Z+=y; m=Math.max(m,Y[p]); for(const q of [x?p-1:-1,x<w-1?p+1:-1,p-w,p+w]) if(q>=0&&q<n&&!seen[q]&&Y[q]>=.8){ seen[q]=1; st.push(q); } }
      if(k>max) continue; const x=X/k, y=Z/k, c=m-mean(Math.round(x),Math.round(y),far); if(c<.45) continue; stars.push({x:(x+.5)/w,y:(y+.5)/h,size:Math.min(1,.45+Math.sqrt(k/max)*.8),k:Math.min(1,c*1.3),v:c*Math.sqrt(k)}); }
    stars.sort((a,b)=>b.v-a.v); const keep=[]; for(const q of stars) if(keep.length<STARS&&!keep.some(o=>Math.hypot((o.x-q.x)*w,(o.y-q.y)*h)<Math.max(w,h)*.015)) keep.push(q);
    return this.glints={stars:keep,sun};
  }
  // 그리기 전에 한 번: 색수차를 재고, 효과에 쓸 흐린 그림들을 만든다
  prepare(P) {
    if(P.ca&&!this.fringe) this.fringe=this.lens?.r?{r:this.lens.r,b:this.lens.b}:self.PhotoFringe?.(this,P)||{r:ONE,b:ONE};
    if(P.ml>0||P.sra>0) this.lights(); // 그릴 곳을 정한 뒤에 원본을 읽으면 그릴 곳이 풀린다
    this.masks.build(P.masks); if(P.person) this.skin.build(); if(!PhotoEngine.needsSoft(P)) return;
    const gl=this.gl, S=320, f=this.frame(P), k=S/Math.max(f.w,f.h), w=Math.max(8,Math.round(f.w*k)), h=Math.max(8,Math.round(f.h*k)), F=this.half;
    if(!this.blur){ const p=this.blur=this.program(VERT,BLUR); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p,'uT'),6); this.bl=Object.fromEntries(['uD','uS','uMode','uPick'].map(n=>[n,gl.getUniformLocation(p,n)])); this.gfb=gl.createFramebuffer(); }
    if(this.gw!==w||this.gh!==h){ this.gw=w; this.gh=h;
      for(const [n,m] of [['gl0',1],['gl1',1],['gl2',1],['soft',2]]){ gl.deleteTexture(this[n]||null); this[n]=this.newTex(6,false); gl.texImage2D(gl.TEXTURE_2D,0,F?gl.RGBA16F:gl.RGBA8,w*m,h*m,0,gl.RGBA,F?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null); } }
    // to: 그릴 곳. q가 있으면 이어 붙인 그림의 그 칸에 그린다
    const to=(t,q)=>{ if(t.layer>=0) gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,this.msoft,0,t.layer); else gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); gl.viewport(q&1?w:0,q>>1?h:0,w,h); };
    const pass=(a,b,q,dx,dy,mode=0,pick=-9)=>{ to(b,q); gl.bindTexture(gl.TEXTURE_2D,a); gl.uniform2f(this.bl.uD,dx/w,dy/h); gl.uniform1i(this.bl.uMode,mode); gl.uniform1f(this.bl.uPick,pick); gl.drawArrays(gl.TRIANGLES,0,3); };
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.gfb); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); to(this.gl0);
    this.uniforms({...P,...FXOFF,ptShow:-1,vig:0,grain:0,shp:0,nl:0,nc:0,fp:0,fg:0},FULL,false); gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(this.blur); gl.activeTexture(gl.TEXTURE6);
    if(P.glow>0){ const t=P.gls??1, r=S*(.02+.0013*(P.glr??50)), pick=((P.glt??50)-50)*.008;
      if(t<3){ const R=r*(t===0?1.5:t===2?.7:1); pass(this.gl0,this.gl2,0,R,0,1,pick); pass(this.gl2,this.soft,0,0,R); }
      else { const a=(P.gld||0)*Math.PI/180, x=Math.cos(a), y=Math.sin(a), R=r*(t===3?2.6:4), n=.6+(P.glf??30)*.09; // 모션은 한쪽으로 끌리고, 스트릭은 양쪽으로 길게 뻗는다
        pass(this.gl0,this.gl2,0,x*R,y*R,t===3?4:1,pick); pass(this.gl2,this.gl1,0,x*R/12,y*R/12); pass(this.gl1,this.soft,0,-y*n,x*n); } }
    if(P.my>0||P.lga>0){ const r=S*(.008+.0011*(P.lga>0?P.lgs??50:50)); pass(this.gl0,this.gl2,0,r,0); pass(this.gl2,this.soft,1,0,r); }
    const S2=this.softs(P); if(S2.length){ const key=[w,h].join();
      if(this.msKey!==key||this.msN<S2.length){ this.msKey=key; this.msN=S2.length; if(this.msoft) gl.deleteTexture(this.msoft); this.msoft=gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.msoft); gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,F?gl.RGBA16F:gl.RGBA8,w,h,this.msN);
        for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v); gl.activeTexture(gl.TEXTURE6); }
      S2.forEach((v,i)=>{ const r=S*(.008+.0011*v); pass(this.gl0,this.gl2,0,r,0); pass(this.gl2,{layer:i},0,0,r); }); }
    if(P.sra>0){ const [x,y]=this.fromSrc(P,...this.sunAt(P),FULL); gl.uniform2f(this.bl.uS,x,y); pass(this.gl0,this.gl2,0,0,0,2); pass(this.gl2,this.gl1,0,(.05+.004*(P.srf??50))*w,w,5); pass(this.gl1,this.soft,2,2,2); } // 가린 자리의 경계도 빛줄기처럼 옆으로 번진다. pass는 넘긴 값을 w와 h로 나누므로 곱해서 넘긴다
    if(P.atm>0){ const r=S*.05; pass(this.gl0,this.gl2,0,r,0,3); pass(this.gl2,this.soft,3,0,r); }
    gl.useProgram(this.pr); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  // 보정한 사진의 (x,y)(자르기 안의 0~1) 둘레의 평균 색(0~1)
  probe(P,x,y){ const o=this.outSize(P), k=Math.min(1,1000/Math.max(o.w,o.h)), w=Math.max(5,Math.round(o.w*k)), h=Math.max(5,Math.round(o.h*k)), n=5, d=this.read(P,w,h,Math.max(0,Math.min(w-n,Math.round(x*w)-2)),Math.max(0,Math.min(h-n,Math.round(y*h)-2)),n,n), s=[0,0,0]; for(let i=0;i<d.length;i++) if(i%4<3) s[i%4]+=d[i]/255/n/n; return s; }
  // 화면에 그리기. box: 캔버스 안에서 사진이 놓일 자리(기기 픽셀)
  draw(P,box,full,show) {
    const gl=this.gl; if(this.src) this.prepare(P); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,this.canvas.width,this.canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(.149,.149,.153,1); gl.clear(gl.COLOR_BUFFER_BIT);
    if(!this.src) return;
    // 크게 확대해 그래픽 장치가 그릴 수 있는 크기를 넘으면(넘는 만큼 찌그러진다) 화면에 보이는 부분만 그린다
    let r=box; const big=Math.max(box.w,box.h)>this.span; if(big){ const x=Math.max(0,box.x), y=Math.max(0,box.y); r={x,y,w:Math.min(this.canvas.width,box.x+box.w)-x,h:Math.min(this.canvas.height,box.y+box.h)-y}; if(r.w<1||r.h<1) return; }
    const y=this.canvas.height-r.y-r.h;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(r.x,y,r.w,r.h); gl.viewport(r.x,y,r.w,r.h);
    this.uniforms(P,full?FULL:P.crop,true,show); if(big) gl.uniform4f(this.loc.uPart,(r.x-box.x)/box.w,(r.y-box.y)/box.h,1-r.w/box.w,1-r.h/box.h); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.SCISSOR_TEST);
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
          x.putImageData(new ImageData(this.read(P,W,H,tx,ty,tw,th,i>0),tw,th),tx,ty); onProgress?.(++i/n); await rest(); }
        return {canvas:c,reduced:!maxEdge&&f<1}; }
      if(W*H<1e6) throw new Error('canvas'); c.width=c.height=0; f*=.8;
    }
  }
};
self.PhotoEngine.tilt=tilt; self.PhotoEngine.rest=rest; self.PhotoEngine.F=F; // sRGB(0~1)를 OKLab으로
const okLab=c=>{ const [R,G,B]=c.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4), l=Math.cbrt(.4122214708*R+.5363325363*G+.0514459929*B), m=Math.cbrt(.2119034982*R+.6806995451*G+.1073969566*B), s=Math.cbrt(.0883024619*R+.2817188376*G+.6299787005*B); return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s].map(v=>+v.toFixed(4)); };
Object.assign(self.PhotoEngine,{spline,master,curved,EXTRA,FXOFF,FXON,POINTS,MFX,okLab});
}

// 카메라 색 프로필(DCP) 읽기. 어도비 파일은 앱에 넣지 않고, 사용자가 가진 파일을 그대로 읽는다. 형식은 DNG 규격의 Camera Profile을 따른다
{
// 행렬은 모두 3×3, 행 우선
const mul=(a,b)=>[0,1,2].flatMap(i=>[0,1,2].map(j=>a[i*3]*b[j]+a[i*3+1]*b[j+3]+a[i*3+2]*b[j+6]));
const by=(m,v)=>[0,1,2].map(i=>m[i*3]*v[0]+m[i*3+1]*v[1]+m[i*3+2]*v[2]);
const inv=m=>{ const [a,b,c,d,e,f,g,h,i]=m, A=e*i-f*h, B=f*g-d*i, C=d*h-e*g, k=1/(a*A+b*B+c*C); return [A,c*h-b*i,b*f-c*e,B,a*i-c*g,c*d-a*f,C,b*g-a*h,a*e-b*d].map(v=>v*k); };
const diag=v=>[v[0],0,0,0,v[1],0,0,0,v[2]], mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const PRO=[.7976749,.1351917,.0313534,.2880402,.7118741,.0000857,0,0,.82521], // ProPhoto → XYZ(D50)
  SRGB=[.4360747,.3850649,.1430804,.2225045,.7168786,.0606169,.0139322,.0971045,.7141733]; // sRGB → XYZ(D50)
const D50=[.9642,1,.8249], BRAD=[.8951,.2664,-.1614,-.7502,1.7135,.0367,.0389,-.0685,1.0296];
const KELVIN={1:5500,2:3500,3:2850,4:5500,9:5500,10:6500,11:7500,12:6400,13:5000,14:4200,15:3450,17:2850,18:5500,19:6500,20:5500,21:6500,22:7500,23:5000,24:3200};
const read=(buf,want)=>{ // want: 모델 이름만 필요하면 그 태그만 읽는다
  const v=new DataView(buf), le=v.getUint16(0)===0x4949, o0=v.getUint32(4,le), t={}; if((!le&&v.getUint16(0)!==0x4d4d)||v.getUint16(2,le)!==0x4352) throw new Error('dcp');
  for(let i=0,n=v.getUint16(o0,le);i<n;i++){ const e=o0+2+i*12, tag=v.getUint16(e,le), type=v.getUint16(e+2,le), c=v.getUint32(e+4,le), size={1:1,2:1,3:2,4:4,5:8,7:1,9:4,10:8,11:4}[type]; if(!size||want&&!want.includes(tag)) continue;
    const p=size*c>4?v.getUint32(e+8,le):e+8; if(p+size*c>buf.byteLength) throw new Error('dcp');
    t[tag]=type===2||type===1&&tag!==50941?new TextDecoder().decode(new Uint8Array(buf,p,c)).replace(/\0[\s\S]*$/,''):
      Array.from({length:c},(_,j)=>type===3?v.getUint16(p+j*2,le):type===4?v.getUint32(p+j*4,le):type===9?v.getInt32(p+j*4,le):type===11?v.getFloat32(p+j*4,le):type===10?v.getInt32(p+j*8,le)/v.getInt32(p+j*8+4,le):type===5?v.getUint32(p+j*8,le)/v.getUint32(p+j*8+4,le):v.getUint8(p+j)); }
  return t;
};
function parse(buf){
  const t=read(buf); if(!t[50936]||!t[50721]) throw new Error('dcp');
  const table=(dims,data)=>{ if(!dims||!data) return null; const [h,s,v=1]=dims; if(h<1||s<2||data.length!==h*s*v*3) throw new Error('dcp'); return {h,s,v,data}; };
  return {name:t[50936],model:t[50708]||'',copyright:t[50942]||'',ill:[t[50778]?.[0],t[50779]?.[0]],cm:[t[50721],t[50722]],fm:[t[50964],t[50965]],
    hs:[table(t[50937],t[50938]),table(t[50937],t[50939])],hsEnc:t[51107]?.[0]===1,look:table(t[50981],t[50982]),lookEnc:t[51108]?.[0]===1,curve:t[50940]||null,ev:t[51109]?.[0]??null};
}
// 카메라가 잰 흰색(neutral)에서 색온도를 구해, 두 조명용 값을 얼마나 섞을지 정한다
function blend(p,neutral){
  const [a,b]=p.ill.map(i=>KELVIN[i]), two=!!(p.cm[1]&&a&&b&&a!==b); let t=two?.5:0, white=D50;
  for(let i=0;i<30;i++){ const x=by(inv(two?mix(p.cm[0],p.cm[1],t):p.cm[0]),neutral), s=x[0]+x[1]+x[2], X=x[0]/s, Y=x[1]/s; white=[X/Y,1,(1-X-Y)/Y]; if(!two) break;
    const n=(X-.332)/(.1858-Y), T=Math.max(1500,Math.min(50000,449*n**3+3525*n**2+6823.3*n+5520.33)), k=Math.max(0,Math.min(1,(1/T-1/a)/(1/b-1/a))); if(Math.abs(k-t)<1e-5) break; t=(t+k)/2; }
  return {t,white};
}
// 점들을 부드럽게 잇는 곡선(자연 3차 스플라인)
function spline(pts){
  const n=pts.length/2, x=pts.filter((_,i)=>!(i%2)), y=pts.filter((_,i)=>i%2), m=new Float64Array(n), c=new Float64Array(n), d=new Float64Array(n);
  for(let i=1;i<n-1;i++){ const h=x[i]-x[i-1], k=x[i+1]-x[i], q=6*((y[i+1]-y[i])/k-(y[i]-y[i-1])/h), w=2*(h+k)-h*c[i-1]; c[i]=k/w; d[i]=(q-h*d[i-1])/w; }
  for(let i=n-2;i>0;i--) m[i]=d[i]-c[i]*m[i+1];
  return v=>{ if(v<=x[0]) return y[0]; if(v>=x[n-1]) return y[n-1]; let a=0,b=n-1; while(b-a>1){ const q=a+b>>1; if(x[q]>v) b=q; else a=q; } const h=x[b]-x[a], s=(x[b]-v)/h, t=1-s; return s*y[a]+t*y[b]+((s**3-s)*m[a]+(t**3-t)*m[b])*h*h/6; };
}
// Adobe 표준처럼 곡선이 들어 있지 않은 프로필은 라이트룸 안의 기본 곡선을 쓴다. 그 값은 넣지 않고, 소니와 루믹스 카메라가 만든 JPEG의 밝기에 맞춰 직접 잰 곡선을 쓴다
const plain=(()=>{ const f=spline([0,0,.1,.055,.2,.165,.3,.345,.4,.53,.5,.68,.6,.785,.7,.865,.8,.925,.9,.97,1,1]); return v=>{ const s=f(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055); return s<=.04045?s/12.92:((s+.055)/1.055)**2.4; }; })();
// 사진 한 장(cam: {m: 카메라 → sRGB, mul: 흰색 배율})에 쓸 값으로 바꾼다. lift: 이 카메라의 기본 노출 보정
function develop(p,cam,lift=0){
  const neutral=cam.mul.map(v=>cam.mul[1]/v), {t,white}=blend(p,neutral);
  let fm=p.fm[0]?(p.fm[1]?mix(p.fm[0],p.fm[1],t):p.fm[0]):null;
  if(!fm){ const cone=v=>by(BRAD,v), a=cone(white), b=cone(D50), cm=p.cm[1]?mix(p.cm[0],p.cm[1],t):p.cm[0], to=mul(inv(BRAD),mul(diag(b.map((v,i)=>v/a[i])),mul(BRAD,mul(inv(cm),diag(neutral))))), y=by(to,[1,1,1])[1]; fm=to.map(v=>v/y); }
  const hs=p.hs[0]&&p.hs[1]?{...p.hs[0],data:mix(p.hs[0].data,p.hs[1].data,t)}:p.hs[0]||p.hs[1], f=p.curve?spline(p.curve):plain, N=1024;
  return {to:mul(inv(PRO),mul(fm,inv(cam.m))),from:mul(inv(SRGB),PRO),hs,hsEnc:p.hsEnc,look:p.look,lookEnc:p.lookEnc,ev:lift+(p.ev||0),
    curve:Float32Array.from({length:N},(_,i)=>f((i/(N-1))**2))}; // 어두운 곳을 촘촘히 담도록 제곱 간격
}
// 표에서 (색조 0~6, 채도, 밝기)에 해당하는 값을 셰이더의 table()과 같은 방법으로 읽는다
const cut=v=>v<0?0:v>1?1:v, gam=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055, lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
function look(t,h,s,e,q){
  const H=h/6*t.h, S=s*(t.s-1), V=e*(t.v-1), i=Math.floor(H), j=Math.min(t.s-2,Math.floor(S)), k=Math.max(0,Math.min(t.v-2,Math.floor(V))), D=t.data; q[0]=q[1]=q[2]=0;
  for(let a=0;a<8;a++){ const z=a>>2, w=(a&1?H-i:1-H+i)*(a&2?S-j:1-S+j)*(z?V-k:1-V+k); if(!w) continue; const o=(((k+z)*t.h+(i+(a&1))%t.h)*t.s+j+(a>>1&1))*3; q[0]+=w*D[o]; q[1]+=w*D[o+1]; q[2]+=w*D[o+2]; }
  return q;
}
// 표로 색을 옮긴다. back: 거꾸로, 옮겨진 뒤의 색에서 옮기기 전의 색을 찾는다
function shift(c,t,enc,back){
  const v=Math.max(...c), d=v-Math.min(...c); if(!t||v<=0) return c; let h=d>0?(v===c[0]?((c[1]-c[2])/d+6)%6:v===c[1]?2+(c[2]-c[0])/d:4+(c[0]-c[1])/d):0, s=d/v, e=enc?gam(v):v; const q=[0,0,0];
  if(back){ const a=h, b=s, f=e; for(let n=0;n<12;n++){ look(t,h,s,e,q); h=(a-q[0]/60+12)%6; s=q[1]>.01?cut(b/q[1]):0; e=q[2]>.01?cut(f/q[2]):0; } } // 이웃한 칸끼리 조금씩만 다른 표라서 되풀이하면 맞는 값으로 모인다
  else { look(t,h,s,e,q); h=(h+q[0]/60+12)%6; s=Math.min(1,s*q[1]); e=Math.min(1,e*q[2]); }
  const o=enc?lin(e):e; return [0,4,2].map(f=>o*(1-s+s*cut(Math.abs((h+f)%6-3)-1)));
}
const bend=(c,f)=>{ const a=Math.max(...c), b=Math.min(...c), A=f(a), B=f(b); return c.map(v=>a>b?B+(A-B)*(v-b)/(a-b):A); };
// JPEG에는 카메라가 이미 색을 입혀 놓았다. 찍을 때의 프로필(from)을 거꾸로 풀어 입히기 전의 색을 어림하고, 고른 프로필(to)을 다시 입힌다.
// 결과는 색을 얼마나 옮길지 적은 n×n×n 표(sRGB 감마). 사진의 색온도는 이미 맞춰져 있으므로 두 조명용 표는 한낮(5500K)에 맞춘다
function swap(from,to,n=33){
  const day=p=>{ const [a,b]=p.ill.map(i=>KELVIN[i]), t=p.cm[1]&&a&&b&&a!==b?cut((1/5500-1/a)/(1/b-1/a)):0, w=by(p.cm[1]?mix(p.cm[0],p.cm[1],t):p.cm[0],[.9568,1,.9214]); return develop(p,{m:[1,0,0,0,1,0,0,0,1],mul:w.map(v=>w[1]/v)}); }; // 흰색은 D55
  const A=day(from), B=day(to), N=A.curve.length-1, up=v=>{ const x=Math.sqrt(cut(v))*N, i=Math.min(N-1,Math.floor(x)); return B.curve[i]+(B.curve[i+1]-B.curve[i])*(x-i); };
  const down=v=>{ let a=0, b=N; while(b-a>1){ const m=a+b>>1; if(A.curve[m]>v) b=m; else a=m; } const d=A.curve[b]-A.curve[a]; return cut((a+(d>0?cut((v-A.curve[a])/d):0))/N)**2; };
  const wide=mul(inv(PRO),SRGB), data=new Float32Array(n**3*4); let o=0;
  for(let b=0;b<n;b++) for(let g=0;g<n;g++) for(let r=0;r<n;r++,o+=4){ const x=[r,g,b].map(v=>v/(n-1)); let c=by(wide,x.map(lin)).map(cut);
    c=shift(shift(bend(c,down),A.look,A.lookEnc,true),A.hs,A.hsEnc,true); c=by(B.from,bend(shift(shift(c,B.hs,B.hsEnc),B.look,B.lookEnc),up)); for(let i=0;i<3;i++) data[o+i]=gam(cut(c[i]))-x[i]; }
  return {n,lut:data};
}
const key=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
// 목록에 필요한 것만 읽는다. 표까지 읽는 parse는 고른 프로필에만 쓴다
const head=buf=>{ const t=read(buf,[50936,50708,51109]); if(!t[50936]||!t[50708]) throw new Error('dcp'); return {name:t[50936],model:t[50708],ev:t[51109]?.[0]??null,buf}; };
self.PhotoProfile={parse,develop,swap,head,key,tools:{mul,by,inv,PRO,SRGB,plain,gam,lin,shift,bend}, // tools: src/camera-look.js가 쓴다
  // map: 이름 → 쓸 값 또는 그 값을 만드는 함수. 처음 쓸 때 만들고, 읽을 수 없으면 null로 남긴다
  pick(map,name){ const k=this.find([...map.keys()].map(n=>({name:n})),name)?.name; let v=map.get(k); if(typeof v==='function'){ try{ v=v(); }catch(e){ console.error(e); v=null; } map.set(k,v); } return v||null; },
  // 카메라 스타일 프로필에는 기본 노출 보정을 상쇄하는 값이 적혀 있다. 그 값으로 이 카메라의 기본 노출 보정을 안다
  lift:list=>-(list.find(p=>/^camera /i.test(p.name)&&p.ev!=null)?.ev||0),
  // 사전 설정이 가리키는 이름을 찾는다. v2는 색온도 숫자만 다르고 색은 같으므로, 정확한 이름이 없으면 짝을 쓴다
  find(list,name){ const b=s=>s.replace(/ v\d+$/i,'').toLowerCase(); return list.find(p=>p.name===name)||list.find(p=>b(p.name)===b(name))||null; },
  LOOK:'Photojam Camera', // RAW 안에 든 카메라 JPG에 맞춘 프로필(src/camera-look.js)의 이름
  label:n=>n===self.PhotoProfile.LOOK?'카메라 JPG 색':n.replace(/^Camera /,'카메라 ').replace(/^Adobe Standard/,'Adobe 표준')};
}

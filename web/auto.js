// 사진을 재서 정하는 값들: 자동 보정, 자동 색온도, 색수차
{
const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4, clamp=(a,b,v)=>Math.max(a,Math.min(b,v));
const TONE={...PhotoEngine.FXOFF,exp:0,con:0,hi:0,sh:0,wh:0,bl:0,vib:0,sat:0,cla:0,vig:0,grain:0,glow:0,shp:0,nl:0,nc:0,masks:[]};
function small(E,P,edge){ const o=E.outSize(P), f=edge/Math.max(o.w,o.h), w=Math.max(1,Math.round(o.w*f)), h=Math.max(1,Math.round(o.h*f)); return {d:E.read(P,w,h),w,h}; }
// 밝기 분포와 채도. 가운데를 조금 더 중요하게 본다
function measure(E,P){
  const {d,w,h}=small(E,P,160), bin=new Float64Array(256); let n=0, sum=0, sq=0, sat=0;
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4){ const r=d[i],g=d[i+1],b=d[i+2], l=r*.2126+g*.7152+b*.0722, u=(x/w-.5)*2, v=(y/h-.5)*2, k=1.3-.5*(u*u+v*v)*.5, mx=Math.max(r,g,b);
    bin[Math.min(255,Math.round(l))]+=k; n+=k; sum+=l/255*k; sq+=(l/255)**2*k; sat+=(mx-Math.min(r,g,b))/Math.max(mx,8)*k; }
  const mean=sum/n, pct=p=>{ let s=0; for(let i=0;i<256;i++){ s+=bin[i]; if(s>=p*n) return i/255; } return 1; }, share=(a,b)=>{ let s=0; for(let i=Math.round(a*255);i<=Math.round(b*255);i++) s+=bin[i]; return s/n; };
  return {mean,std:Math.sqrt(Math.max(0,sq/n-mean*mean)),sat:sat/n,pct,share};
}
// 빛 여섯 가지와 생동감, 채도를 정한다. 색온도와 다른 보정은 그대로 둔다
self.PhotoAuto=(E,P)=>{
  const Q={...P,...TONE}, a=measure(E,Q), mid=(a.pct(.5)+a.mean)/2, near=(v,to,a,b)=>clamp(a,b,Math.round(v*to));
  // 밤처럼 거의 다 어두운 사진은 어두운 느낌을 남긴다
  const goal=.3+.17*clamp(0,1,(a.pct(.9)-.15)/.45);
  Q.exp=clamp(-1.5,1.8,Math.log2(lin(goal)/Math.max(lin(mid),.002))*.72);
  let m=measure(E,Q); const cap=Math.max(.02,a.share(.97,1)+.015);
  for(let i=0;i<6&&Q.exp>0&&m.share(.97,1)>cap;i++){ Q.exp*=.7; m=measure(E,Q); }
  Q.exp=Math.round(Q.exp*20)/20; m=measure(E,Q);
  Q.hi=-near(m.share(.78,1),170,8,65); Q.sh=near(m.share(0,.18),110,5,50);
  m=measure(E,Q);
  Q.con=clamp(-8,22,Math.round((.225-m.std)*140));
  // 가장 밝은 곳과 어두운 곳이 끝에 닿도록 맞춘다
  const seek=(k,lo,hi,p,to)=>{ for(let i=0;i<6;i++){ Q[k]=(lo+hi)/2; if(measure(E,Q).pct(p)<to) lo=Q[k]; else hi=Q[k]; } Q[k]=Math.round((lo+hi)/2); };
  seek('wh',0,40,.995,.965); seek('bl',-30,15,.004,.03);
  m=measure(E,Q); Q.vib=clamp(4,26,Math.round(30-m.sat*50)); Q.sat=m.sat<.3?3:0;
  return Object.fromEntries(['exp','con','hi','sh','wh','bl','vib','sat'].map(k=>[k,Q[k]||0]));
};
// 색온도와 색조: 채도가 낮은 곳이 회색에 가까워지게 하되, 분위기가 남도록 일부만 바꾼다
self.PhotoAutoWB=(E,P)=>{
  const {d}=small(E,{...P,...PhotoEngine.EXTRA,...TONE,temp:0,tint:0,vig:0},160); let s=[0,0,0], n=0;
  for(let i=0;i<d.length;i+=4){ const c=[d[i],d[i+1],d[i+2]].map(v=>v/255), mx=Math.max(...c), mn=Math.min(...c); if(mx>.96||mx<.08) continue; const k=Math.exp(-(((mx-mn)/mx)**2)*12); c.forEach((v,j)=>s[j]+=lin(v)*k); n+=k; }
  if(n<20) return {temp:0,tint:0};
  const [r,g,b]=s, t=Math.log2(b/r)/1.1, u=Math.log2(g/Math.sqrt(r*b))/.4;
  return {temp:Math.round(clamp(-40,40,t*65)),tint:Math.round(clamp(-30,30,u*55))};
};
// 색수차: 가장자리의 경계에서 빨강과 파랑이 녹색보다 얼마나 바깥이나 안쪽에 찍혔는지 잰다
self.PhotoFringe=(E,P0)=>{
  const P={...P0,...PhotoEngine.EXTRA,...TONE,temp:0,tint:0,ca:0,fp:0,fg:0,lens:0,dist:0,lvig:0,angle:0,pv:0,ph:0,rot:0,flip:0,erase:P0.erase,crop:{x:0,y:0,w:1,h:1}};
  const W=E.w, H=E.h, T=Math.round(Math.max(48,Math.min(80,Math.min(W,H)/12))), S=5, hd=Math.hypot(W,H)/2, spots=[]; if(Math.min(W,H)<T*4) return null;
  // 작은 그림에서 경계가 뚜렷한 자리를 고른다
  const {d,w,h}=small(E,P,480), g=(x,y)=>d[(y*w+x)*4+1], cell=Math.max(4,Math.round(T/W*w)), found=[];
  for(let y=cell;y<h-2*cell;y+=cell) for(let x=cell;x<w-2*cell;x+=cell){ const cx=(x+cell/2)/w-.5, cy=(y+cell/2)/h-.5, r=Math.hypot(cx*W,cy*H)/hd; if(r<.35) continue;
    const ux=cx*W/hd/r, uy=cy*H/hd/r; let e=0; for(let j=0;j<cell;j++) for(let i=0;i<cell;i++) e+=Math.abs((g(x+i+1,y+j)-g(x+i-1,y+j))*ux+(g(x+i,y+j+1)-g(x+i,y+j-1))*uy); found.push({x:cx,y:cy,r,ux,uy,e:e/cell/cell}); }
  for(const z of [[.35,.6],[.6,.8],[.8,1]]) spots.push(...found.filter(s=>s.r>=z[0]&&s.r<z[1]).sort((a,b)=>b.e-a.e).slice(0,20));
  const got=[[],[]];
  for(const s of spots){
    if(s.e<3) continue; const tx=Math.round((s.x+.5)*W-T/2), ty=Math.round((s.y+.5)*H-T/2); if(tx<0||ty<0||tx+T>W||ty+T>H) continue;
    const q=E.read(P,W,H,tx,ty,T,T,true), ch=[0,1,2].map(c=>{ const o=new Float32Array(T*T); for(let i=0;i<o.length;i++) o[i]=q[i*4+c]; return o; });
    const at=(a,x,y)=>{ const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j, k=j*T+i; return (a[k]*(1-u)+a[k+1]*u)*(1-v)+(a[k+T]*(1-u)+a[k+T+1]*u)*v; };
    // 지름 방향으로의 밝기 변화를 녹색과 맞대 본다
    const slope=(a,m)=>{ const o=[]; for(let y=S+3;y<T-S-3;y+=1) for(let x=S+3;x<T-S-3;x+=1) o.push(at(a,x+s.ux*(m+1),y+s.uy*(m+1))-at(a,x+s.ux*(m-1),y+s.uy*(m-1))); return o; };
    const G=slope(ch[1],0), gg=G.reduce((p,v)=>p+v*v,0); if(gg/G.length<30) continue;
    [ch[0],ch[2]].forEach((a,c)=>{ const cor=[]; for(let m=-S;m<=S;m++){ const R=slope(a,m); let p=0,rr=1; for(let i=0;i<R.length;i++){ p+=R[i]*G[i]; rr+=R[i]*R[i]; } cor.push(p/Math.sqrt(rr*gg)); }
      const i=cor.indexOf(Math.max(...cor)); if(i<1||i>2*S-1||cor[i]<.8) return; const [l,m,r]=[cor[i-1],cor[i],cor[i+1]]; got[c].push({r:s.r,ux:s.ux,uy:s.uy,v:i-S+(l-r)/(2*(l-2*m+r))}); });
  }
  // 어긋난 거리 = r(k0+k1 r²) + 한쪽으로 쏠린 만큼. 튀는 값을 버려 가며 맞추고, 근거가 모자라면 고치지 않는다
  const line=a=>{ let ok=a, x=[0,0,0,0], left=1;
    for(let t=0;t<4;t++){ if(ok.length<8) return [1,0,0,0]; const A=[0,1,2,3].map(()=>[0,0,0,0,0]);
      for(const s of ok){ const f=[s.r,s.r**3,s.ux,s.uy]; for(let i=0;i<4;i++){ for(let j=0;j<4;j++) A[i][j]+=f[i]*f[j]; A[i][4]+=f[i]*s.v; } } A[1][1]+=.02*ok.length; A[2][2]+=.05*ok.length; A[3][3]+=.05*ok.length;
      for(let i=0;i<4;i++) for(let k=0;k<4;k++) if(k!==i){ const m=A[k][i]/A[i][i]; for(let j=i;j<5;j++) A[k][j]-=m*A[i][j]; }
      x=A.map((r,i)=>r[4]/r[i]); const err=a.map(s=>Math.abs(s.r*x[0]+s.r**3*x[1]+s.ux*x[2]+s.uy*x[3]-s.v)), e=[...err].sort((p,q)=>p-q)[a.length>>1]; left=e; ok=a.filter((s,i)=>err[i]<=Math.max(e*2.5,.25)); }
    return left>.6?[1,0,0,0]:[1+x[0]/hd,x[1]/hd,0,0]; };
  return {r:line(got[0]),b:line(got[1]),n:got.map(a=>a.length)};
};
}

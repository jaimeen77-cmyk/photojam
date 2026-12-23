// 자동 수평 맞추기: 사진에서 곧은 선을 찾아, 세로선은 서고 가로선은 눕도록 기울기와 원근을 정한다
{
const RAD=Math.PI/180, plain=P=>({...P,angle:0,pv:0,ph:0,pf:0,crop:{x:0,y:0,w:1,h:1}});
// 곧은 선 찾기: 밝기가 바뀌는 방향이 같은 이웃 픽셀을 모아 가늘고 긴 것만 남긴다. 돌려주는 선은 픽셀 좌표와 뚜렷한 정도 [x1,y1,x2,y2,k]
function segments(L,w,h){
  const n=w*h, B=new Float32Array(n), mag=new Float32Array(n), dir=new Float32Array(n), used=new Uint8Array(n), out=[], K=[1,4,6,4,1];
  const t=new Float32Array(n); for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let s=0; for(let i=-2;i<=2;i++) s+=L[y*w+Math.max(0,Math.min(w-1,x+i))]*K[i+2]; t[y*w+x]=s/16; }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let s=0; for(let i=-2;i<=2;i++) s+=t[Math.max(0,Math.min(h-1,y+i))*w+x]*K[i+2]; B[y*w+x]=s/16; }
  const list=[]; for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const i=y*w+x, gx=(B[i+1]-B[i-1])/2, gy=(B[i+w]-B[i-w])/2, m=Math.hypot(gx,gy); mag[i]=m; dir[i]=Math.atan2(gy,gx); if(m>1.6) list.push(i); }
  list.sort((a,b)=>mag[b]-mag[a]); const tol=Math.cos(22*RAD), min=Math.max(w,h)*.035;
  for(const s of list){ if(used[s]) continue; used[s]=1; const q=[s]; let cx=Math.cos(dir[s]), cy=Math.sin(dir[s]);
    for(let k=0;k<q.length;k++) for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++){ const j=q[k]+a*w+b; if(used[j]||mag[j]<=1.6) continue; const ux=Math.cos(dir[j]), uy=Math.sin(dir[j]), l=Math.hypot(cx,cy); if((ux*cx+uy*cy)/l<tol) continue; used[j]=1; q.push(j); cx+=ux; cy+=uy; }
    if(q.length<min) continue;
    let W=0,mx=0,my=0; for(const i of q){ const m=mag[i]; W+=m; mx+=(i%w)*m; my+=Math.floor(i/w)*m; } mx/=W; my/=W;
    let xx=0,xy=0,yy=0; for(const i of q){ const m=mag[i], x=i%w-mx, y=Math.floor(i/w)-my; xx+=x*x*m; xy+=x*y*m; yy+=y*y*m; }
    const th=.5*Math.atan2(2*xy,xx-yy), ux=Math.cos(th), uy=Math.sin(th), thin=Math.sqrt(Math.max(0,(xx+yy-Math.hypot(xx-yy,2*xy))/2/W)); let lo=0,hi=0;
    for(const i of q){ const p=(i%w-mx)*ux+(Math.floor(i/w)-my)*uy; lo=Math.min(lo,p); hi=Math.max(hi,p); }
    if(hi-lo<min||thin>Math.max(1.3,(hi-lo)*.012)) continue; out.push([mx+ux*lo,my+uy*lo,mx+ux*hi,my+uy*hi,Math.min(1,W/q.length/9)]); }
  return out;
}
// 보정값 p={angle,pv,ph,pf}에서 선이 놓이는 방향
const aim=p=>{ const M=PhotoEngine.tilt(p), a=p.angle*RAD, c=Math.cos(a), s=Math.sin(a);
  return l=>{ const f=(x,y)=>{ const z=M[6]*x+M[7]*y+M[8], X=(M[0]*x+M[1]*y+M[2])/z, Y=(M[3]*x+M[4]*y+M[5])/z; return [c*X-s*Y,s*X+c*Y]; }, A=f(l.x1,l.y1), B=f(l.x2,l.y2); return [B[0]-A[0],B[1]-A[1]]; }; };
// 맞춘 정도: 선마다 세로나 가로에서 벗어난 각도(도)가 작을수록 크다
function score(ls,p,sig,free){ const f=aim(p); let s=0; for(const l of ls){ const [x,y]=f(l), d=Math.abs(l.v?Math.atan2(x,y||1e-9):Math.atan2(y,x||1e-9))/RAD, e=Math.min(d,180-d)/sig; s+=l.w*Math.exp(-e*e/2); }
  return s-ls.total*((p.pv/70)**2*.05+(p.ph/70)**2*.07+(p.angle/20)**2*.03+(p.pf||0)**2*.02)*free; }
function search(ls,keys,free=1){
  const top={angle:20,pv:100,ph:100,pf:1}, p={angle:0,pv:0,ph:0,pf:0}; let best=p, val=-1e9; const grid={angle:[-12,-8,-4,0,4,8,12],pv:[-75,-50,-25,0,25,50,75],ph:[-60,-40,-20,0,20,40,60]};
  const go=(q,i)=>{ if(i===keys.length||keys[i]==='pf'){ const s=score(ls,q,4,free); if(s>val){ val=s; best=q; } return; } for(const v of grid[keys[i]]) go({...q,[keys[i]]:v},i+1); }; go(p,0);
  for(const [sig,step] of [[4,1],[2,.5],[1,.25],[.5,.12]]){ val=score(ls,best,sig,free); const u={angle:2*step,pv:12*step,ph:10*step,pf:.3*step};
    for(let k=0;k<7;k++){ for(let again=true,n=0;again&&n<30;n++){ again=false; for(const key of keys) for(const d of [-1,1]){ const v=best[key]+d*u[key]; if(Math.abs(v)>top[key]) continue; const q={...best,[key]:v}, s=score(ls,q,sig,free); if(s>val+1e-9){ val=s; best=q; again=true; } } } for(const key in u) u[key]/=2; } }
  return best;
}
const pack=(E,P,list)=>{ const g=E.frame(plain(P)); return list.map(([x1,y1,x2,y2,k=1])=>{ const n=(x,y)=>[((x-.5)*g.w+g.cx)/g.hd,((y-.5)*g.h+g.cy)/g.hd], [a,b]=n(x1,y1), [c,d]=n(x2,y2); return {x1:a,y1:b,x2:c,y2:d,w:Math.hypot(c-a,d-b)**1.5*k,t:Math.atan2(d-b,c-a)/RAD}; }); };
const sorted=(ls,lim)=>{ const o=[]; for(const l of ls){ const a=Math.abs(l.t), h=Math.min(a,180-a), v=Math.abs(90-a); if(v<=lim) o.push({...l,v:1}); else if(h<=lim) o.push({...l,v:0}); } o.total=o.reduce((s,l)=>s+l.w,0)||1; return o; };
// 믿을 만한지: 맞춘 뒤 1도 안으로 들어온 선의 비율과 양. 풀숲처럼 선이 제멋대로인 사진은 비율이 낮다
const share=(ls,p)=>{ const f=aim(p); let s=0, top=null; for(const l of ls){ const [x,y]=f(l), d=Math.abs(l.v?Math.atan2(x,y||1e-9):Math.atan2(y,x||1e-9))/RAD, ok=Math.min(d,180-d)<1; if(ok) s+=l.w; if(!top||l.w>top.w) top={w:l.w,ok}; } return {r:s/ls.total,s,long:!!top?.ok&&top.w>.4}; };
const sure=(ls,p)=>{ const {r,s,long}=share(ls,p); return s>.1&&(r>LIKELY||long&&r>.2&&!p.pv&&!p.ph); };
const LIKELY=.33;
const some=(ls,v)=>ls.filter(l=>l.v===v).reduce((s,l)=>s+l.w,0);
const only=(ls,v)=>{ const o=ls.filter(l=>l.v===v); o.total=o.reduce((s,l)=>s+l.w,0)||1; return o; };
const tidy=p=>({angle:Math.round(p.angle*10)/10||0,pv:Math.round(p.pv*2)/2||0,ph:Math.round(p.ph*2)/2||0,pf:Math.round((p.pf||0)*100)/100||0});
self.PhotoUpright={
  // mode: level 수평, vertical 수직, auto 자동, full 전체. 기준으로 삼을 선이 없으면 null
  find(E,P,mode){
    const Q={...plain(P),...PhotoEngine.EXTRA,shp:0,nl:0,nc:0,vig:0,grain:0,glow:0,cla:0,con:0,masks:[]}, o=E.outSize(Q), f=Math.min(1,1000/Math.max(o.w,o.h)), w=Math.round(o.w*f), h=Math.round(o.h*f), d=E.read(Q,w,h), L=new Float32Array(w*h);
    for(let i=0;i<L.length;i++) L[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;
    const raw=segments(L,w,h).map(s=>[(s[0]+.5)/w,(s[1]+.5)/h,(s[2]+.5)/w,(s[3]+.5)/h,s[4]]), all=pack(E,P,raw).sort((a,b)=>b.w-a.w).slice(0,260);
    if(mode==='level'){ const ls=sorted(all,20); if(!ls.length) return null; const p=search(ls,['angle'],.5); if(sure(ls,p)) return tidy(p);
      const q=this.find(E,P,'full'); return q&&(q.pv||q.ph)?{...q,pv:0,ph:0,pf:0}:null; } // 비스듬히 찍은 건물은 원근까지 풀어야 기울기를 안다
    const ls=sorted(all,40), V=some(ls,1), H=some(ls,0), few=.1; if(!ls.length) return null;
    if(mode==='vertical'){ const o=only(ls,1); if(!o.length) return null; const p=search(o,['angle','pv']); return sure(o,p)?tidy(p):null; }
    const keys=V<few?['angle']:H<few?['angle','pv']:['angle','pv','ph'];
    // 원근을 넣어도 맞는 선이 별로 늘지 않으면 기울기만 맞춘다
    const flat=search(ls,['angle'],.5), base=share(ls,flat).r, worth=p=>share(ls,p).r>base*1.12+.04;
    if(mode==='full'){ let p=search(ls,keys); if(Math.min(Math.abs(p.pv),Math.abs(p.ph))>8) p=search(ls,[...keys,'pf']); // 두 방향이 다 기울어야 초점거리를 알 수 있다
      const q=worth(p)?p:flat; return sure(ls,q)?tidy(q):null; }
    // 자동: 기울기는 다 맞추고 원근은 덜 맞춰서 자연스럽게 남긴다. 원근을 믿을 수 없으면 수평만 맞춘다
    const p=search(ls,keys,3); if(!worth(p)||!sure(ls,p)) return sure(ls,flat)?tidy(flat):null;
    p.pv*=.8; p.ph*=.6; let best=p, val=-1e9; for(let a=p.angle-4;a<=p.angle+4;a+=.1){ const q={...p,angle:Math.max(-20,Math.min(20,a))}, s=score(ls,q,1,.5); if(s>val){ val=s; best=q; } } return tidy(best);
  },
  // 사용자가 그은 안내선 [u1,v1,u2,v2](원본 0~1)에 맞춘다. 하나면 기울기만, 둘부터 원근까지
  guided(E,P,lines){
    const Q=plain(P), ls=sorted(pack(E,P,lines.map(([a,b,c,d])=>[...E.fromSrc(Q,a,b),...E.fromSrc(Q,c,d)])),45.01).map(l=>({...l,w:1})); ls.total=ls.length; if(!ls.length) return null;
    const v=ls.filter(l=>l.v).length, h=ls.length-v, keys=['angle']; if(v>1) keys.push('pv'); if(h>1) keys.push('ph'); if(v&&h&&v+h===3) keys.push(v>1?'ph':'pv'); if(v>1&&h>1) keys.push('pf');
    return tidy(search(ls,keys,.02));
  }
};
}

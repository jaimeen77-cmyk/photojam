// 추억 영상의 장면. 사진마다 카메라가 어떻게 움직이고 다음 사진으로 어떻게 넘어가는지 정하고(planner), 어느 순간의 그림을 그린다(draw).
// 미리보기(make-movie.js)와 압축하는 작업자(video-worker.js)가 같은 것을 써서 본 대로 만들어진다
//   const plan=PhotoScenes.planner({W,H,style,sec,fit,seed}); const {clip,used}=plan(a,b)  // a, b: 이번 사진과 다음 사진의 {a:가로/세로, f:눈길이 가는 곳, faces:[{x,y,s}]}. used: 이 장면에 쓴 사진 수(1이나 2)
//   PhotoScenes.draw(x,W,H,t, 장면,사진들, 앞 장면,앞 사진들)  // t: 장면이 시작한 뒤의 초. 사진: {src,w,h}
//   자리와 크기는 모두 사진의 가로세로를 1로 본 값이다(s는 가로가 1)
(()=>{ // 작업자의 이름들과 겹치지 않게 감싼다
const TAIL=.7; // 다음 사진과 겹치는 동안에도 계속 움직이도록 더 잡아 두는 시간
const clamp=(a,v,b)=>Math.max(a,Math.min(b,v)), ease=q=>q*q*(3-2*q), out=q=>1-(1-q)**3, mix=(a,b,q)=>a+(b-a)*q;
// 씨앗이 같으면 늘 같은 순서로 나오는 0~1
const dice=s=>()=>{ s=s+0x6d2b79f5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };

function planner({W,H,style,sec,fit,seed=1}){
  const b=W/H, r=dice(seed*7919), T=Math.min(.6,sec*.3); let n=0, lastMove='', lastCut='', lastTwo=-9;
  const pick=(l,not)=>{ const o=l.filter(v=>v!==not); return (o.length?o:l)[Math.floor(r()*Math.max(1,o.length||l.length))]; };
  // 칸(비율 c) 하나에서 카메라가 지나갈 자리들. z: 처음 크기의 몇 배인지
  function camera(p,c,two){
    const far=Math.max(p.a/c,c/p.a), full=fit==='fill'||two||far<1.4, base=full?1:0, big=full?1:far; // big: 화면을 꽉 채우는 배수
    const faces=[...p.faces].sort((u,v)=>v.s-u.s), top=faces[0], pair=faces[1]&&faces[1].s>top.s*.55&&Math.hypot(faces[1].x-top.x,(faces[1].y-top.y)/p.a)>top.s*1.1?faces[1]:null, mid=top||{x:mix(.5,p.f.x,.5),y:mix(.5,p.f.y,.5)}; // 얼굴이 없으면 짐작이 틀릴 수 있어 가운데 쪽으로 당기고 덜 다가간다
    const wide={x:pair?(top.x+pair.x)/2:mid.x,y:pair?(top.y+pair.y)/2:mid.y,z:1};
    // 얼굴이 화면 짧은 쪽의 절반쯤 되는 크기
    const unit=full?Math.max(c/p.a,1):Math.min(c/p.a,1), near=f=>({x:f.x,y:f.y+f.s*p.a*.12,z:clamp(big*1.35,.5*Math.min(c,1)/(f.s*p.a*unit),Math.max(2.4,big*1.5))});
    const close=top?near(top):{x:mid.x,y:mid.y,z:big*1.35}, soft={...close,z:Math.min(close.z,big*1.5)}, k=(q,v,e)=>({q,...v,e});
    if(two) return {base,keys:r()<.5?[k(0,{...wide,z:1.02}),k(1,{...wide,z:1.16})]:[k(0,{...wide,z:1.16}),k(1,{...wide,z:1.02})],move:'two'};
    if(style==='calm'){ const into=n%2===0, a={...wide,z:1}, z={...wide,z:1.14}; return {base,keys:into?[k(0,a),k(1,z)]:[k(0,z),k(1,a)],move:into?'in':'out'}; }
    const moves=['in','out','punch','punch']; if(pair) moves.push('across','across'); if(far>=1.4) moves.push('pan','pan'); else if(!top) moves.push('drift'); const move=pick(moves,lastMove);
    if(move==='out') return {move,base,keys:[k(0,close),k(1,{...wide,z:1.02})]};
    if(move==='punch') return {move,base,keys:[k(0,wide),k(.36,{...wide,z:1.05}),k(.52,{...close,z:close.z*.95},1),k(1,{...close,z:close.z*1.04})]}; // 넓게 보여 주다가 다가간다
    if(move==='across'){ const z=Math.min(near(top).z,near(pair).z), [u,v]=top.x<pair.x?[top,pair]:[pair,top], l=[{...near(u),z},{...near(v),z}]; if(r()<.5) l.reverse(); return {move,base,keys:[k(0,l[0]),k(.3,{...l[0],z:z*1.02}),k(.68,{...l[1],z:z*1.02},1),k(1,{...l[1],z:z*1.05})]}; }
    if(move==='pan'){ const z=big*1.04, side=p.a>c, away=side?{x:mid.x>.5?.12:.88,y:mid.y}:{x:mid.x,y:mid.y>.5?.12:.88}; return {move,base,keys:[k(0,{...away,z}),k(1,{x:mid.x,y:mid.y,z},1)]}; } // 긴 사진은 끝에서 볼 곳까지 훑는다
    if(move==='drift'){ const z=1.22, d=r()<.5?.18:.82; return {move,base,keys:[k(0,{x:d,y:mid.y,z}),k(1,{x:1-d,y:mid.y,z:1.28})]}; }
    return {move:'in',base,keys:[k(0,{...wide,z:1}),k(1,soft)]}; }
  return (p,q)=>{ const odd=v=>b>=1&&v.a<Math.min(1.05,b/1.5)?1:b<=1&&v.a>Math.max(.95,b*1.5)?2:0, o=odd(p), two=style==='memory'&&q&&o&&odd(q)===o&&n-lastTwo>1&&r()<.75, clip={dur:Math.round((two?sec*1.5:sec)*30)/30,T:n?T:0,cells:[]};
    if(two){ lastTwo=n; const g=.004, side=o===1, cell=side?b/2:b*2; [p,q].forEach((v,i)=>{ const c=camera(v,cell,true); clip.cells.push({i,at:side?[i?.5+g:0,0,.5-g,1]:[0,i?.5+g:0,1,.5-g],...c}); }); lastMove='two'; }
    else { const c=camera(p,b); lastMove=c.move; clip.cells.push({i:0,at:[0,0,1,1],...c}); }
    if(n){ clip.cut=style==='calm'?'fade':pick(['fade','fade','push','cover','zoom','flash'],lastCut); lastCut=clip.cut; clip.dir=Math.floor(r()*(b>1.2?2:4)); } n++; return {clip,used:two?2:1}; };
}

/* 그리기 */
const sheet=(w,h)=>self.OffscreenCanvas?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});
// 뒤에 깔 흐린 그림. 아주 작게 줄였다가 두 번에 나눠 키운다
function haze(p){ if(p.bg) return p.bg; const k=24/Math.max(p.w,p.h), s=sheet(Math.max(1,Math.round(p.w*k)),Math.max(1,Math.round(p.h*k))), m=sheet(s.width*8,s.height*8), y=s.getContext('2d'), z=m.getContext('2d'); y.imageSmoothingQuality=z.imageSmoothingQuality='high'; y.drawImage(p.src,0,0,s.width,s.height); z.drawImage(s,0,0,m.width,m.height); z.fillStyle='#0006'; z.fillRect(0,0,m.width,m.height); return p.bg=m; }
function at(keys,q){ let i=1; while(i<keys.length-1&&q>keys[i].q) i++; const a=keys[i-1], b=keys[i], u=clamp(0,(q-a.q)/(b.q-a.q),1), v=b.e?ease(u):u; return {x:mix(a.x,b.x,v),y:mix(a.y,b.y,v),z:a.z*(b.z/a.z)**v}; }
function scene(x,W,H,clip,ph,t,blur){ x.fillStyle='#000'; x.fillRect(0,0,W,H);
  for(const c of clip.cells){ const p=ph[c.i], [X,Y,CW,CH]=[c.at[0]*W,c.at[1]*H,c.at[2]*W,c.at[3]*H], v=at(c.keys,t/(clip.dur+TAIL)), k=(c.base?Math.max:Math.min)(CW/p.w,CH/p.h)*v.z, w=p.w*k, h=p.h*k;
    const left=w>=CW-.5?clamp(CW-w,CW/2-v.x*w,0):(CW-w)/2, top=h>=CH-.5?clamp(CH-h,CH/2-v.y*h,0):(CH-h)/2; x.save(); x.beginPath(); x.rect(X,Y,CW,CH); x.clip();
    if(blur&&(w<CW-.5||h<CH-.5)){ const m=Math.max(CW/p.w,CH/p.h)*1.02; x.drawImage(haze(p),X+(CW-p.w*m)/2,Y+(CH-p.h*m)/2,p.w*m,p.h*m); }
    x.imageSmoothingQuality=k<.5?'medium':'low'; x.drawImage(p.src,X+left,Y+top,w,h); x.restore(); } }
function draw(x,W,H,t,clip,ph,was,old,blur=true){
  const now=()=>scene(x,W,H,clip,ph,t,blur), before=()=>scene(x,W,H,was,old,was.dur+t,blur), T=clip.T;
  const big=(z,a,f)=>{ x.save(); x.globalAlpha=a; x.translate(W/2,H/2); x.scale(z,z); x.translate(-W/2,-H/2); f(); x.restore(); };
  if(!was||t>=T) now();
  else { const q=t/T, e=ease(q), [dx,dy]=[[1,0],[-1,0],[0,1],[0,-1]][clip.dir||0], slide=(a,f)=>{ x.save(); x.translate(Math.round(dx*W*a),Math.round(dy*H*a)); f(); x.restore(); };
    if(clip.cut==='push'){ slide(-e,before); slide(1-e,now); }
    else if(clip.cut==='cover'){ slide(-e*.25,before); x.fillStyle=`rgba(0,0,0,${.45*e})`; x.fillRect(0,0,W,H); slide(1-out(q),now); }
    else if(clip.cut==='zoom'){ big(1+.5*e,1,before); big(1.3-.3*out(q),ease(clamp(0,(q-.25)/.6,1)),now); }
    else if(clip.cut==='flash'){ (q<.45?before:now)(); x.fillStyle=`rgba(255,255,255,${.85*(q<.45?ease(q/.45):1-ease((q-.45)/.55))})`; x.fillRect(0,0,W,H); }
    else { before(); big(1,e,now); } }
  if(clip.last&&t>clip.dur-.5){ x.fillStyle=`rgba(0,0,0,${clamp(0,(t-clip.dur+.5)/.45,1)})`; x.fillRect(0,0,W,H); } }

/* 사진에서 눈길이 가는 곳: 얼굴이 없을 때 다가갈 자리. 둘레와 많이 다르고 색이 짙은 곳을 가운데에 조금 더 무게를 두고 찾는다 */
function focus(d,w,h){ const n=24, g=new Float32Array(n*n), l=(x,y)=>{ const i=(y*w+x)*4; return d[i]*.3+d[i+1]*.6+d[i+2]*.1; };
  for(let y=1;y<h-1;y+=2) for(let x=1;x<w-1;x+=2){ const i=(y*w+x)*4, s=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]); g[Math.floor(y/h*n)*n+Math.floor(x/w*n)]+=(Math.abs(l(x+1,y)-l(x-1,y))+Math.abs(l(x,y+1)-l(x,y-1)))*(1+s/128); }
  let best=0, at={x:.5,y:.5}; const R=4; for(let y=R;y<n-R;y++) for(let x=R;x<n-R;x++){ let s=0; for(let j=-R;j<=R;j++) for(let i=-R;i<=R;i++) s+=g[(y+j)*n+x+i]*(1-Math.hypot(i,j)/8); const u=(x+.5)/n, v=(y+.5)/n; s*=1.25-Math.hypot(u-.5,v-.5); if(s>best){ best=s; at={x:u,y:v}; } } return at; }
self.PhotoScenes={planner,draw,focus};
})();

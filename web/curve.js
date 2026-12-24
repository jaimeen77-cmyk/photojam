// 톤 커브 화면. 선을 누르면 지점이 생기고, 끌어서 옮긴다. 두 번 누르면 그 지점만 원래대로 돌아간다
// (더한 지점은 지워지고, 양 끝은 처음 자리로 간다). 더한 지점은 밖으로 끌어도 지워진다.
// 지점은 P.curve = {m: 전체, r, g, b}에 [[x,y],…](0~255)로 두고, 곧은 선이면 아예 두지 않는다
self.PhotoCurve=({get,paint,commit})=>{
  const svg=document.getElementById('curve'), REG=[['cvs','어두운 영역'],['cvd','어두움'],['cvl','밝음'],['cvh','밝은 영역']], INK={m:'#f0f0f0',p:'#f0f0f0',r:'#ef6a65',g:'#66c574',b:'#6b9cf2'}, SPAN=255; let ch='m', drag=null, last=null, bars=null, mv=null;
  const points=()=>ch==='p'?[]:get().curve?.[ch]||[[0,0],[SPAN,SPAN]], size=()=>[svg.clientWidth||300,svg.clientHeight||200], PAD=10;
  const px=([x,y])=>{ const [w,h]=size(); return [PAD+x/SPAN*(w-2*PAD),h-PAD-y/SPAN*(h-2*PAD)]; }, val=e=>{ const b=svg.getBoundingClientRect(), [w,h]=size(); return [(e.clientX-b.left-PAD)/(w-2*PAD)*SPAN,(h-PAD-(e.clientY-b.top))/(h-2*PAD)*SPAN]; };
  function put(p){ const P=get(), c={...P.curve}; if(p.length===2&&!p[0][0]&&!p[0][1]&&p[1][0]===SPAN&&p[1][1]===SPAN) delete c[ch]; else c[ch]=p; P.curve=Object.keys(c).length?c:null; }
  function draw(){
    const P=get(), f=ch==='m'||ch==='p'?PhotoEngine.master(P):PhotoEngine.spline(P.curve?.[ch]), line=g=>'M'+Array.from({length:86},(_,i)=>px([i*3,g(i/85)*SPAN]).map(v=>v.toFixed(1)).join()).join('L'), at=v=>px([v*SPAN,v*SPAN]);
    svg.innerHTML=(bars?`<path class="h" d="M${px([0,0])}${bars.map((v,i)=>'L'+px([i/(bars.length-1)*SPAN,v*SPAN]).map(q=>q.toFixed(1))).join('')}L${px([SPAN,0])}Z"/>`:'')+[.25,.5,.75].map(v=>`<path class="g" d="M${at(v)[0]} ${at(1)[1]}V${at(0)[1]}M${at(0)[0]} ${at(v)[1]}H${at(1)[0]}"/>`).join('')+`<path class="g" d="${line(x=>x)}"/><path d="${line(f)}" stroke="${INK[ch]}"/>`+points().map((p,i)=>{ const [x,y]=px(p); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${drag?.i===i?7:5}" fill="${INK[ch]}"/>`; }).join('');
    for(const b of document.querySelectorAll('#curveCh button')){ const k=b.dataset.c; b.classList.toggle('on',k===ch); b.setAttribute('aria-pressed',k===ch); b.classList.toggle('dot',k==='p'?REG.some(([r])=>P[r]):!!P.curve?.[k]); }
    svg.parentElement.classList.toggle('region',ch==='p'); document.getElementById('curveHint').textContent=ch==='p'?'영역을 누른 채 위아래로 끌거나 아래 막대로 조절해요.':'선을 눌러 지점을 만들고, 지점을 두 번 누르면 원래대로 돌아가요.';
  }
  // 밝기 x(0~1)에 해당하는 영역이나 지점을 잡는다. 돌려주는 함수에 위로 옮길 양(0~1)을 준다
  function grab(at){ const x=at[ch], P=get(); if(ch==='p'){ const v=x*100, k=REG[v<P.cv1?0:v<P.cv2?1:v<P.cv3?2:3][0], was=P[k]; return d=>{ P[k]=Math.round(Math.max(-100,Math.min(100,was+d*200))); draw(); }; }
    const p=points().map(a=>[...a]), X=Math.round(x*SPAN); let i=p.findIndex(a=>Math.abs(a[0]-X)<12); if(i<0){ if(p.length>15) return ()=>{}; const y=Math.round((ch==='m'?PhotoEngine.spline(P.curve?.m):PhotoEngine.spline(P.curve?.[ch]))(x)*SPAN); i=p.findIndex(a=>a[0]>X); if(i<0) i=p.length; p.splice(i,0,[X,y]); } const y0=p[i][1];
    return d=>{ if(Math.abs(d)<.005) return; p[i]=[p[i][0],Math.round(Math.max(0,Math.min(SPAN,y0+d*SPAN)))]; put(p.map(a=>[...a])); draw(); }; }
  svg.onpointerdown=e=>{ if(e.button>0||drag||!e.isPrimary) return; e.preventDefault(); if(ch==='p'){ mv={go:grab({p:Math.max(0,Math.min(1,val(e)[0]/SPAN))}),y:e.clientY,id:e.pointerId}; svg.setPointerCapture(e.pointerId); return; } const b=svg.getBoundingClientRect(), m=[e.clientX-b.left,e.clientY-b.top], reach=e.pointerType==='mouse'?12:24, was=points(); let p=was.map(a=>[...a]), i=-1, near=reach;
    p.forEach((a,j)=>{ const q=px(a), d=Math.hypot(q[0]-m[0],q[1]-m[1]); if(d<near){ near=d; i=j; } });
    if(i>=0&&last&&last.i===i&&e.timeStamp-last.t<500){ last=null; if(i&&i<p.length-1) p.splice(i,1); else p[i]=i?[SPAN,SPAN]:[0,0]; put(p); commit(); return; }
    if(i<0){ if(p.length>15) return; const [x,y]=val(e).map(v=>Math.round(Math.max(0,Math.min(SPAN,v)))); i=p.findIndex(a=>a[0]>x); if(i<0) i=p.length; if(p.some(a=>Math.abs(a[0]-x)<4)) return; p.splice(i,0,[x,y]); last=null; } else last={i,t:e.timeStamp};
    drag={i,p,m,slop:e.pointerType==='mouse'?3:8,id:e.pointerId,was,moved:p.length!==was.length}; svg.setPointerCapture(e.pointerId); put(p); draw(); paint(); };
  svg.onpointermove=e=>{ if(mv?.id===e.pointerId){ mv.go((mv.y-e.clientY)/200); paint(); return; } if(drag?.id!==e.pointerId) return; const {i,p,m}=drag, b=svg.getBoundingClientRect(), [x,y]=val(e), end=i===0||i===p.length-1, lo=i?p[i-1][0]+4:0, hi=i<p.length-1?p[i+1][0]-4:SPAN, a=[Math.round(Math.max(lo,Math.min(hi,x))),Math.round(Math.max(0,Math.min(SPAN,y)))];
    if(!drag.moved&&Math.hypot(e.clientX-b.left-m[0],e.clientY-b.top-m[1])<drag.slop) return; // 두 번 누를 때 손이 조금 흔들려도 끌기로 치지 않는다
    drag.moved=true; last=null; drag.off=!end&&(y<-35||y>SPAN+35); p[i]=a; put(drag.off?p.filter((_,j)=>j!==i):p.map(q=>[...q])); draw(); paint(); };
  svg.onpointerup=svg.onpointercancel=e=>{ if(mv?.id===e.pointerId){ mv=null; commit(); return; } if(drag?.id!==e.pointerId) return; const d=drag; drag=null; if(e.type==='pointercancel'||!d.moved){ put(d.was); draw(); paint(); } else commit(); };
  for(const b of document.querySelectorAll('#curveCh button')) b.onclick=()=>{ ch=b.dataset.c; last=null; draw(); };
  new ResizeObserver(draw).observe(svg); return Object.assign(draw,{grab,hist(b){ bars=b; draw(); }});
};

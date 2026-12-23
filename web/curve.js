// 톤 커브 화면. 선을 누르면 지점이 생기고, 끌어서 옮기고, 두 번 누르거나 밖으로 끌면 지워진다.
// 지점은 P.curve = {m: 전체, r, g, b}에 [[x,y],…](0~255)로 두고, 곧은 선이면 아예 두지 않는다
self.PhotoCurve=({get,paint,commit})=>{
  const svg=document.getElementById('curve'), INK={m:'#f0f0f0',r:'#ef6a65',g:'#66c574',b:'#6b9cf2'}, SPAN=255; let ch='m', drag=null, last=null;
  const points=()=>get().curve?.[ch]||[[0,0],[SPAN,SPAN]], size=()=>[svg.clientWidth||300,svg.clientHeight||200], PAD=10;
  const px=([x,y])=>{ const [w,h]=size(); return [PAD+x/SPAN*(w-2*PAD),h-PAD-y/SPAN*(h-2*PAD)]; }, val=e=>{ const b=svg.getBoundingClientRect(), [w,h]=size(); return [(e.clientX-b.left-PAD)/(w-2*PAD)*SPAN,(h-PAD-(e.clientY-b.top))/(h-2*PAD)*SPAN]; };
  function put(p){ const P=get(), c={...P.curve}; if(p.length===2&&!p[0][0]&&!p[0][1]&&p[1][0]===SPAN&&p[1][1]===SPAN) delete c[ch]; else c[ch]=p; P.curve=Object.keys(c).length?c:null; }
  function draw(){
    const P=get(), f=ch==='m'?PhotoEngine.master(P):PhotoEngine.spline(P.curve?.[ch]), line=g=>'M'+Array.from({length:86},(_,i)=>px([i*3,g(i/85)*SPAN]).map(v=>v.toFixed(1)).join()).join('L'), at=v=>px([v*SPAN,v*SPAN]);
    svg.innerHTML=[.25,.5,.75].map(v=>`<path class="g" d="M${at(v)[0]} ${at(1)[1]}V${at(0)[1]}M${at(0)[0]} ${at(v)[1]}H${at(1)[0]}"/>`).join('')+`<path class="g" d="${line(x=>x)}"/><path d="${line(f)}" stroke="${INK[ch]}"/>`+points().map((p,i)=>{ const [x,y]=px(p); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${drag?.i===i?7:5}" fill="${INK[ch]}"/>`; }).join('');
    for(const b of document.querySelectorAll('#curveCh button')){ const k=b.dataset.c; b.classList.toggle('on',k===ch); b.setAttribute('aria-pressed',k===ch); b.classList.toggle('dot',!!P.curve?.[k]); }
  }
  svg.onpointerdown=e=>{ if(e.button>0||drag||!e.isPrimary) return; e.preventDefault(); const b=svg.getBoundingClientRect(), m=[e.clientX-b.left,e.clientY-b.top], reach=e.pointerType==='mouse'?12:24, was=points(); let p=was.map(a=>[...a]), i=-1, near=reach;
    p.forEach((a,j)=>{ const q=px(a), d=Math.hypot(q[0]-m[0],q[1]-m[1]); if(d<near){ near=d; i=j; } });
    if(i>=0&&last&&last.i===i&&e.timeStamp-last.t<350){ last=null; if(i&&i<p.length-1){ p.splice(i,1); put(p); commit(); } return; }
    if(i<0){ if(p.length>15) return; const [x,y]=val(e).map(v=>Math.round(Math.max(0,Math.min(SPAN,v)))); i=p.findIndex(a=>a[0]>x); if(i<0) i=p.length; if(p.some(a=>Math.abs(a[0]-x)<4)) return; p.splice(i,0,[x,y]); last=null; } else last={i,t:e.timeStamp};
    drag={i,p,id:e.pointerId,was,moved:p.length!==was.length}; svg.setPointerCapture(e.pointerId); put(p); draw(); paint(); };
  svg.onpointermove=e=>{ if(drag?.id!==e.pointerId) return; const {i,p}=drag, [x,y]=val(e), end=i===0||i===p.length-1, lo=i?p[i-1][0]+4:0, hi=i<p.length-1?p[i+1][0]-4:SPAN, a=[Math.round(Math.max(lo,Math.min(hi,x))),Math.round(Math.max(0,Math.min(SPAN,y)))];
    if(!drag.moved&&Math.hypot(...[0,1].map(k=>a[k]-p[i][k]))<3) return; drag.moved=true; last=null; drag.off=!end&&(y<-35||y>SPAN+35); p[i]=a; put(drag.off?p.filter((_,j)=>j!==i):p.map(q=>[...q])); draw(); paint(); };
  svg.onpointerup=svg.onpointercancel=e=>{ if(drag?.id!==e.pointerId) return; const d=drag; drag=null; if(e.type==='pointercancel'||!d.moved){ put(d.was); draw(); paint(); } else commit(); };
  for(const b of document.querySelectorAll('#curveCh button')) b.onclick=()=>{ ch=b.dataset.c; draw(); };
  new ResizeObserver(draw).observe(svg); return draw;
};

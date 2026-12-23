// 조절 막대의 손가락 조작과 두 번 눌러 초기화, 패널을 위아래로 넘기는 단추.
// 손가락으로 쓰는 화면에서는 style.css가 막대(range)의 누르기를 막고, 막대를 담은 줄(.s)이 대신 받는다.
// 동그란 손잡이를 옆으로 끌 때만 값이 바뀌고, 선을 누르거나 위아래로 넘길 때는 바뀌지 않는다.
self.PhotoSlider = (d, r, reset) => {
  const SLOP=8, REACH=26, THUMB=20; let g=null, tap=null; // g: 지금 닿은 손가락, tap: 바로 앞의 짧은 누름
  const label=d.querySelector('label'), tell=t=>r.dispatchEvent(new Event(t,{bubbles:true}));
  const put=v=>{ if(+r.value===v) return; const old=r.value; r.value=v; if(r.value!==old) tell('input'); };
  const onThumb=e=>{ const b=r.getBoundingClientRect(), min=+r.min, x=b.left+THUMB/2+(b.width-THUMB)*(r.value-min)/(r.max-min); return e.clientY>=b.top-4&&Math.abs(e.clientX-x)<=REACH; };
  label.title=r.title='두 번 누르면 이 항목만 초기화'; label.ondblclick=r.ondblclick=reset;
  d.addEventListener('pointerdown',e=>{
    if(g){ if(!g.drag) g=null; return; } // 두 손가락은 누름으로 치지 않는다
    if(!e.isPrimary||e.button>0||r.disabled) return;
    const thumb=e.target===d&&onThumb(e); if(!thumb&&(e.target!==label||e.pointerType==='mouse')){ tap=null; return; }
    g={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,v:+r.value,thumb,drag:false}; if(thumb) d.setPointerCapture(e.pointerId);
  });
  d.addEventListener('pointermove',e=>{ if(g?.id!==e.pointerId) return; const dx=e.clientX-g.x, dy=e.clientY-g.y;
    if(!g.drag){ if(Math.hypot(dx,dy)<SLOP) return; tap=null; if(!g.thumb||Math.abs(dx)<=Math.abs(dy)){ g=null; return; } g.drag=true; g.x=e.clientX; d.classList.add('drag'); return; }
    put(g.v+dx/(r.clientWidth-THUMB)*(r.max-r.min)); });
  const end=e=>{ if(g?.id!==e.pointerId) return; const q=g; g=null; d.classList.remove('drag');
    if(e.type==='pointercancel'){ tap=null; if(q.drag){ put(q.v); tell('change'); } return; }
    if(q.drag) return tell('change');
    if(e.timeStamp-q.t>350){ tap=null; return; }
    if(tap&&q.t-tap.t<350&&Math.hypot(q.x-tap.x,q.y-tap.y)<REACH){ tap=null; reset(); } else tap={t:e.timeStamp,x:q.x,y:q.y}; };
  d.addEventListener('pointerup',end); d.addEventListener('pointercancel',end);
};
// 넘칠 때만 보이는 위로, 아래로 단추 (손가락으로 쓰는 화면에서만, style.css)
self.PhotoPager = (panel, box) => {
  const [up,down]=box.children, calm=matchMedia('(prefers-reduced-motion:reduce)'); let to=0, t=-1e9;
  const show=()=>{ const max=panel.scrollHeight-panel.clientHeight; box.hidden=max<2; up.disabled=panel.scrollTop<6; down.disabled=panel.scrollTop>max-2; };
  const go=k=>{ const now=performance.now(), max=panel.scrollHeight-panel.clientHeight; to=Math.max(0,Math.min(max,(now-t<400?to:panel.scrollTop)+k*Math.max(80,panel.clientHeight-70))); t=now; panel.scrollTo({top:to,behavior:calm.matches?'auto':'smooth'}); };
  up.onclick=()=>go(-1); down.onclick=()=>go(1); panel.addEventListener('scroll',show,{passive:true});
  const o=new ResizeObserver(show); for(const e of [panel,...panel.children]) o.observe(e); show();
};

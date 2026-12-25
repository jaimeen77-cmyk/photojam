// 우클릭 메뉴. const menu=PhotojamMenu(); menu.open(우클릭 이벤트, 위에 적을 글, [[이름, 할 일, 못 누르게 할지, 모양 이름],...])
self.PhotojamMenu=()=>{
  const box=document.getElementById('ctx'); let from=null;
  const close=()=>{ if(box.hidden) return; box.hidden=true; if(from?.isConnected) from.focus?.({preventScroll:true}); from=null; };
  addEventListener('pointerdown',e=>{ if(!box.contains(e.target)) close(); },true); for(const n of ['blur','resize']) addEventListener(n,close); addEventListener('wheel',close,{capture:true,passive:true});
  box.addEventListener('contextmenu',e=>e.preventDefault());
  addEventListener('keydown',e=>{ if(box.hidden) return; const l=[...box.querySelectorAll('button:not(:disabled)')], i=l.indexOf(document.activeElement), d={ArrowDown:1,ArrowUp:-1}[e.key];
    e.stopPropagation(); if(e.key==='Escape'||e.key==='Tab'){ e.preventDefault(); close(); } else if(d){ e.preventDefault(); l[(i<0?d>0?0:l.length-1:i+d+l.length)%l.length]?.focus(); } },true); // 메뉴가 열려 있는 동안에는 사진 목록의 글쇠가 듣지 않는다
  return { close, back(){ if(box.hidden) return false; close(); return true; }, open(e,title,items){ close(); from=document.activeElement; const p=document.createElement('p'); p.textContent=title;
      box.replaceChildren(p,...items.map(([t,go,off,cls=''])=>{ const b=document.createElement('button'); b.type='button'; b.className=cls; b.role='menuitem'; b.textContent=t; b.disabled=!!off; b.onclick=()=>{ close(); go(); }; return b; })); box.hidden=false;
      const r=box.getBoundingClientRect(), at=e.clientX||e.clientY?[e.clientX,e.clientY]:(q=>[q.left+q.width/2,q.top+q.height/2])(e.target.getBoundingClientRect()); box.style.left=Math.max(6,Math.min(innerWidth-r.width-6,at[0]))+'px'; box.style.top=Math.max(6,Math.min(innerHeight-r.height-6,at[1]))+'px';
      box.querySelector('button:not(:disabled)')?.focus({preventScroll:true}); } };
};

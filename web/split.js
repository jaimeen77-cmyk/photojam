// 휴대폰처럼 좁은 화면에서 사진과 아래 칸(보정, 상세 정보) 사이의 경계. 끌면 크기가 바뀌고, 누르면 아래 칸을 접었다 편다.
// 보정 화면(edit)과 사진 목록(info)의 크기를 따로 기억한다. at: main의 높이에 대한 아래 칸의 비율(없으면 style.css의 기본 크기), shut: 접었는지
{
const $=id=>document.getElementById(id), body=document.body, main=document.querySelector('main'), bar=$('split'), KEY='photojam-split', SLOP=6, STEP=.05;
const narrow=matchMedia('(max-width:699px)'), set={edit:{},info:{}}; try{ const o=JSON.parse(localStorage.getItem(KEY)); for(const k in set){ const {at,shut}=o[k]; set[k]={...(at>0&&at<1&&{at}),shut:shut===true}; } }catch{}
const kind=()=>body.classList.contains('gridOn')?'info':'edit', box=k=>k==='info'?$('info'):document.querySelector('aside');
const keep=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(set)); }catch{} };
// 아래 칸의 가장 작은 높이(이보다 훨씬 작게 끌면 접는다)와 가장 큰 높이. 사진 칸은 늘 조금 남긴다
const least=k=>k==='info'?96:$('tabs').offsetHeight+80;
const most=k=>{ const up=k==='info'?$('gridView'):$('stage'), left=k==='info'?up.offsetHeight-$('grid').offsetHeight+90:140; return Math.max(least(k),up.offsetHeight+box(k).offsetHeight-left); };
let q=false;
function draw(){ q=false; if(!narrow.matches||!bar.offsetHeight) return; const k=kind(), s=set[k];
  body.classList.toggle(k+'Shut',!!s.shut); if(s.at) body.style.setProperty(`--${k}H`,Math.round(Math.min(most(k),Math.max(least(k),s.at*main.clientHeight)))+'px'); else body.style.removeProperty(`--${k}H`);
  const h=box(k).offsetHeight, name=k==='info'?'상세 정보':'보정 칸'; bar.setAttribute('aria-valuenow',Math.round(h/main.clientHeight*100)); bar.setAttribute('aria-valuetext',s.shut?name+' 접힘':name+' '+Math.round(h/main.clientHeight*100)+'%'); }
const soon=()=>{ if(!q){ q=true; requestAnimationFrame(draw); } };
// 아래 칸의 높이를 h로. 아주 작으면 접고, 접기 전의 크기는 다시 펼 때 쓰게 남긴다
function size(k,h,was=set[k].at){ const s=set[k], min=least(k); s.shut=h<min-30; if(s.shut) s.at=was; else s.at=Math.min(most(k),Math.max(min,h))/main.clientHeight; soon(); }
function flip(k){ set[k].shut=!set[k].shut; soon(); keep(); }

let g=null; // g: 끌고 있는 손가락
bar.addEventListener('pointerdown',e=>{ if(g||!e.isPrimary||e.button>0) return; e.preventDefault(); const k=kind(); g={id:e.pointerId,y:e.clientY,k,h:box(k).offsetHeight,old:{...set[k]},drag:false}; bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); });
bar.addEventListener('pointermove',e=>{ if(g?.id!==e.pointerId) return; const d=e.clientY-g.y; if(!g.drag){ if(Math.abs(d)<SLOP) return; g.drag=true; } size(g.k,g.h-d,g.old.at); });
for(const t of ['pointerup','pointercancel','lostpointercapture']) bar.addEventListener(t,e=>{ if(g?.id!==e.pointerId) return; const {k,drag,old}=g; g=null; bar.classList.remove('drag');
  if(t==='pointerup'){ if(drag) keep(); else flip(k); } else if(drag){ set[k]=old; soon(); } });
bar.addEventListener('keydown',e=>{ if(e.ctrlKey||e.metaKey||e.altKey) return; const k=kind(), up=e.key==='ArrowUp';
  if(e.key==='Enter'||e.key===' '){ if(!e.repeat) flip(k); } else if(up||e.key==='ArrowDown'){ if(set[k].shut){ if(up) flip(k); } else { size(k,box(k).offsetHeight+(up?1:-1)*STEP*main.clientHeight); keep(); } } else return;
  e.preventDefault(); e.stopPropagation(); });
// 접어 둔 채로 탭을 누르면 그 탭의 내용이 보이게 편다. #tabs에 걸면 크롬이 #tabs 전체를 누르는 곳으로 보고, 바로 위의 막대나 곡선을 누른 손가락을 가져가므로 단추마다 건다
for(const b of $('tabs').children) b.addEventListener('click',()=>{ if(set.edit.shut&&narrow.matches) flip('edit'); });
// 화면을 돌리거나 자판이 올라오거나 목록과 보정 화면을 오가면 다시 맞춘다
new ResizeObserver(soon).observe(main); new ResizeObserver(soon).observe(bar); new MutationObserver(()=>{ if(body.dataset.split!==kind()){ body.dataset.split=kind(); soon(); } }).observe(body,{attributes:true,attributeFilter:['class']}); narrow.addEventListener('change',soon); soon();
}

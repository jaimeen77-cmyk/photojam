// 작업 폴더 화면: 왼쪽에 작업 폴더(시놀로지, PC, 휴대폰)의 폴더들, 가운데에 고른 폴더와 그 아래 모든 폴더의 사진, 보정할 때는 아래에 사진 띠
// 이동, 이름 변경, 삭제는 시놀로지 창(nas.js)이 맡고, 여기서는 그 창을 같은 폴더에서 연다
self.PhotojamLibrary=(ns,pc,app)=>{ // pc: 이 기기의 폴더. PC 앱의 photojamPC.local이나 folders-android.js
const $=id=>document.getElementById(id), body=document.body, narrow=matchMedia('(max-width:699px)');
const RAW=/\.(dng|cr2|cr3|crw|nef|nrw|arw|sr2|srf|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const LOST=['auth','signed-out','cert'], inside=(p,d)=>p===d||p.startsWith(d+'/'), up=p=>p.slice(0,p.lastIndexOf('/')), base=p=>p.slice(p.lastIndexOf('/')+1);
let pcOn=false, root='', here='', idx=null, list=[], cur=null, turn=0, target=null, stale=false;
const edited=new Set(), open=new Set();
body.classList.add('lib'); $('libBtn').hidden=false;

// PC 사진의 작은 그림은 받아서 줄인다. RAW에서 꺼낸 그림은 카메라가 적어 둔 방향으로 돌린다
async function shrink({data,turn}){ const b=await createImageBitmap(new Blob([data]),{resizeWidth:360,resizeQuality:'medium',imageOrientation:turn?'none':'from-image'}), q={3:2,6:1,8:3}[turn]||0, c=document.createElement('canvas');
  c.width=q%2?b.height:b.width; c.height=q%2?b.width:b.height; const x=c.getContext('2d'); x.translate(c.width/2,c.height/2); x.rotate(q*Math.PI/2); x.drawImage(b,-b.width/2,-b.height/2); b.close(); return new Promise(ok=>c.toBlob(ok,'image/jpeg',.85)); }
const from={ // 시놀로지와 이 기기를 같은 모양으로 다룬다
  scan:d=>pcOn?pc.scan(d):ns.scan(d), at:d=>pcOn?pc.at(d):ns.work(root,d),
  async thumb(p){ if(!p.ref.pc) return new Blob([await ns.thumb(p.ref)]); const t=await pc.thumb(p.ref.path); if(!t) throw new Error('no thumb'); return t instanceof Blob?t:shrink(t); } };

/* 폴더를 차례로 읽어 폴더 나무와 사진 목록을 만든다. 읽는 대로 바로 보여 준다 */
const fresh=()=>({dirs:new Map([[root,{path:root,name:pcOn&&pc.label&&!root.includes('/')?pc.label(root):base(root),kids:[],n:0}]]),photos:[],paths:new Set(),bad:0,done:false});
function put(x,p,dir){ if(x.paths.has(p.ref.path)) return; x.paths.add(p.ref.path); p.key=(p.ref.pc?'pc:':'')+p.ref.path; p.dir=dir; x.photos.push(p); for(let d=dir;x.dirs.has(d);d=up(d)) x.dirs.get(d).n++; }
async function scan(){
  const me=++turn, x=fresh(), todo=[root], seen=idx; let stop=null, busy=0; stale=false; if(!seen) idx=x; // 다시 읽을 때는 다 읽은 뒤에 바꿔 끼운다
  fail(''); refresh();
  await new Promise(ok=>{ const next=()=>{
    if(me!==turn||stop) return busy||ok();
    while(busy<4&&todo.length){ const i=Math.max(0,todo.findIndex(d=>inside(d,here))), dir=todo.splice(i,1)[0]; busy++; // 지금 보는 폴더부터 읽는다
      from.scan(dir).then(r=>{ if(me!==turn) return;
        const d=x.dirs.get(dir); for(const f of r.folders){ const k={path:f.id,name:f.name,kids:[],n:0}; x.dirs.set(f.id,k); d.kids.push(k); todo.push(f.id); } for(const p of r.items) put(x,p,dir); later(); },
        e=>{ if(!e.nas&&!pcOn) console.error(e); if(dir===root||[...LOST,'network','timeout'].includes(e.nas?.code)) stop??=e; else x.bad++; }).finally(()=>{ busy--; next(); }); }
    if(!busy) ok(); }; next(); });
  if(me!==turn) return;
  if(stop){ stale=true; fail(stop.nas?stop.message:'작업 폴더를 읽지 못했어요. 폴더가 있는지, 드라이브가 연결되어 있는지 확인해 주세요.',LOST.includes(stop.nas?.code)); return refresh(); }
  x.done=true; if(stale) return scan(); idx=x; if(!x.dirs.has(here)) here=root; refresh();
}
function fail(text,login=false){ $('gridMsg').replaceChildren(text); if(text){ const b=document.createElement('button'); b.type='button'; b.textContent=login?'다시 연결':'다시 시도'; b.onclick=()=>login?ns.open(root).catch(e=>fail(e.message)):scan(); $('gridMsg').append(b); } }
let laterT=0; const later=()=>{ laterT||=setTimeout(refresh,300); };
const byName=(a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true});
const SORT={new:(a,b)=>b.time-a.time||byName(b,a),old:(a,b)=>a.time-b.time||byName(a,b),name:byName};
function refresh(){ clearTimeout(laterT); laterT=0; if(!root) return;
  const x=idx; list=x.photos.filter(p=>inside(p.dir,here)).sort(SORT[$('gridSort').value]);
  $('gridTitle').textContent=x.dirs.get(here)?.name||base(here); $('gridTitle').title=here; const reading=!x.done&&!stale;
  $('gridInfo').textContent=(reading&&!list.length?'':list.length.toLocaleString()+'장')+(reading?' 폴더를 읽는 중이에요':!list.length?' 이 폴더에는 사진이 없어요':'')+(x.bad?' (열 수 없는 폴더 '+x.bad+'개)':'');
  tree(); grid.draw(); film.draw(); }

/* 폴더 나무 */
function tree(){
  const t=$('tree'), focus=t.contains(document.activeElement)?document.activeElement.dataset.k:null, top=t.scrollTop, out=[];
  const row=(d,depth)=>{ const on=open.has(d.path), r=document.createElement('div'), a=document.createElement('button'), b=document.createElement('button'), n=document.createElement('span'), c=document.createElement('small');
    r.className='d'+(d.path===here?' on':''); r.style.paddingLeft=depth*14+'px'; a.type=b.type='button'; a.className='tw'; a.textContent='›'; a.dataset.k='>'+d.path; b.dataset.k=d.path;
    if(d.kids.length){ a.setAttribute('aria-expanded',on); a.setAttribute('aria-label',d.name+' 폴더 '+(on?'접기':'펼치기')); a.onclick=()=>{ on?open.delete(d.path):open.add(d.path); tree(); }; } else a.style.visibility='hidden';
    n.textContent=d.name; if(!depth) n.title=pcOn?pc.name:'시놀로지'; c.textContent=d.n||''; b.className='nm'; b.title=d.path; b.append(n,c); if(d.path===here) b.setAttribute('aria-current','true'); b.onclick=()=>choose(d.path); b.ondblclick=()=>a.onclick?.();
    r.append(a,b); out.push(r); if(on) d.kids.sort(byName).forEach(k=>row(k,depth+1)); };
  row(idx.dirs.get(root),0); t.replaceChildren(...out); t.scrollTop=top; if(focus) [...t.querySelectorAll('button')].find(b=>b.dataset.k===focus)?.focus({preventScroll:true});
}
function choose(d){ here=d; if(idx.dirs.get(d)?.kids.length) open.add(d); $('grid').scrollTop=0; $('film').scrollLeft=0; closeTree(); show(true); refresh(); from.at(here).catch(console.error); }
const closeTree=()=>{ const on=body.classList.contains('treeOn'); body.classList.remove('treeOn'); return on; };
$('treeBtn').onclick=()=>body.classList.toggle('treeOn');
$('lib').onclick=e=>{ if(e.target===$('lib')) closeTree(); };

/* 작은 그림: 화면에 보이는 것만 몇 장씩 받고, 받은 것은 얼마 동안 갖고 있는다 */
const urls=new Map(), KEEP=1200; let loading=0; const wait=new Map();
const paintThumb=(b,u)=>{ const s=b.querySelector('span'); if(u){ const i=new Image(); i.alt=''; i.draggable=false; i.src=u; s.replaceChildren(i); } else s.replaceChildren(); };
function want(b,p){ const u=urls.get(p.key); if(u!==undefined){ urls.delete(p.key); urls.set(p.key,u); return paintThumb(b,u); } wait.set(p.key,p); queueMicrotask(pump); } // 칸이 다 놓인 뒤에 받는다
function pump(){ while(loading<5&&wait.size){ const [k,p]=[...wait].pop(); wait.delete(k); if(!grid.has(p)&&!film.has(p)) continue; loading++;
    (async()=>{ const mine=edited.has(k)&&await app.picture(k); let u=''; try{ u=URL.createObjectURL(mine||await from.thumb(p)); }catch(e){ if(['network','timeout',...LOST].includes(e.nas?.code)) return; }
      const old=urls.get(k); if(old) URL.revokeObjectURL(old); urls.set(k,u); grid.thumb(k,u); film.thumb(k,u);
      for(const [q,v] of urls){ if(urls.size<=KEEP) break; urls.delete(q); if(v) URL.revokeObjectURL(v); } })().finally(()=>{ loading--; pump(); }); } }

/* 사진이 수만 장이어도 느려지지 않게 보이는 칸만 만든다 */
function photos(host,row){
  const pad=document.createElement('div'), live=new Map(); let q=false, geo={}; host.append(pad);
  const tile=p=>{ const b=document.createElement('button'), s=document.createElement('span'), n=document.createElement('b'); b.type='button'; b.title=p.ref.path+(p.size?' ('+(p.size/1048576).toFixed(1)+'MB)':''); n.textContent=p.name; b.append(s,n);
    if(RAW.test(p.name)){ const r=document.createElement('i'); r.textContent='RAW'; b.append(r); } mark(b,p); b.onclick=()=>pick(p); pad.append(b); want(b,p); return b; };
  const mark=(b,p)=>{ b.classList.toggle('cur',p.key===cur); b.classList.toggle('ed',edited.has(p.key)); if(p.key===cur) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); };
  function draw(){ q=false; const W=host.clientWidth, H=host.clientHeight; if(!W||!H) return;
    let cols, w, h, gap=row?6:10, step, from, to;
    if(row){ h=H-12; w=h; step=w+gap; pad.style.width=Math.max(0,list.length*step-gap)+'px'; from=Math.floor(host.scrollLeft/step)-3; to=Math.ceil((host.scrollLeft+W)/step)+3; }
    else { const min=narrow.matches?100:160, inner=W-(narrow.matches?16:32); cols=Math.max(1,Math.floor((inner+gap)/(min+gap))); w=(inner-gap*(cols-1))/cols; h=w+24; step=h+gap; pad.style.height=Math.max(0,Math.ceil(list.length/cols)*step)+'px';
      from=(Math.floor(host.scrollTop/step)-2)*cols; to=(Math.ceil((host.scrollTop+H)/step)+2)*cols; }
    geo={cols,step}; const now=new Map(); for(let i=Math.max(0,from);i<Math.min(list.length,to);i++) now.set(list[i],i);
    for(const [p,b] of live) if(!now.has(p)){ b.remove(); live.delete(p); }
    for(const [p,i] of now){ let b=live.get(p); if(!b) live.set(p,b=tile(p)); else mark(b,p); b.style.width=w+'px'; b.style.height=h+'px'; b.style.transform=row?`translateX(${i*step}px)`:`translate(${(i%cols)*(w+gap)}px,${Math.floor(i/cols)*step}px)`; } }
  const soon=()=>{ if(!q){ q=true; requestAnimationFrame(draw); } };
  host.addEventListener('scroll',soon,{passive:true}); new ResizeObserver(soon).observe(host);
  if(row) host.addEventListener('wheel',e=>{ if(!e.deltaX&&e.deltaY){ e.preventDefault(); host.scrollLeft+=e.deltaY*(e.deltaMode?30:1); } },{passive:false});
  return { draw:soon, has:p=>live.has(p), thumb(k,u){ for(const [p,b] of live) if(p.key===k) paintThumb(b,u); },
    reveal(i){ draw(); if(i<0||!geo.step) return; if(row) host.scrollLeft=i*geo.step-(host.clientWidth-geo.step)/2; else { const y=Math.floor(i/geo.cols)*geo.step; if(y<host.scrollTop||y+geo.step>host.scrollTop+host.clientHeight) host.scrollTop=y-(host.clientHeight-geo.step)/2; } draw(); } };
}
const grid=photos($('grid'),false), film=photos($('film'),true), where=()=>list.findIndex(p=>p.key===cur);
let openT=0;
function pick(p){ clearTimeout(openT); app.open(p,urls.get(p.key)||''); }
// 화살표로 빨리 넘길 때는 멈춘 사진만 받는다
function step(d){ const i=where(), p=list[i+d]; if(i<0||!p) return i>=0; opened(p.key); clearTimeout(openT); openT=setTimeout(()=>pick(p),250); return true; }
function opened(k){ if(cur===(k||null)) return; cur=k||null; body.classList.toggle('filmOn',where()>=0); film.reveal(where()); grid.draw(); }

/* 화면 바꾸기: 사진 목록과 보정 화면 */
function show(on){ if(on&&!root) return false; const was=body.classList.contains('gridOn'); if(on===was) return false; body.classList.toggle('gridOn',on); closeTree();
  $('libBtn').querySelector('span').textContent=on?'보정 화면':'사진 목록'; body.classList.toggle('filmOn',where()>=0); (on?grid:film).reveal(where()); return true; }
$('libBtn').onclick=()=>{ if(root) return show(!body.classList.contains('gridOn')); if(getComputedStyle($('lib')).display==='none') body.classList.add('treeOn'); else if(!closeTree()) $('libStart').click(); };
$('srcPc').textContent=pc?.name||''; $('libSrc').hidden=!pc;
const oops=e=>{ if(!e.nas&&!e.say) console.error(e); $('libSetup').hidden=false; $('libSetup').querySelector('p').textContent=e.nas||e.say?e.message:'폴더를 고르지 못했어요. 다시 해 주세요.'; };
// 저장할 곳을 정한 적이 없으면 원본이 있는 폴더에 저장한다
const chosen=async(i,saveDir)=>{ if(!i.dir&&i.target==='pc'&&!saveDir) i=await ns.target('src'); target?.(i); };
async function change(){ try{
    if(pcOn){ const l=await pc.pick(); if(!l) return; await chosen(await ns.info(),l.saveDir); use(true,l.dir,l.dir); }
    else { const d=await ns.pick({title:'작업할 시놀로지 폴더',go:'이 폴더에서 작업',empty:'이 폴더를 작업 폴더로 쓸 수 있어요.',dir:root||'/'}); if(!d) return;
      const i=await ns.work(d,d), l=await pc?.info(); await pc?.on(false); await chosen(i,l?.saveDir); use(false,d,d); }
    closeTree(); show(true); }catch(e){ oops(e); } }
$('libStart').onclick=$('libPick').onclick=change;
// 시놀로지와 이 기기 사이를 오간다. 작업 폴더는 양쪽을 따로 기억한다
let moving=0;
async function source(on){ if(on===pcOn) return; const me=++moving, tree=body.classList.contains('treeOn');
  try{ await pc.on(on); const i=on?await pc.info():await ns.info(); if(me!==moving) return; const w=on?i:i.ready&&i.work||{}; use(on,w.dir||'',w.at); if(root) show(true); body.classList.toggle('treeOn',tree); }catch(e){ oops(e); } }
$('srcNas').onclick=()=>source(false); $('srcPc').onclick=()=>source(true);
$('gridSort').onchange=()=>{ $('grid').scrollTop=0; refresh(); try{ localStorage.setItem('photojam-sort',$('gridSort').value); }catch{} };
try{ $('gridSort').value=localStorage.getItem('photojam-sort')||'new'; }catch{} if(!$('gridSort').value) $('gridSort').value='new';
$('gridAgain').onclick=()=>{ for(const [k,u] of urls) if(!u) urls.delete(k); scan(); };
$('gridTidy').onclick=()=>pcOn?pc.show(here).catch(console.error):ns.open(here).catch(e=>{ console.error(e); fail(e.message); });
ns.onTidy(()=>{ if(!root||pcOn) return; if(idx?.done) scan(); else stale=true; });

function use(onPc,dir,at){
  turn++; pcOn=onPc; root=dir; idx=null; list=[]; open.clear(); fail(''); $('libSetup').hidden=!!dir; $('libPick').hidden=!dir;
  for(const [b,on] of [[$('srcNas'),!onPc],[$('srcPc'),onPc]]){ b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }
  const place=onPc?pc.name:'시놀로지'; $('libSetup').querySelector('p').textContent=place+'에서 작업할 폴더를 고르면 그 안의 폴더와 사진이 모두 보여요.'; $('libStart').textContent=place+' 폴더 고르기';
  $('gridTidy').hidden=onPc&&!pc.show; $('gridTidy').textContent=onPc?'탐색기에서 열기':'정리'; $('gridTidy').title=onPc?'':'이 폴더에서 이동, 이름 변경, 삭제';
  if(!dir){ $('tree').replaceChildren(); body.classList.remove('gridOn','filmOn'); $('libBtn').querySelector('span').textContent='사진 목록'; grid.draw(); film.draw(); return; }
  here=at&&inside(at,dir)?at:dir; for(let d=here;inside(d,dir);d=up(d)) open.add(d); scan(); }
// 시놀로지에 연결했거나 끊었을 때
function info(i){ if(pcOn) return; const dir=i.ready&&i.work?.dir||''; if(dir===root&&(!dir||!stale)) return; use(false,dir,i.work?.at); }
use(false,'');
return { info, show, step, opened, closeTree, onTarget:f=>{ target=f; },
  async start(){ try{ const l=await pc?.info(); if(l?.on&&l.dir) use(true,l.dir,l.at); else info(await ns.info()); }catch(e){ console.error(e); }
    if(!root&&narrow.matches) try{ if(!localStorage.getItem('photojam-tree')){ localStorage.setItem('photojam-tree','1'); body.classList.add('treeOn'); } }catch{} // 휴대폰에서 처음 켜면 폴더창을 한 번 열어 보여 준다
    return show(true); },
  // 보정한 사진은 목록에서도 보정한 모습으로 보인다
  edited(k,on,quiet){ on?edited.add(k):edited.delete(k); if(quiet) return; const p=list.find(p=>p.key===k); if(!p) return; const u=urls.get(k); urls.delete(k); if(grid.has(p)||film.has(p)){ wait.set(k,p); pump(); } if(u) setTimeout(()=>URL.revokeObjectURL(u),3000); grid.draw(); film.draw(); },
  added(p,dir){ if(!idx||!inside(dir,root)||!idx.dirs.has(dir)) return; put(idx,p,dir); refresh(); body.classList.toggle('filmOn',where()>=0); } };
};

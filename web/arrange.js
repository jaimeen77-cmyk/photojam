// 사진 목록에서 고른 사진을 다른 폴더로 옮기거나 휴지통으로 보내고, 윈도우 탐색기처럼 포토잼 밖에서 끌어다 놓은 사진을 고른 폴더에 복사한다. 고른 사진을 왼쪽 폴더로 끌면 그 폴더로 옮긴다. 시놀로지와 PC 사이도 된다.
// 실제 일은 시놀로지는 synology-core.js, PC 폴더는 desktop/local.js(웹 버전은 folders-web.js), 휴대폰 폴더(삭제만)는 folders-android.js가 맡는다. 같은 이름이 있으면 덮어쓰지 않고 그대로 둔다
//   targets(): 고른 사진들, here(): 지금 고른 폴더 {onPc,dir,name}, moved(사진,폴더,이 기기의 폴더인지,원본도 남았는지), gone(사진), came(사진,폴더), done(onPc,폴더): 목록을 고친 뒤, again(): 이 기기의 폴더 다시 읽기, next(자리): 다음 사진 고르기, grab(사진): 끌기 시작한 사진을 고르기, tree(켜기): 끄는 동안 폴더 목록 보여 주기
self.PhotojamArrange=({ns,pc,targets,here,moved,gone,came,done,again,at,next,grab,tree})=>{
const $=id=>document.getElementById(id), STOP=['auth','signed-out','cert','network','timeout'], PHOTO=/\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const WHY={gone:'파일을 찾지 못했어요. 새로고침을 눌러 주세요.',exists:'같은 이름이 이미 있어요.',locked:'권한이 없거나 다른 프로그램이 쓰고 있어요.',full:'저장 공간이 부족해요.',name:'이 폴더에 쓸 수 없는 이름이에요.','same-dir':'이미 이 폴더에 있어요.',trash:'휴지통으로 보내지 못해 지우지 않았어요. 휴지통이 없는 드라이브(USB, 네트워크)이거나 다른 프로그램이 쓰고 있을 수 있어요.',failed:'처리하지 못했어요.'};
const ask=async q=>{ const r=await q; if(r.error) throw Object.assign(new Error(WHY[r.error]||WHY.failed),{say:true}); return r.ok; };
const why=e=>{ if(!e.nas&&!e.say) console.error(e); return e.nas||e.say?e.message:WHY.failed; };
// 결과와 되돌리기를 보여 주는 줄. 사진 목록에서는 목록 위에, 보정 화면에서는 화면 위쪽에 띄운다
const dock=()=>{ const g=document.body.classList.contains('gridOn'), bar=$('gridDo'); if(g!==(bar.nextElementSibling===$('grid'))) g?$('grid').before(bar):document.body.append(bar); };
let busy=false, halt=false, dest='', stay=false, fade=0;
// keep: 하지 못한 일을 알리는 글이라 닫을 때까지 둔다. 나머지는 일이 끝나고 잠시 뒤에 저절로 사라진다
const say=(t='',stop=false,keep=false)=>{ clearTimeout(fade); dock(); stay=keep; $('gridDoEnd').hidden=true; $('gridDoText').textContent=t; $('gridDoStop').hidden=!stop; $('gridDoStop').disabled=false; $('gridDoBack').hidden=true; $('gridDo').hidden=!t; };
$('gridDoStop').onclick=()=>{ halt=true; $('gridDoStop').disabled=true; };
$('gridDoEnd').onclick=()=>say();
// 되돌리기가 있으면 조금 더 둔다. 다른 앱을 보고 있거나 마우스나 글쇠로 이 줄에 머물러 있으면 기다린다
function rest(){ const bar=$('gridDo'); if(bar.hidden) return; $('gridDoEnd').hidden=false; clearTimeout(fade); if(stay) return;
  const wait=()=>{ fade=setTimeout(()=>{ document.hidden||bar.matches(':focus-within')||matchMedia('(hover:hover)').matches&&bar.matches(':hover')?wait():say(); },$('gridDoBack').hidden?6000:10000); }; wait(); }
const can=(l,what)=>l.length>0&&l.every(p=>!p.ref.pc||pc?.[what==='move'?'dest':what]||what==='trash'&&pc?.bin); // 단추를 보일지. 휴대폰 안의 폴더는 삭제만 되고, 웹 버전의 PC 폴더는 끌어서만 옮긴다
function draw(){ const l=targets(); for(const b of document.querySelectorAll('[data-do]')){ b.hidden=!can(l,b.dataset.do); b.disabled=busy; } }
const lock=on=>{ busy=on; draw(); if(!on) rest(); };
// 한 장씩 차례로 한다. 연결이 끊기면 나머지는 하지 않는다. 한 일의 수와 못 한 까닭을 돌려준다
async function each(list,doing,fn){ const bad=[]; let n=0, lost=false; halt=false;
  for(const x of list){ if(halt) break; say(x.name+' '+doing+' ('+(n+bad.length+1)+'/'+list.length+')',list.length>1); try{ await fn(x); n++; }catch(e){ bad.push(x.name+': '+why(e)); if(STOP.includes(e.nas?.code)){ lost=true; break; } } }
  return {n,bad,lost,left:list.length-n-bad.length}; }
const tell=(r,all,did)=>say([r.n?(r.n<all?all+'장 중 ':'')+r.n+'장을 '+did+'.':'',r.lost?'연결이 끊겨 나머지는 하지 않았어요.':r.left?'멈춰서 '+r.left+'장은 그대로 두었어요.':'',...r.bad.slice(0,3),r.bad.length>3?'외 '+(r.bad.length-3)+'장도 하지 못했어요.':''].filter(Boolean).join(' '),false,r.n<all);
async function job(fn){ if(busy) return; lock(true); try{ await fn(); }catch(e){ say(why(e),false,true); } finally{ lock(false); } }

const move=()=>job(async()=>{ const l=targets(); if(!can(l,'move')) return; const onPc=!!l[0].ref.pc; say();
  if(l.some(p=>!!p.ref.pc!==onPc)) return say('시놀로지 사진과 PC 사진을 함께 골랐어요. 옮길 때는 한쪽 사진만 골라 주세요.');
  const from=l[0].dir, dir=onPc?await pc.dest(l.length,from):await ns.pick({title:l.length+'장을 옮길 폴더',go:'여기로 이동',empty:'이 폴더로 옮길 수 있어요.',dir:dest||from}); if(!dir) return; if(!onPc) dest=dir;
  await shift(l,dir,onPc,dir,false); });
// 한 장을 to 폴더로. 시놀로지와 이 기기 사이는 온전히 들어간 것을 확인한 뒤에 원본을 치운다(PC 앱은 PC의 휴지통으로, 시놀로지는 공유 폴더의 휴지통으로).
// 원본을 치우지 못했거나 치울 수 없는 곳(웹 버전의 읽기만 되는 폴더)이면 복사한 셈이고 true를 돌려준다
async function put(p,{onPc,dir}){ const mine=!!p.ref.pc;
  if(mine===onPc){ await(mine?ask(pc.move(p.ref.path,dir)):ns.move(p,dir)); await moved(p,dir,onPc); return false; }
  const {data}=await(mine?pc.open(p.ref.path):ns.read(p)); if((data.size??data.length)!==p.size) throw Object.assign(new Error('목록을 읽은 뒤에 파일이 바뀌었어요. 새로고침을 눌러 주세요.'),{say:true});
  await(onPc?ask(pc.put(p.name,data,dir,p.time*1000)):ns.bring(p.name,data,dir,p.time*1000));
  let left=mine&&!pc.away; if(!left) try{ await(mine?ask(pc.away(p.ref.path)):ns.remove(p)); }catch(e){ why(e); left=true; }
  await moved(p,dir,onPc,left); return left; }
// 웹 버전에서는 PC 폴더에 쓰고 지울 허락을 먼저 받는다. 한 번에 하나씩만 물어 준다
const allow=async(l,to)=>{ if(pc?.ready&&!pc.readOnly) for(const d of new Set([...l.filter(p=>p.ref.pc).map(p=>p.dir),...to.filter(t=>t.onPc).map(t=>t.dir)])) await pc.ready(d); };
// back: 옮기고 나서 되돌리기 단추를 보여 준다. 잘못 놓았을 때 원래 있던 폴더로 보낸다
async function shift(l,dir,onPc,name,back){ const sent=[], left=[], to={onPc,dir}, copy=l.every(p=>p.ref.pc&&!onPc&&!pc.away), i=at(l[0]); await allow(l,[to]);
  const r=await each(l,copy?'복사하는 중':'옮기는 중',async p=>{ const path=dir+'/'+p.name, now={...p,dir,key:(onPc?'pc:':'')+path,ref:{path,...(onPc?{pc:true}:{sm:true})}}, from={onPc:!!p.ref.pc,dir:p.dir}; if(await put(p,to)) left.push(p.name); else sent.push([now,from]); });
  done(onPc,dir); if(l.some(p=>!!p.ref.pc!==onPc)) done(!onPc); if(r.n&&!copy) next(i); tell(r,l.length,name+(copy?' 폴더에 복사했어요':' 폴더로 옮겼어요'));
  if(left.length) say($('gridDoText').textContent+' '+(copy?'원본은 그대로 있어요. '+pc.stuck:left.length+'장은 원본을 치우지 못해 원래 자리에도 남아 있어요.'),false,stay||!copy);
  if(back&&sent.length){ $('gridDoBack').hidden=false; $('gridDoBack').onclick=()=>job(async()=>{ const from=new Map(sent), l=[...from.keys()], both=[...from.values()]; await allow(l,both); const b=await each(l,'되돌리는 중',p=>put(p,from.get(p))); done(onPc,dir); for(const t of new Map(both.map(t=>[t.onPc+t.dir,t])).values()) done(t.onPc,t.dir); tell(b,sent.length,'원래 폴더로 되돌렸어요'); }); } }

const trash=(l=targets())=>job(async()=>{ if(!can(l,'trash')) return l.length&&pc?.stuck?say(pc.stuck):undefined; if(!pc?.bin) return away(l); const i=at(l[0]), mine=l.filter(p=>p.ref.pc), nas=l.filter(p=>!p.ref.pc); if(nas.length&&!await away(nas)) return; if(mine.length) await phone(mine,i,nas.length?$('gridDoText').textContent+' ':''); });
// 휴대폰 안의 사진. 지울지는 안드로이드가 묻는다. 휴지통으로 보낼 수 없는 사진은 두 번 물은 뒤에 아주 지운다
async function phone(l,i,said){ const ok=[], no=[], sent=[], left=[], bad=[]; let erased=0; say(said+'휴대폰의 휴지통을 확인하는 중이에요');
  for(const p of l){ const uri=await pc.media(p.ref.path).catch(()=>''); uri?ok.push({p,uri}):no.push(p); }
  for(let k=0;k<ok.length;k+=500){ const part=ok.slice(k,k+500); say(said+'휴대폰이 묻는 창에서 허용을 누르면 휴지통으로 보내요'); let yes=false; try{ yes=await pc.bin(part.map(x=>x.uri),true); }catch(e){ bad.push(why(e)); }
    if(!yes) break; for(const x of part) if(await pc.exists(x.p.ref.path)) left.push(x.p); else { sent.push(x); gone(x.p); } }
  if(no.length&&await ns.question({title:'휴지통 없이 '+no.length+'장을 지울까요?',text:'이 사진은 휴대폰의 휴지통으로 보낼 수 없어요. 지우면 되살리지 못해요.',names:no.map(p=>p.name),go:'그래도 지우기',stop:true})&&await ns.question({title:'정말 '+no.length+'장을 지울까요?',text:'되살리지 못해요.',names:no.map(p=>p.name),go:'네, 지울게요',stop:true,swap:true})){
    const r=await each(no,'지우는 중',async p=>{ await pc.erase(p.ref.path); gone(p); }); erased=r.n; bad.push(...r.bad.slice(0,3)); }
  if(sent.length||erased){ done(true); next(i); }
  say([said.trim(),sent.length?sent.length+'장을 휴대폰의 휴지통으로 보냈어요. 30일이 지나면 아주 지워져요.':'',erased?erased+'장을 지웠어요.':'',left.length?left.length+'장은 휴지통으로 보내지 못해 그대로 두었어요.':'',...bad].filter(Boolean).join(' '),false,left.length+bad.length>0);
  if(sent.length){ $('gridDoBack').hidden=false; $('gridDoBack').onclick=()=>job(async()=>{ const uris=sent.map(x=>x.uri); say('휴대폰이 묻는 창에서 허용을 누르면 되돌려요'); let n=0; while(n<uris.length&&await pc.bin(uris.slice(n,n+500),false)) n=Math.min(uris.length,n+500); if(n) again(); say(n?n+'장을 되돌렸어요.':'되돌리지 않았어요. 사진은 휴대폰의 휴지통에 있어요.'); }); } }
// 시놀로지와 PC의 사진. 지웠으면 true
async function away(l){ const nas=l.filter(p=>!p.ref.pc), mine=nas.length<l.length, names=l.map(p=>p.name), title='사진 '+l.length+'장을 휴지통으로 보낼까요?'; let safe=true;
  if(nas.length){ say('시놀로지의 휴지통을 확인하는 중이에요'); safe=await ns.bin(nas); } say();
  const where=[mine&&(pc.binText||'PC의 사진은 이 PC의 휴지통에서'),nas.length&&'시놀로지의 사진은 File Station의 #recycle 폴더에서'].filter(Boolean).join(', ')+' 되살릴 수 있어요.';
  if(safe){ if(!await ns.question({title,text:where,names,go:'네, 휴지통으로',stop:true,yes:true})) return false; }
  // 휴지통으로 가는지 확인하지 못했으면 영영 지워질 수 있다고 알리고 한 번 더 묻는다
  else if(!await ns.question({title:'휴지통 없이 '+nas.length+'장을 지울까요?',text:'시놀로지의 이 공유 폴더는 휴지통이 꺼져 있거나 확인할 수 없어요. 지우면 되살리지 못할 수 있어요. 먼저 DSM의 제어판 > 공유 폴더 > 편집에서 휴지통을 켜는 것이 안전해요.',names:nas.map(p=>p.name),go:'그래도 지우기',stop:true})
    ||!await ns.question({title:'정말 '+l.length+'장을 지울까요?',text:'시놀로지의 사진은 되살리지 못할 수 있어요.',names,go:'네, 지울게요',stop:true,swap:true})) return false;
  await allow(l,[]); const i=at(l[0]), r=await each(l,'지우는 중',async p=>{ await(p.ref.pc?ask(pc.trash(p.ref.path)):ns.remove(p)); gone(p); });
  if(mine) done(true); if(nas.length) done(false); if(r.n) next(i); tell(r,l.length,safe?'휴지통으로 보냈어요':'지웠어요'); return !r.lost; }

/* 포토잼 밖에서 끌어다 놓기. 복사만 하고 원본은 건드리지 않는다. 시놀로지 폴더에는 웹 버전에서도 놓을 수 있고, 이 기기의 폴더는 pc.take가 있을 때만 된다 */
const files=e=>[...e.dataTransfer?.types||[]].includes('Files');
const spot=e=>{ const r=e.target.closest?.('#tree .d'); return r?.drop||here(); }; // 폴더 이름 위에 놓으면 그 폴더로
let lit=null; const light=r=>{ if(lit===r) return; lit?.classList.remove('into'); lit=r; r?.classList.add('into'); };
const cover=t=>{ $('gridDrop').textContent=t; $('gridDrop').hidden=!t; if(!t) light(null); };
const ready=to=>!!to&&(!to.onPc||!!pc?.take)&&document.body.classList.contains('gridOn')&&!document.querySelector('dialog[open]');
function over(e){ const to=files(e)&&spot(e); if(!ready(to)){ cover(''); return false; } e.dataTransfer.dropEffect=busy?'none':'copy'; cover(busy?'하던 일이 끝난 뒤에 놓아 주세요':'놓으면 '+(to.onPc?'PC':'시놀로지')+'의 ‘'+to.name+'’ 폴더에 복사해요'); light(e.target.closest?.('#tree .d')); return true; }
function drop(e){ const to=files(e)&&spot(e); if(!ready(to)) return false; const items=[...e.dataTransfer.items].filter(i=>i.kind==='file'), dirs=items.filter(i=>i.webkitGetAsEntry?.()?.isDirectory).length, all=[...e.dataTransfer.files]; cover('');
  if(all.length&&all.every(f=>/\.xmp$/i.test(f.name))) return false; if(!busy) take(all.filter(f=>PHOTO.test(f.name)),all.length,dirs,to); return true; }
const take=(l,all,dirs,{onPc,dir,name})=>job(async()=>{ const other=all-l.length, skip=(dirs?'폴더는 통째로 복사하지 못해요. 안에 있는 사진을 골라 놓아 주세요.':other?'사진이 아닌 파일 '+other+'개는 복사하지 않았어요.':''); if(!l.length) return say(skip||'복사할 사진이 없어요.');
  const r=await each(l,'복사하는 중',async f=>{ let n;
    if(onPc) n=await ask(pc.take(f,dir));
    else { let data; try{ data=new Uint8Array(await f.arrayBuffer()); }catch{ throw Object.assign(new Error('파일을 읽지 못했어요.'),{say:true}); } n=await ns.bring(f.name,data,dir,f.lastModified); }
    came({name:n,size:f.size,time:f.lastModified/1000,ref:{path:dir+'/'+n,...(onPc?{pc:true}:{sm:true})}},dir); });
  done(onPc,dir); tell(r,l.length,'‘'+name+'’ 폴더에 복사했어요'); if(skip) say($('gridDoText').textContent+' '+skip,false,true); });

/* 목록의 사진을 왼쪽 폴더로 끌어 옮기기. 마우스는 누른 채 끌고, 손가락은 길게 누른 뒤에 끈다(바로 밀면 목록이 넘어간다).
   좁은 화면에서는 끄는 동안 폴더창이 나온다. 안드로이드 앱에서 휴대폰 안의 사진은 옮기지 않는다 */
let held=null;
const no=(l,to)=>!to?'옮길 폴더 위에 놓아 주세요':to.onPc&&l.some(p=>!(p.ref.pc?pc.move:pc.put))?pc.stuck||pc.name+' 안의 폴더로는 아직 옮기지 못해요':l.every(p=>p.dir===to.dir&&!!p.ref.pc===to.onPc)?'이미 이 폴더에 있어요':'';
function drag(b,p){ b.addEventListener('touchmove',e=>{ if(b.held&&e.cancelable) e.preventDefault(); },{passive:false}); // 길게 누른 뒤에는 목록이 넘어가지 않게 한다
  b.addEventListener('pointerdown',e=>{ if(held||!e.isPrimary||e.button) return; const mouse=e.pointerType==='mouse', x=e.clientX, y=e.clientY, id=e.pointerId;
    const off=()=>{ removeEventListener('pointermove',go); removeEventListener('pointerup',off); removeEventListener('pointercancel',off); held=null; };
    const go=e=>{ if(e.pointerId!==id||Math.hypot(e.clientX-x,e.clientY-y)<(mouse?6:12)) return; off(); if(mouse?e.buttons&1:b.held) carry(p,e,mouse); };
    held=off; addEventListener('pointermove',go); addEventListener('pointerup',off); addEventListener('pointercancel',off); }); }
function carry(p,e,mouse){ if(busy||document.querySelector('dialog[open]')) return; grab(p); const l=targets(), tip=$('dragTip'), host=$('grid'), id=e.pointerId, box=$('tree'); if(!l.length) return;
  const able=l.every(p=>!p.ref.pc||pc.away||pc.readOnly), copy=to=>!to.onPc&&!pc?.away&&l.every(p=>p.ref.pc), hide=able&&tree(true), t0=e.timeStamp; let x=e.clientX, y=e.clientY, to=null, row=null, since=0, armed=!hide; const x0=x, y0=y;
  // 폴더창이 손가락 밑으로 나오면 바로 놓아도 옮기지 않는다. 폴더 쪽으로 움직인 뒤부터 받는다
  const look=()=>{ const r=armed&&able?document.elementFromPoint(x,y)?.closest('#tree .d'):null, d=r?.drop||null; if(d?.dir!==to?.dir||d?.onPc!==to?.onPc) since=performance.now(); to=d; row=r; const bad=able?no(l,to):pc?.name+' 안의 사진은 아직 옮기지 못해요';
    light(bad?null:r); tip.textContent=bad&&to||!able?bad:l.length+'장'+(to?'을 ‘'+to.name+'’ 폴더'+(copy(to)?'에 복사':'로 이동'):' · 옮길 폴더에 놓아 주세요'); tip.classList.toggle('no',!!bad&&(!!to||!able)); tip.hidden=false;
    const w=tip.offsetWidth, h=tip.offsetHeight; tip.style.transform=`translate(${Math.max(4,Math.min(innerWidth-w-4,mouse?x+14:x-w/2))}px,${Math.max(4,mouse?Math.min(innerHeight-h-4,y+16):y-h-36)}px)`; return !bad; };
  const move=e=>{ if(e.pointerId!==id) return; x=e.clientX; y=e.clientY; if(!armed&&e.timeStamp-t0>350&&Math.hypot(x-x0,y-y0)>24) armed=true; look(); };
  // 폴더 목록의 위아래 끝에서는 목록을 넘기고, 접힌 폴더 위에 잠시 머물면 펼친다
  const tick=setInterval(()=>{ if(!armed||!able) return; const r=box.getBoundingClientRect(); if(x>=r.left&&x<=r.right){ if(y>=r.top&&y<r.top+36) box.scrollTop-=12; else if(y<=r.bottom&&y>r.bottom-36) box.scrollTop+=12; }
    if(row&&to&&performance.now()-since>700){ since=Infinity; const a=row.querySelector('.tw'); if(a?.getAttribute('aria-expanded')==='false') a.click(); } look(); },40);
  const end=ok=>{ clearInterval(tick); for(const [n,f] of on) removeEventListener(n,f,true); if(host.hasPointerCapture(id)) host.releasePointerCapture(id); document.body.classList.remove('dragging'); const good=ok&&able&&look(), d=to; light(null); tip.hidden=true; if(hide) tree(false); if(good) job(()=>shift(l.filter(p=>p.dir!==d.dir||!!p.ref.pc!==d.onPc),d.dir,d.onPc,'‘'+d.name+'’',true)); };
  const on=[['pointermove',move],['pointerup',e=>{ if(e.pointerId===id){ move(e); end(true); } }],['pointercancel',e=>{ if(e.pointerId===id) end(false); }],['blur',e=>{ if(e.target===self) end(false); }],['keydown',e=>{ e.preventDefault(); e.stopImmediatePropagation(); if(e.key==='Escape') end(false); }]];
  for(const [n,f] of on) addEventListener(n,f,true); host.setPointerCapture(id); document.body.classList.add('dragging'); look(); }

for(const b of document.querySelectorAll('[data-do]')) b.onclick=()=>b.dataset.do==='move'?move():trash();
return { draw, dock, drag, move, trash, able:(what,l=targets())=>!busy&&can(l,what), over, drop, leave:()=>cover('') };
};

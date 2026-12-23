// 사진 목록에서 고른 사진을 다른 폴더로 옮기거나 휴지통으로 보내고, 윈도우 탐색기에서 끌어다 놓은 사진을 고른 폴더로 옮겨 온다.
// 실제 일은 시놀로지는 synology-core.js, PC 폴더는 desktop/local.js가 맡는다. 같은 이름이 있으면 덮어쓰지 않고 그대로 둔다
//   targets(): 고른 사진들, here(): 지금 고른 폴더 {onPc,dir,name}, moved(사진,폴더), gone(사진), came(사진,폴더), done(onPc,폴더): 목록을 고친 뒤, next(자리): 다음 사진 고르기
self.PhotojamArrange=({ns,pc,targets,here,moved,gone,came,done,at,next})=>{
const $=id=>document.getElementById(id), STOP=['auth','signed-out','cert','network','timeout'], PHOTO=/\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const WHY={gone:'파일을 찾지 못했어요. 새로고침을 눌러 주세요.',exists:'같은 이름이 이미 있어요.',locked:'권한이 없거나 다른 프로그램이 쓰고 있어요.',full:'저장 공간이 부족해요.','same-dir':'이미 이 폴더에 있어요.',trash:'휴지통으로 보내지 못해 지우지 않았어요. 휴지통이 없는 드라이브(USB, 네트워크)이거나 다른 프로그램이 쓰고 있을 수 있어요.',failed:'처리하지 못했어요.'};
const ask=async q=>{ const r=await q; if(r.error) throw Object.assign(new Error(WHY[r.error]||WHY.failed),{say:true}); return r.ok; };
const why=e=>{ if(!e.nas&&!e.say) console.error(e); return e.nas||e.say?e.message:WHY.failed; };
let busy=false, halt=false, dest='';
const say=(t='',stop=false)=>{ $('gridDoText').textContent=t; $('gridDoStop').hidden=!stop; $('gridDoStop').disabled=false; $('gridDo').hidden=!t; };
$('gridDoStop').onclick=()=>{ halt=true; $('gridDoStop').disabled=true; };
const can=l=>l.length>0&&l.every(p=>!p.ref.pc||pc?.move);
function draw(){ const l=targets(), ok=can(l); for(const b of document.querySelectorAll('[data-do]')){ b.hidden=!ok; b.disabled=busy; } }
const lock=on=>{ busy=on; draw(); };
// 한 장씩 차례로 한다. 연결이 끊기면 나머지는 하지 않는다. 한 일의 수와 못 한 까닭을 돌려준다
async function each(list,doing,fn){ const bad=[]; let n=0, lost=false; halt=false;
  for(const x of list){ if(halt) break; say(x.name+' '+doing+' ('+(n+bad.length+1)+'/'+list.length+')',list.length>1); try{ await fn(x); n++; }catch(e){ bad.push(x.name+': '+why(e)); if(STOP.includes(e.nas?.code)){ lost=true; break; } } }
  return {n,bad,lost,left:list.length-n-bad.length}; }
const tell=(r,all,did)=>say([r.n?(r.n<all?all+'장 중 ':'')+r.n+'장을 '+did+'.':'',r.lost?'연결이 끊겨 나머지는 하지 않았어요.':r.left?'멈춰서 '+r.left+'장은 그대로 두었어요.':'',...r.bad.slice(0,3),r.bad.length>3?'외 '+(r.bad.length-3)+'장도 하지 못했어요.':''].filter(Boolean).join(' '));
async function job(fn){ if(busy) return; lock(true); try{ await fn(); }catch(e){ say(why(e)); } finally{ lock(false); } }

const move=()=>job(async()=>{ const l=targets(); if(!can(l)) return; const onPc=!!l[0].ref.pc; say();
  if(l.some(p=>!!p.ref.pc!==onPc)) return say('시놀로지 사진과 PC 사진을 함께 골랐어요. 옮길 때는 한쪽 사진만 골라 주세요.');
  const from=l[0].dir, dir=onPc?await pc.dest(l.length,from):await ns.pick({title:l.length+'장을 옮길 폴더',go:'여기로 이동',empty:'이 폴더로 옮길 수 있어요.',dir:dest||from}); if(!dir) return; if(!onPc) dest=dir;
  const i=at(l[0]), r=await each(l,'옮기는 중',async p=>{ await(onPc?ask(pc.move(p.ref.path,dir)):ns.move(p,dir)); await moved(p,dir); });
  done(onPc,dir); if(r.n) next(i); tell(r,l.length,dir+' 폴더로 옮겼어요'); });

const trash=()=>job(async()=>{ const l=targets(); if(!can(l)) return; const nas=l.filter(p=>!p.ref.pc), mine=nas.length<l.length, names=l.map(p=>p.name), title='사진 '+l.length+'장을 휴지통으로 보낼까요?'; let safe=true;
  if(nas.length){ say('시놀로지의 휴지통을 확인하는 중이에요'); safe=await ns.bin(nas); } say();
  const where=[mine&&'PC의 사진은 이 PC의 휴지통에서',nas.length&&'시놀로지의 사진은 File Station의 #recycle 폴더에서'].filter(Boolean).join(', ')+' 되살릴 수 있어요.';
  if(safe){ if(!await ns.question({title,text:where,names,go:'휴지통으로',stop:true})) return; }
  // 휴지통으로 가는지 확인하지 못했으면 영영 지워질 수 있다고 알리고 한 번 더 묻는다
  else if(!await ns.question({title:'휴지통 없이 '+nas.length+'장을 지울까요?',text:'시놀로지의 이 공유 폴더는 휴지통이 꺼져 있거나 확인할 수 없어요. 지우면 되살리지 못할 수 있어요. 먼저 DSM의 제어판 > 공유 폴더 > 편집에서 휴지통을 켜는 것이 안전해요.',names:nas.map(p=>p.name),go:'그래도 지우기',stop:true})
    ||!await ns.question({title:'정말 '+l.length+'장을 지울까요?',text:'시놀로지의 사진은 되살리지 못할 수 있어요.',names,go:'네, 지울게요',stop:true,swap:true})) return;
  const i=at(l[0]), r=await each(l,'지우는 중',async p=>{ await(p.ref.pc?ask(pc.trash(p.ref.path)):ns.remove(p)); gone(p); });
  if(mine) done(true); if(nas.length) done(false); if(r.n) next(i); tell(r,l.length,safe?'휴지통으로 보냈어요':'지웠어요'); });

/* 탐색기에서 끌어다 놓기. 새 자리에 온전히 들어간 뒤에만 원본이 없어진다 */
const files=e=>[...e.dataTransfer?.types||[]].includes('Files');
const spot=e=>{ const r=e.target.closest?.('#tree .d'); return r?.drop||here(); }; // 폴더 이름 위에 놓으면 그 폴더로
let lit=null; const light=r=>{ if(lit===r) return; lit?.classList.remove('into'); lit=r; r?.classList.add('into'); };
const cover=t=>{ $('gridDrop').textContent=t; $('gridDrop').hidden=!t; if(!t) light(null); };
const ready=()=>!!pc?.take&&document.body.classList.contains('gridOn')&&!document.querySelector('dialog[open]')&&!!here();
function over(e){ if(!files(e)||!ready()) return false; const to=spot(e); e.dataTransfer.dropEffect=busy?'none':'move'; cover(busy?'하던 일이 끝난 뒤에 놓아 주세요':'놓으면 '+(to.onPc?'PC':'시놀로지')+'의 ‘'+to.name+'’ 폴더로 옮겨요'); light(e.target.closest?.('#tree .d')); return true; }
function drop(e){ if(!files(e)||!ready()) return false; const to=spot(e), items=[...e.dataTransfer.items].filter(i=>i.kind==='file'), dirs=items.filter(i=>i.webkitGetAsEntry?.()?.isDirectory).length, all=[...e.dataTransfer.files]; cover('');
  if(all.length&&all.every(f=>/\.xmp$/i.test(f.name))) return false; if(!busy) take(all.filter(f=>PHOTO.test(f.name)),all.length,dirs,to); return true; }
const take=(l,all,dirs,{onPc,dir,name})=>job(async()=>{ const other=all-l.length, skip=(dirs?'폴더는 통째로 옮기지 못해요. 안에 있는 사진을 골라 놓아 주세요.':other?'사진이 아닌 파일 '+other+'개는 그대로 두었어요.':''); if(!l.length) return say(skip||'옮길 사진이 없어요.');
  const stay=[], r=await each(l,'옮겨 오는 중',async f=>{ let n;
    if(onPc) n=await ask(pc.take(f,dir));
    else { let data; try{ data=await f.arrayBuffer(); }catch{ throw Object.assign(new Error('파일을 읽지 못했어요.'),{say:true}); } n=await ns.bring(f.name,data,dir,f.lastModified); try{ await ask(pc.toss(f)); }catch{ stay.push(f.name); } }
    came({name:n,size:f.size,time:f.lastModified/1000,ref:{path:dir+'/'+n,...(onPc?{pc:true}:{sm:true})}},dir); });
  done(onPc,dir); tell(r,l.length,'‘'+name+'’ 폴더로 옮겼어요');
  const more=[!onPc&&r.n>stay.length?'원본은 PC의 휴지통에 있어요.':'',stay.length?stay.length+'장은 시놀로지에 넣었지만 원본을 휴지통으로 보내지 못해 원래 자리에 남겨 두었어요.':'',skip].filter(Boolean); if(more.length) say($('gridDoText').textContent+' '+more.join(' ')); });

for(const b of document.querySelectorAll('[data-do]')) b.onclick=()=>b.dataset.do==='move'?move():trash();
return { draw, move, trash, over, drop, leave:()=>cover('') };
};

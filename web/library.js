// 작업 폴더 화면. 왼쪽 단추: 사진 목록, 위치, 폴더, 작업(지금 사진에 적용한 것, applied.js). 가운데에 켜 둔 폴더들과 그 아래 모든 폴더의 사진, 오른쪽에 고른 사진의 정보, 보정할 때는 아래에 사진 띠
// 촬영 정보와 별점은 photo-info.js, 검색 조건은 photo-search.js, 상세 정보와 위치는 photo-panel.js
// 고른 사진의 이동과 삭제, 탐색기에서 끌어다 놓기는 arrange.js. 이름 변경과 공유는 시놀로지 창(nas.js)이 맡고, 여기서는 그 창을 같은 폴더에서 연다
self.PhotojamLibrary=(ns,pc,app)=>{ // pc: 이 기기의 폴더. PC 앱의 photojamPC.local이나 folders-android.js
const $=id=>document.getElementById(id), body=document.body, narrow=matchMedia('(max-width:699px)'), mid=matchMedia('(max-width:1099px)'), touch=matchMedia('(pointer:coarse)');
const movie=p=>PhotojamSynology.movie(p.name), stills=l=>l.filter(p=>!movie(p)); // 포토잼이 만든 영상. 보정하거나 사람을 찾을 수 없다
const sendable=l=>l.filter(p=>!PhotojamSynology.plays(p.name)); // 내보낼 수 있는 사진. 영상과 GIF는 뺀다
const LOST=['auth','signed-out','cert'], inside=(p,d)=>p===d||p.startsWith(d+'/'), up=p=>p.slice(0,Math.max(0,p.lastIndexOf('/'))), base=p=>p.slice(p.lastIndexOf('/')+1);
// here, root, pcOn: 마지막으로 고른 폴더와 그 작업 폴더, 그것이 이 기기의 폴더인지. 보이는 사진은 marks가 정한다
let pcOn=false, root='', here='', all=[], list=[], cur=null, sel=null, target=null, from=null, many=false; const picks=new Set();
let nasOn=false; // 시놀로지 연결 정보를 넣었는지. 넣기 전에는 왼쪽에 시놀로지를 보여 주지 않는다
const roots={nas:[],pc:[]}, books=new Map(); // 작업 폴더들({dir,at}), 읽었거나 읽는 중인 작업 폴더({key,onPc,root,x,turn,busy,again,err})
const edited=new Set(), open=new Set(), onBook=[], onDrop=[]; let cull=null; // cull: 사진 고르기(cull.js)
body.classList.add('lib'); $('libBtn').hidden=false;

/* 켜고 끈 폴더. 폴더마다 켜짐과 꺼짐을 적어 두고, 적지 않은 폴더는 가장 가까운 위 폴더를 따른다 */
const marks=new Map(); try{ for(const [k,v] of JSON.parse(localStorage.getItem('photojam-shown'+photojamNS))||[]) marks.set(k,v); }catch{}
const keep=()=>{ try{ localStorage.setItem('photojam-shown'+photojamNS,JSON.stringify([...marks])); }catch{} };
const keyOf=(onPc,d)=>(onPc?'pc:':'')+d;
function shown(onPc,dir){ for(let d=dir;d;d=up(d)){ const v=marks.get(keyOf(onPc,d)); if(v!==undefined) return v; } return false; }
const under=(k,top)=>k===top||k.startsWith(top+'/'), partly=(onPc,dir)=>{ const top=keyOf(onPc,dir), v=shown(onPc,dir); for(const [k,w] of marks) if(w!==v&&under(k,top)) return true; return false; };
function mark(onPc,dir,v){ const top=keyOf(onPc,dir); for(const k of [...marks.keys()]) if(under(k,top)) marks.delete(k); if(shown(onPc,dir)!==v) marks.set(top,v); keep(); }
const group=onPc=>onPc?roots.pc:roots.nas, works=()=>[false,true].flatMap(onPc=>group(onPc).map(w=>({onPc,dir:w.dir,at:w.at}))), used=()=>works().filter(w=>shown(w.onPc,w.dir)||partly(w.onPc,w.dir));

// 작은 그림을 n(긴 변의 픽셀) 크기로 준비한다. 크면 줄이고, RAW에서 꺼낸 그림은 카메라가 적어 둔 방향(turn)으로 돌린다. m: 받은 그림의 긴 변
async function fit(blob,turn,n){ const b=await createImageBitmap(blob,{imageOrientation:turn?'none':'from-image'}), m=Math.max(b.width,b.height), q={3:2,6:1,8:3}[turn]||0, f=Math.min(1,n/m); if(!turn&&f>.8){ b.close(); return {blob,m}; }
  const w=Math.round(b.width*f), h=Math.round(b.height*f), c=document.createElement('canvas'); c.width=q%2?h:w; c.height=q%2?w:h; const x=c.getContext('2d'); x.imageSmoothingQuality='high'; x.translate(c.width/2,c.height/2); x.rotate(q*Math.PI/2); x.drawImage(b,-w/2,-h/2,w,h); b.close(); return {blob:await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88)),m}; }
// 목록의 칸에 맞는 그림의 크기. 0: 가장 작은 그림(시놀로지는 240px쯤), MID: 보통 크기의 칸, BIG: 큰 칸과 화면 맞춤
const MID=800, BIG=1600, thrifty=()=>navigator.connection?.type==='cellular'||navigator.connection?.saveData;
let poor=false; // 이 시놀로지의 중간 그림이 칸보다 작으면 큰 그림을 받아 줄인다. 이동통신으로는 화면 맞춤에서만 큰 그림을 받는다
async function thumbOf(p,n=0){
  if(movie(p)) return app.poster(p);
  const nas=!p.ref.pc, get=async s=>{ if(nas) return fit(new Blob([await ns.thumb(p.ref,s)]),0,n); const t=await pc.thumb(p.ref.path,s); if(!t) throw new Error('no thumb'); return t instanceof Blob?fit(t,0,n||540):fit(new Blob([t.data]),t.turn,n||540); };
  if(!n) return nas?new Blob([await ns.thumb(p.ref)]):(await get()).blob;
  const save=thrifty(), steps=nas?n<=MID?[...(poor&&!save?[]:['mid']),...(save?[]:[true]),undefined]:[true,'mid',undefined]:[n,...(PhotojamInfo.raw(p.name)?[]:[true]),undefined]; let best=null, err;
  for(const s of steps){ if(best&&s===undefined) break;
    try{ const r=await get(s); if(nas&&best&&s===true&&r.m>best.m) poor=true; if(!best||r.m>best.m) best=r; if(r.m>=n*.75) break; if(nas&&n>MID) break; }catch(e){ if(['network','timeout',...LOST].includes(e.nas?.code)){ if(best) break; throw e; } err=e; } }
  if(!best) throw err; return best.blob; }
const remember=()=>(pcOn?pc.at(root,here):ns.work(root,here)).catch(console.error); // 다시 켤 때 이 폴더에서 시작한다

/* 촬영 정보, 검색, 상세 정보. 휴대폰에서 시놀로지의 사진은 검색 창을 연 뒤에만 한꺼번에 읽는다(데이터를 아끼려고) */
const info=PhotojamInfo({ read:(p,at,n)=>p.ref.pc?pc.part(p.ref.path,at,n):ns.part(p.ref.path,at,n), hold:()=>body.classList.contains('wait'),
  rated:(p,n)=>app.rated?.(p,n), step:n=>{ reading(n); if(search.active()||!$('find').hidden) later(1500); }, done:()=>{ reading(0); refresh(); } });
const search=PhotojamSearch({info,changed:()=>again()});
const panel=PhotojamPanel({info,picture:p=>link(p.key),rate,open:p=>start(p),map:app.map});
let last=null; // 바로 앞에 누른 사진과 자리
let eager=!app.phone; const feed=()=>info.feed([...all].sort((a,b)=>b.time-a.time).filter(p=>eager||p.ref.pc));
function reading(n){ $('gridRead').textContent=n?'촬영 정보를 읽는 중이에요. '+n.toLocaleString()+'장 남았어요.'+(search.active()?' 읽는 대로 결과에 더해져요.':''):''; }
// 여러 장을 골랐으면 고른 사진 모두에 매긴다
function rate(p,n){ rateAll(picks.size>1&&picks.has(p.key)?picked():[p],n); }
function rateAll(l,n){ last=null; for(const p of l) info.rate(p,n); if(search.active()) refresh(); else { grid.draw(); panel.draw(); count(); } }

/* 폴더를 차례로 읽어 폴더 나무와 사진 목록을 만든다. 읽는 대로 바로 보여 준다 */
const nameOf=(onPc,d)=>onPc&&pc.label&&!d.includes('/')?pc.label(d):base(d);
const fresh=(onPc,root)=>({dirs:new Map([[root,{path:root,name:nameOf(onPc,root),kids:[],n:0}]]),photos:[],paths:new Set(),bad:0,done:false});
function put(x,p,dir){ if(x.paths.has(p.ref.path)) return; x.paths.add(p.ref.path); p.key=(p.ref.pc?'pc:':'')+p.ref.path; p.dir=dir; x.photos.push(p); for(let d=dir;x.dirs.has(d);d=up(d)) x.dirs.get(d).n++; }
const book=(onPc,dir)=>books.get(keyOf(onPc,dir));
// 아직 읽지 않은 작업 폴더를 읽는다. again: 다 읽었어도 다시 읽는다
function read(onPc,dir,again){ const k=keyOf(onPc,dir); let b=books.get(k); if(!b) books.set(k,b={key:k,onPc,root:dir,x:null,turn:0,busy:false,err:null}); if(b.busy){ b.again||=again; return; } if(b.x?.done&&!again&&!b.err) return; scan(b).catch(console.error); }
async function scan(b){
  const {onPc,root}=b, me=++b.turn, x=fresh(onPc,root), todo=[root], live=()=>me===b.turn&&books.get(b.key)===b; let stop=null, busy=0; b.busy=true; b.again=false; b.err=null; if(!b.x?.done) b.x=x; // 다시 읽을 때는 다 읽은 뒤에 바꿔 끼운다
  refresh();
  await new Promise(ok=>{ const next=()=>{
    if(!live()||stop) return busy||ok();
    while(busy<4&&todo.length){ const i=Math.max(0,todo.findIndex(d=>shown(onPc,d))), dir=todo.splice(i,1)[0]; busy++; // 켜 둔 폴더부터 읽는다
      (onPc?pc.scan(dir):ns.scan(dir)).then(r=>{ if(!live()) return;
        const d=x.dirs.get(dir); for(const f of r.folders){ const k={path:f.id,name:f.name,kids:[],n:0}; x.dirs.set(f.id,k); d.kids.push(k); todo.push(f.id); } for(const p of r.items) put(x,p,dir); if(!onPc) app.read?.(dir,r); later(); },
        e=>{ if(!e.nas&&!onPc) console.error(e); if(dir===root||[...LOST,'network','timeout'].includes(e.nas?.code)) stop??=e; else x.bad++; }).finally(()=>{ busy--; next(); }); }
    if(!busy) ok(); }; next(); });
  if(!live()) return; b.busy=false;
  if(stop){ b.err=stop; return refresh(); }
  x.done=true; if(b.again) return scan(b); b.x=x;
  // 없어진 폴더의 표시는 지운다. 보던 폴더가 없어졌으면 작업 폴더 전체를 보여 준다
  const was=shown(onPc,root)||partly(onPc,root); for(const k of [...marks.keys()]) if(under(k,b.key)&&!x.dirs.has(onPc?k.slice(3):k)) marks.delete(k); if(was&&!shown(onPc,root)&&!partly(onPc,root)) marks.set(b.key,true); keep(); if(pcOn===onPc&&b.root===rootNow()&&!x.dirs.has(here)) here=root;
  refresh(); feed(); for(const f of onBook) f(b.key+'/',stills(x.photos),x.bad>0);
}
const rootNow=()=>root;
/* 옮기거나 지운 사진을 읽어 둔 목록에 바로 반영한다. 보정값, 별점, 작은 그림은 옮긴 사진을 따라간다 */
const booksOf=onPc=>[...books.values()].filter(b=>b.onPc===!!onPc&&b.x);
function gone(p){ for(const {x} of booksOf(p.ref.pc)) if(x.paths.delete(p.ref.path)){ x.photos=x.photos.filter(q=>q.ref.path!==p.ref.path); for(let d=p.dir;x.dirs.has(d);d=up(d)) x.dirs.get(d).n--; } picks.delete(p.key); ticks.delete(p.key); cull?.gone(p.key); later(); }
function came(p,dir){ for(const b of booksOf(p.ref.pc)) if(b.x.dirs.has(dir)) put(b.x,{...p},dir); later(); }
// onPc: 옮긴 곳이 이 기기인지, left: 원본도 그대로 있는지(시놀로지와 이 기기 사이에서 복사만 된 경우). 남았으면 보정값과 별점은 양쪽에 둔다
async function moved(p,dir,onPc,left){ const a=p.key, path=dir+'/'+p.name, k=keyOf(onPc,path), u=urls.get(a), had=edited.has(a), ref=onPc===!!p.ref.pc?{...p.ref,path}:{path,...(onPc?{pc:true}:{sm:true})};
  cull?.move(a,k,left); if(!left) gone(p); info.move(a,k,left); edited.delete(k); if(had){ edited.add(k); if(!left) edited.delete(a); } if(u!==undefined&&!left){ urls.delete(a); urls.set(k,u); } if(cur===a&&!left) cur=k;
  const kept=app.moved(a,k,path,onPc,left,p.size); came({name:p.name,size:p.size,time:p.time,ref},dir); await kept; }
// 목록에 없던 폴더로 옮겼거나 읽는 도중이었으면 다시 읽는다
function done(onPc,dir){ for(const b of booksOf(onPc)) if(b.busy||dir&&inside(dir,b.root)&&!b.x.dirs.has(dir)) read(onPc,b.root,true); else for(const f of onBook) f(b.key+'/',stills(b.x.photos),b.x.bad>0); refresh(); feed(); }
const arrange=PhotojamArrange({ns,pc,grab(p){ last=null; if(!picks.has(p.key)) many?add(p):select(p); },
  // 끄는 동안 폴더 목록을 보여 준다. 보여 주려고 바꾼 것이 있으면 true이고, 다 끌면 처음대로 돌린다
  tree(on){ if(on){ was=side; if(seen()!=='folder') setSide('folder'); else was=null; const out=getComputedStyle($('lib')).display==='none'; if(out) drawTree(true); return out||was!==null; } closeTree(); if(was!==null) setSide(was); was=null; return false; },
  again(){ for(const b of booksOf(true)) read(true,b.root,true); },gone,came,moved,done,at:p=>where(p.key),targets(){ const l=picked(), p=chosen(); return l.length?l:p?[p]:[]; },
  here:()=>root?{onPc:pcOn,dir:here,name:book(pcOn,root)?.x?.dirs.get(here)?.name||nameOf(pcOn,here)}:null,
  // 하던 자리의 다음 사진을 고른다. 못 옮긴 사진이 있으면 고른 채로 둔다
  next(i){ refresh(); if(!body.classList.contains('gridOn')) return after(); if(picks.size){ if(!picks.has(sel)) focusOn(picked()[0]); return; } many=false; const p=list[Math.min(Math.max(i,0),list.length-1)]; if(p&&!touch.matches) select(p); else { sel=null; unselect(); panel.show(null); count(); } }});
// 고른 사진(l)을 휴지통으로. l이 없으면 사진 목록에서는 고른 사진들, 보정 화면에서는 사진 띠에서 고른 사진들이나 지금 연 사진
let heir=null; // 보정 화면에서 지금 연 사진을 지울 때 {was: 그 사진, to: 이어서 열 사진}
function trash(l){ const g=body.classList.contains('gridOn'), i=where(); heir=null; if(g) l??=picked().length?picked():[chosen()].filter(Boolean); else { l??=ticking&&ticks.size?ticked():i<0?[]:[list[i]];
    if(i>=0&&l.some(p=>p.key===cur)){ const off=new Set(l.map(p=>p.key)), ok=p=>!off.has(p.key)&&!PhotojamSynology.plays(p.name); heir={was:cur,to:list.slice(i+1).find(ok)||list.slice(0,i).reverse().find(ok)||null}; } }
  if(l.length) arrange.trash(l); }
// 보정 화면에서 지운 뒤. 지금 연 사진이 없어졌으면 다음 사진을 열고, 남은 사진이 없으면 목록으로 간다
function after(){ const h=heir; heir=null; if(ticking) strip(ticked().length>0); if(!h||h.was!==cur||all.some(p=>p.key===cur)) return; h.to?start(h.to):show(true); }
function fail(b){ const e=b?.err, login=LOST.includes(e?.nas?.code); $('gridMsg').replaceChildren(!e?'':(used().length>1?nameOf(b.onPc,b.root)+': ':'')+(e.nas||e.say?e.message:'작업 폴더를 읽지 못했어요. 폴더가 있는지, 드라이브가 연결되어 있는지 확인해 주세요.'));
  if(e){ const t=document.createElement('button'); t.type='button'; t.textContent=login?'다시 연결':e.again||'다시 시도'; t.onclick=()=>login?ns.open(b.root).catch(e=>{ $('gridMsg').textContent=e.message; }):read(b.onPc,b.root,true); $('gridMsg').append(t); } }
let was=null, laterT=0; const later=(ms=300)=>{ laterT||=setTimeout(refresh,ms); };
const byName=(a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true});
const day=(a,b)=>{ const x=info.day(a), y=info.day(b); return x<y?-1:x>y?1:0; };
const SORT={new:(a,b)=>day(b,a)||byName(b,a),old:(a,b)=>day(a,b)||byName(a,b),name:byName,star:(a,b)=>info.stars(b)-info.stars(a)||day(b,a)||byName(b,a)};
function refresh(){ clearTimeout(laterT); laterT=0; const at=looking?where(looking):-1; body.classList.toggle('works',works().length>0);
  const use=used().map(w=>book(w.onPc,w.dir)).filter(b=>b?.x), seen=new Set(), see=new Map(); let bad=0, wait=used().some(w=>book(w.onPc,w.dir)?.busy&&!book(w.onPc,w.dir).x?.done);
  all=[]; for(const b of use){ bad+=b.x.bad; for(const p of b.x.photos){ const k=keyOf(b.onPc,p.dir); let v=see.get(k); if(v===undefined) see.set(k,v=shown(b.onPc,p.dir)); if(v&&!seen.has(p.key)){ seen.add(p.key); all.push(p); } } }
  cull?.plan(stills(all)); const sift=search.active(), some=sift||!!cull?.filtering; list=(sift?all.filter(search.test):all.slice()).filter(p=>!cull||cull.test(p)).sort(SORT[$('gridSort').value]); if(cull) list=cull.arrange(list);
  const on=[...marks].filter(([k,v])=>v&&works().some(w=>under(k,keyOf(w.onPc,w.dir))||under(keyOf(w.onPc,w.dir),k))), one=on.length===1&&on[0][0], path=one&&one.replace(/^pc:/,''), onPc=!!one&&one.startsWith('pc:');
  $('gridTitle').textContent=one?use.map(b=>b.x.dirs.get(path)).find(Boolean)?.name||nameOf(onPc,path):on.length?'폴더 '+on.length+'개':'켜 둔 폴더가 없어요'; $('gridTitle').title=on.map(([k])=>k.replace(/^pc:/,'')).join('\n');
  $('gridInfo').textContent=(!on.length?(works().length?'왼쪽 폴더 목록에서 볼 폴더를 켜 주세요':''):some?'찾은 사진 '+list.length.toLocaleString()+'장 (전체 '+all.length.toLocaleString()+'장)':(wait&&!list.length?'':list.length.toLocaleString()+'장'+(cull?.hidden?' (묶음을 접어 '+cull.hidden.toLocaleString()+'장은 숨겼어요)':''))+(wait?' 폴더를 읽는 중이에요':!list.length?' 이 폴더에는 사진이 없어요':''))+(bad?' (열 수 없는 폴더 '+bad+'개)':'');
  fail(used().map(w=>book(w.onPc,w.dir)).find(b=>b?.err)); $('gridTidy').hidden=!root||pcOn&&!pc.show; $('gridTidy').textContent=pcOn?'탐색기에서 열기':'정리'; $('gridTidy').title=(pcOn?'':'이름 변경, 공유: ')+here;
  if(picks.size>1||many&&picks.size){ const now=new Set(list.map(p=>p.key)); for(const k of [...picks]) if(!now.has(k)) picks.delete(k); if(many&&!picks.size){ many=false; sel=null; } if(picks.size&&!picks.has(sel)) sel=[...picks].pop(); } // 여러 장을 골랐을 때 안 보이게 된 사진은 고른 것에서 뺀다
  $('gridFilm').hidden=list.length<2; if(body.classList.contains('gridOn')) unseen(); search.draw(all); tree(); grid.draw(); film.draw(); panel.show(chosen()); count();
  const n=where(); if(n>=0&&!body.classList.contains('filmOn')) body.classList.add('filmOn'); if(n>=0&&chase===cur) film.reveal(n); // 폴더를 읽기 전에 연 사진도 읽는 대로 아래에 사진 띠를 보여 준다
  const i=at<0?-1:where(looking); if(i>=0&&i!==at) grid.reveal(i); } // 화면 맞춤에서는 순서나 장수가 바뀌어도 보던 사진을 그대로 보여 준다
const again=()=>{ refresh(); if(!looking||where(looking)<0) $('grid').scrollTop=0; }; // 조건이나 순서를 바꾼 뒤. 크게 보던 사진이 없으면 처음부터 보여 준다

/* 작업 폴더들과, 지금 보는 작업 폴더의 폴더 나무 */
const button=(cls,text,k,go)=>{ const b=document.createElement('button'); b.type='button'; b.className=cls; b.textContent=text; b.dataset.k=k; b.onclick=go; return b; };
let held=false; $('tree').addEventListener('pointerdown',()=>{ held=true; }); for(const e of ['pointerup','pointercancel']) addEventListener(e,()=>{ held=false; },true); // 누르는 동안 단추를 갈아 끼우지 않는다
// 시놀로지 폴더의 우클릭 메뉴. 휴대폰에서는 길게 누르면 나온다
function folderMenu(e,o){ const go=f=>()=>f().then(()=>setup(),oops); app.folderMenu(e,o.name,[['외부 공유',go(()=>ns.shareFolder(o.path,o.name))],['공유 목록',go(()=>ns.shares())]]); }
function tree(){
  if(held) return later();
  const t=$('tree'), focus=t.contains(document.activeElement)?document.activeElement.dataset.k:null, top=t.scrollTop, out=[];
  const row=o=>{ const r=document.createElement('div'), a=button('tw','›','>'+o.k,o.fold), c=document.createElement('input'), b=button('nm','',o.k,o.go), n=document.createElement('span'), s=document.createElement('small');
    r.className='d'+(o.now?' on':''); r.drop={onPc:o.onPc,dir:o.path,name:o.name}; r.style.paddingLeft=o.depth*14+'px'; if(o.fold){ a.setAttribute('aria-expanded',o.on); a.setAttribute('aria-label',o.name+' 폴더 '+(o.on?'접기':'펼치기')); } else a.style.visibility='hidden';
    c.type='checkbox'; c.dataset.k='#'+o.k; c.checked=shown(o.onPc,o.path); c.indeterminate=partly(o.onPc,o.path); c.title='이 폴더의 사진 '+(c.checked?'숨기기':'보이기'); c.setAttribute('aria-label',o.name+' 폴더의 사진 보이기'); c.onchange=()=>toggle(o.onPc,o.root,o.path,c.checked);
    n.textContent=o.name; s.textContent=o.n||''; b.title=o.path; b.append(n,s); if(o.now) b.setAttribute('aria-current','true'); b.ondblclick=()=>o.fold?.(); r.append(a,c,b); if(!o.onPc){ hold(r,(x,y)=>folderMenu({clientX:x,clientY:y,target:r},o)); r.addEventListener('contextmenu',e=>{ if(e.pointerType==='touch'||r.held) return; e.preventDefault(); folderMenu(e,o); }); r.addEventListener('click',e=>{ if(r.held){ r.held=false; e.preventDefault(); e.stopPropagation(); } },true); } out.push(r); return r; };
  const node=(w,d,depth,name)=>{ const k=keyOf(w.onPc,d.path), on=open.has(k); const r=row({k,onPc:w.onPc,root:w.dir,path:d.path,name:name||d.name,n:d.n,depth,on,now:w.onPc===pcOn&&d.path===here&&w.dir===root,go:()=>only(w.onPc,w.dir,d.path),fold:d.kids.length?()=>{ on?open.delete(k):open.add(k); tree(); }:null}); return [r,()=>on&&d.kids.sort(byName).forEach(k=>node(w,k,depth+1)[1]())]; };
  for(const onPc of [...(nasOn?[false]:[]),...(pc?[true]:[])]){ const place=onPc?pc.name:'시놀로지', h=document.createElement('div'), b=document.createElement('b'), add=button('','+ 추가','+'+onPc,()=>addRoot(onPc)); h.className='gh'; b.textContent=place; add.id=onPc?'addPc':'addNas'; add.setAttribute('aria-label',place+' 폴더 추가'); h.append(b,add); out.push(h);
    const l=group(onPc), names=l.map(w=>nameOf(onPc,w.dir));
    l.forEach((v,i)=>{ const w={onPc,dir:v.dir}, name=names.indexOf(names[i])!==names.lastIndexOf(names[i])?names[i]+' ('+(base(up(w.dir))||'/')+')':names[i], x=book(onPc,w.dir)?.x; // 이름이 같은 작업 폴더는 위 폴더 이름까지 보여 준다
      const [r,kids]=x?node(w,x.dirs.get(w.dir),0,name):[row({k:keyOf(onPc,w.dir),onPc,root:w.dir,path:w.dir,name,depth:0,on:false,go:()=>only(onPc,w.dir,w.dir),fold:()=>{ open.add(keyOf(onPc,w.dir)); read(onPc,w.dir); }}),()=>{}];
      const d=button('rm','×','-'+keyOf(onPc,w.dir),()=>askDrop(onPc,w.dir,name)); d.title='목록에서 빼기'; d.setAttribute('aria-label',name+' 폴더를 목록에서 빼기'); r.append(d); kids(); }); }
  t.replaceChildren(...out); t.scrollTop=top; if(focus) [...t.querySelectorAll('[data-k]')].find(b=>b.dataset.k===focus)?.focus({preventScroll:true});
}
const reach=(onPc,root,dir)=>{ for(let d=dir;inside(d,root);d=up(d)) open.add(keyOf(onPc,d)); };
const settle=(onPc,r,dir)=>{ pcOn=onPc; root=r; here=dir; const w=group(onPc).find(w=>w.dir===r); if(w) w.at=dir; if(!onPc) pc?.on(false).catch(console.error); remember(); };
// 다른 작업 폴더로 갈 때는 하위 폴더를 바로 고를 수 있게 밀려 나온 폴더창을 그대로 둔다(stay). 이름을 누르면 그 폴더만, 네모를 누르면 다른 폴더와 함께 켜고 끈다
function only(onPc,r,dir){ const stay=dir===r&&(onPc!==pcOn||r!==root)&&body.classList.contains('treeOn'); marks.clear(); mark(onPc,dir,true); settle(onPc,r,dir); reach(onPc,r,dir); $('grid').scrollTop=0; looking=null; $('film').scrollLeft=0; closeTree(); read(onPc,r); show(true); if(stay) drawTree(true); refresh(); feed(); }
function toggle(onPc,r,dir,v){ mark(onPc,dir,v); if(v){ settle(onPc,r,dir); read(onPc,r); }
  else if(!shown(pcOn,here)){ const w=used()[0]; if(w){ const k=[...marks].find(([k,v])=>v&&under(k,keyOf(w.onPc,w.dir)))?.[0]; settle(w.onPc,w.dir,k?k.slice(w.onPc?3:0):w.dir); } }
  refresh(); feed(); }

/* 왼쪽 칸: 폴더나 위치나 작업. 넓은 화면에서는 늘 보이고 다시 누르면 접히며, 좁은 화면에서는 옆에서 밀려 나온다 */
const drawer=()=>narrow.matches||mid.matches&&!body.classList.contains('gridOn');
let side='folder'; try{ side=localStorage.getItem('photojam-side')??'folder'; }catch{}
const seen=()=>side==='work'&&body.classList.contains('gridOn')?'folder':side; // 작업은 보정 화면에만 있어서, 사진 목록에서는 그 자리에 폴더를 보여 준다
function setSide(s){ side=s; try{ localStorage.setItem('photojam-side',s); }catch{} rail(); }
function rail(){ const g=body.classList.contains('gridOn'), t=body.classList.contains('treeOn'), s=body.dataset.side=seen(), lit={grid:g&&!t,place:s==='place'&&(t||!drawer()),folder:s==='folder'&&(t||!drawer()),work:!g&&!t&&(drawer()?body.classList.contains('appliedOn'):s==='work')}; for(const b of $('rail').children){ b.classList.toggle('on',!!lit[b.dataset.r]); b.setAttribute('aria-pressed',!!lit[b.dataset.r]); } }
const drawTree=on=>{ body.classList.toggle('treeOn',on); rail(); };
const closeTree=()=>{ const on=body.classList.contains('treeOn'); drawTree(false); return on; };
for(const b of $('rail').children) b.onclick=()=>{ const r=b.dataset.r; if(r==='grid'){ closeTree(); if(!works().length){ setSide('folder'); if(drawer()) drawTree(true); } return show(true); }
  if(r==='work') return work();
  if(!drawer()) return setSide(seen()===r?'':r); const same=side===r&&body.classList.contains('treeOn'); setSide(r); drawTree(!same); };
// 사진 목록에서 누르면 고른 사진의 보정 화면으로 가서 보여 준다. 넓은 화면에서는 폴더창 자리에 나오고, 좁은 화면에서는 사진 위에 뜬다
function work(){ const g=body.classList.contains('gridOn'), t=body.classList.contains('treeOn'), p=g&&sel!==cur&&(many||!narrow.matches||!body.classList.contains('infoOff'))&&chosen(); /* 휴대폰에서 정보를 닫으면 고른 표시도 없다 */ if(p) start(p); else if(g) show(false); closeTree();
  if(drawer()) return app.work(g||t||!body.classList.contains('appliedOn')); app.work(false); setSide(!g&&side==='work'?'':'work'); }
$('treeBtn').onclick=()=>{ if(!side||side==='work'||narrow.matches) setSide('folder'); drawTree(!body.classList.contains('treeOn')); };
$('lib').onclick=e=>{ if(e.target===$('lib')) closeTree(); }; mid.addEventListener('change',rail); narrow.addEventListener('change',()=>{ rail(); grid.draw(); });

/* 작은 그림: 화면에 보이는 것만 몇 장씩 받고, 받은 것은 얼마 동안 갖고 있는다 */
const urls=new Map(), KEEP=1200, ROOM=150e6, link=k=>urls.get(k)?.u||''; let loading=0; const wait=new Map(); // urls: 사진 → {u: 그림의 주소, n: 어느 크기의 칸까지 쓸 수 있는지, size}
// 더 선명한 그림으로 바꿀 때 깜빡이지 않게, 다 읽은 뒤에 갈아 끼운다
const paintThumb=(b,u)=>{ const s=b.querySelector('span'); if(!u){ s.next=null; return s.replaceChildren(); } const i=s.next=new Image(), put=()=>{ if(s.next===i&&i.parentNode!==s) s.replaceChildren(i); }; i.alt=''; i.draggable=false; i.src=u; if(s.firstChild) i.decode().then(put,put); else put(); };
const need=p=>Math.max(grid.need(p),film.need(p),low.need(p)); // 지금 보이는 칸에 필요한 크기. 보이지 않으면 -1
function want(b,p,n){ const x=urls.get(p.key); if(x){ urls.delete(p.key); urls.set(p.key,x); paintThumb(b,x.u); if(x.n>=n) return; } wait.set(p.key,p); queueMicrotask(pump); } // 칸이 다 놓인 뒤에 받는다
function pump(){ while(loading<5&&wait.size){ const [k,p]=wait.has(looking)?[looking,wait.get(looking)]:[...wait].pop(); wait.delete(k); const n=need(p); if(n<0) continue; loading++;
    (async()=>{ const mine=edited.has(k)&&await app.picture(k,p); let b=null; try{ b=mine||await thumbOf(p,n); }catch(e){ if(['network','timeout',...LOST].includes(e.nas?.code)) return; }
      const old=urls.get(k), at=mine?Infinity:n; if(old&&!mine&&old.n>=n) return; if(old&&!b){ old.n=at; return; } if(old?.u) URL.revokeObjectURL(old.u);
      const u=b?URL.createObjectURL(b):''; urls.delete(k); urls.set(k,{u,n:at,size:b?.size||0}); for(const x of [grid,film,low]) x.thumb(k,u); if(k===sel) panel.draw();
      let sum=0; for(const x of urls.values()) sum+=x.size; for(const [q,x] of urls){ if(q===k||urls.size<=KEEP&&sum<=ROOM) break; urls.delete(q); sum-=x.size; if(x.u) URL.revokeObjectURL(x.u); } })().finally(()=>{ loading--; pump(); }); } }

/* 사진의 크기: 작게 보기, 보통 크기, 크게 보기, 좀 더 크게, 화면 맞춤(한 장을 화면에 꽉 차게, 자르지 않고) */
let looking, followed=''; // 화면 맞춤에서 지금 크게 보이는 사진, 사진 띠가 따라간 자리
let view='mid'; try{ view=localStorage.getItem('photojam-view')||view; }catch{} const LEAST={small:[64,110],mid:[105,190],big:[150,260],huge:[250,400]}; if(view!=='fit'&&!LEAST[view]) view='mid'; // LEAST: 칸의 가장 좁은 너비(휴대폰, 넓은 화면)
function lookAt(){ $('grid').classList.toggle('small',view==='small'); $('grid').classList.toggle('fit',view==='fit'); for(const b of $('gridSize').children) b.setAttribute('aria-pressed',b.dataset.v===view); }
// 고른 사진이 보이고 있었으면 그 사진이, 아니면 맨 위에 보이던 사진이 계속 보이게 한다
for(const b of $('gridSize').children) b.onclick=()=>{ if(view===b.dataset.v) return; const i=where(sel), at=grid.shows(i)?i:grid.top(); view=b.dataset.v; try{ localStorage.setItem('photojam-view',view); }catch{} lookAt(); grid.reveal(at,true); };
lookAt();

/* 사진이 수만 장이어도 느려지지 않게 보이는 칸만 만든다. row: 한 줄짜리 사진 띠, film: 그중 보정 화면의 띠 */
function photos(host,row,film){
  const pad=document.createElement('div'), live=new Map(); let q=false, geo={}; host.append(pad);
  const jump=y=>{ host.style.scrollSnapType='none'; host.scrollTop=y; }; // 화면 맞춤에서 아직 만들지 않은 칸으로 갈 때, 가까운 칸으로 끌려가지 않게 한다. 칸을 놓은 뒤에 되돌린다
  const tile=p=>{ const b=document.createElement('button'), s=document.createElement('span'), n=document.createElement('b'), k=document.createElement('i'); b.type='button'; b.title=p.ref.path+(p.size?' ('+(p.size/1048576).toFixed(1)+'MB)':''); n.textContent=p.name; k.textContent=PhotojamInfo.kind(p.name); k.className=PhotojamInfo.raw(p.name)?'raw':''; b.append(s,n,k);
    if(!row){ const e=document.createElement('em'); e.setAttribute('aria-hidden','true'); for(let i=1;i<=5;i++){ const s=document.createElement('s'); s.textContent='★'; s.dataset.v=i; e.append(s); } b.append(e); }
    mark(b,p); b.onclick=e=>film?pressFilm(p,e):row?pressLow(p,e):press(p,e); hold(b,film?()=>{ if(!ticks.has(p.key)) tick(p); }:()=>holdGrid(p)); if(!film) arrange.drag(b,p); b.addEventListener('contextmenu',e=>rightClick(e,p,film)); pad.append(b); return b; };
  // 사진 고르기의 표시: 고름과 버림은 사진 띠에도, 묶음과 추천은 목록에만 보인다. 바뀌었으면 true
  const dress=(b,p)=>{ const c=cull?.mark(p), sig=c?.sig||''; if((b.dataset.c||'')===sig) return false; b.dataset.c=sig; b.classList.toggle('yes',c?.flag>0); b.classList.toggle('no',c?.flag<0); if(row) return true;
    b.classList.toggle('alt',!!c?.at?.tone); for(const x of b.querySelectorAll('.cu,.band')) x.remove(); if(!c) return true; const u=document.createElement('u'), add=(cls,t,to=u)=>{ const x=document.createElement('u'); x.className=cls; x.textContent=t; to.append(x); return x; }; u.className='cu'; if(c.at) b.insertBefore(add('band'+(c.at.end?' end':''),''),b.lastChild);
    if(c.run){ const x=add('run'+(c.at.shut?' shut':''),c.run); x.title=c.title; x.onclick=e=>{ e.stopPropagation(); if(b.held){ b.held=false; return; } last=null; fold(p); }; x.ondblclick=e=>e.stopPropagation(); } for(const [k,t] of c.labels) add(k,t); b.insertBefore(u,b.lastChild); return true; };
  const mark=(b,p)=>{ const fresh=dress(b,p), told=cull?.mark(p)?.text, me=p.key===(film?cur:sel), n=info.stars(p), on=film?ticking&&ticks.has(p.key):(many||picks.size>1)&&picks.has(p.key); b.classList.toggle('pick',on); b.classList.toggle('cur',me); b.classList.toggle('ed',edited.has(p.key)); b.classList.toggle('see',row&&!film&&p.key===looking); if(me) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current');
    if(row) b.setAttribute('aria-label',p.name+(told?', '+told:'')+(on?', 선택함':'')); else if(fresh||b.dataset.n!==String(n)||b.dataset.on!==String(on)){ b.dataset.n=n; b.dataset.on=on; b.setAttribute('aria-label',p.name+(n?', 별 '+n+'개':'')+(told?', '+told:'')+(on?', 선택함':'')); for(const s of b.lastChild.children) s.classList.toggle('on',s.dataset.v<=n); } };
  function draw(){ q=false;
    // 사진 띠의 스크롤 막대는 막대가 없을 때의 칸 크기로 미리 정한다. 저절로 나오게 두면 막대가 나와 칸이 작아지고, 작아져서 막대가 사라지고, 다시 커지기를 되풀이해 사진이 겹쳐 보인다
    if(row&&host.clientWidth) host.style.overflowX=list.length*(host.offsetHeight-host.clientTop-6)-6>host.clientWidth-16?'scroll':'hidden'; // 칸은 높이-12, 사이는 6, 양옆 여백은 8씩
    const W=host.clientWidth, H=host.clientHeight; if(!W||!H) return;
    const fit=!row&&view==='fit', tiny=!row&&view==='small'; let cols, w, h, gap=row?6:tiny?4:fit?20:10, step, from, to;
    if(row){ h=H-12; w=h; step=w+gap; pad.style.width=Math.max(0,list.length*step-gap)+'px'; from=Math.floor(host.scrollLeft/step)-3; to=Math.ceil((host.scrollLeft+W)/step)+3; }
    else { // 크게 보기부터는 바로 앞 크기보다 한 줄에 적어도 한 장 적게 놓는다
      const inner=W-(narrow.matches?16:32); cols=1; if(!fit) for(const v in LEAST){ const n=Math.floor((inner+gap)/(LEAST[v][narrow.matches?0:1]+gap)); cols=Math.max(1,v==='small'||v==='mid'?n:Math.min(n,cols-1)); if(v===view) break; }
      w=(inner-gap*(cols-1))/cols; h=fit?Math.max(80,H-(narrow.matches?8:19)):Math.round(w*2/3); step=h+gap; pad.style.height=Math.max(0,Math.ceil(list.length/cols)*step)+'px';
      if(geo.step&&(geo.step!==step||geo.cols!==cols)){ const r=host.scrollTop/geo.step, i=Math.floor(r+(fit?.5:.01)); jump((Math.floor(i*geo.cols/cols)+(fit?0:Math.max(0,r-i)))*step); } // 칸의 크기가 바뀌어도 보던 사진을 그대로 보여 준다
      from=(Math.floor(host.scrollTop/step)-2)*cols; to=(Math.ceil((host.scrollTop+H)/step)+2)*cols; }
    geo={cols,step}; const px=(fit?Math.max(w,h):w)*(devicePixelRatio||1), n=row||px<=(tiny?280:200)?0:px<=640||!fit&&thrifty()?MID:BIG, now=new Map(); for(let i=Math.max(0,from);i<Math.min(list.length,to);i++) now.set(list[i],i);
    // 폴더를 다시 읽으면 같은 사진도 새 것으로 온다. 칸을 그대로 이어 써서, 그 사이에 누르고 있던 것이 사라지지 않게 한다
    const old=new Map(); for(const [p,b] of live) if(!now.has(p)){ live.delete(p); old.set(p.key,[p,b]); }
    if(old.size) for(const p of now.keys()){ const o=!live.has(p)&&old.get(p.key); if(o&&o[0].size===p.size&&o[0].time===p.time){ old.delete(p.key); o[1].n=undefined; live.set(p,o[1]); } } for(const [,b] of old.values()) b.remove();
    for(const [p,i] of now){ let b=live.get(p); if(!b) live.set(p,b=tile(p)); else mark(b,p); if(b.n===undefined||n>b.n) want(b,p,n); b.n=n; b.style.width=w+'px'; b.style.height=h+'px'; b.style.transform=row?`translateX(${i*step}px)`:`translate(${(i%cols)*(w+gap)}px,${Math.floor(i/cols)*step}px)`; } host.style.scrollSnapType=''; if(!row) follow(); }
  const soon=()=>{ if(!q){ q=true; requestAnimationFrame(draw); } };
  host.addEventListener('scroll',soon,{passive:true}); new ResizeObserver(soon).observe(host);
  if(row) host.addEventListener('wheel',e=>{ if(!e.deltaX&&e.deltaY){ e.preventDefault(); host.scrollLeft+=e.deltaY*(e.deltaMode?30:1); } },{passive:false});
  // 화면 맞춤에서는 휠 한 칸에 한 장씩 넘긴다. 그대로 두면 조금 밀렸다가 제자리로 돌아간다. 터치패드의 이어지는 작은 움직임은 한 번으로 친다
  else { let at=0, last=0, sum=0; host.addEventListener('wheel',e=>{ if(view!=='fit'||e.ctrlKey||!e.deltaY||!geo.step) return; e.preventDefault(); const d=e.deltaY*(e.deltaMode===1?33:e.deltaMode?800:1), t=e.timeStamp, rest=t-last>120; last=t; if(rest) sum=0; if(t-at<(Math.abs(d)>=100?200:rest?0:900)) return; sum+=d; if(Math.abs(sum)<40) return;
    const i=Math.min(list.length-1,Math.max(0,Math.round(host.scrollTop/geo.step)+Math.sign(sum))); sum=0; at=t; host.scrollTo({top:i*geo.step,behavior:'smooth'}); },{passive:false}); }
  return { draw:soon, cols:()=>geo.cols||1, need:p=>live.get(p)?.n??-1, top:()=>geo.step?Math.max(0,Math.round(host.scrollTop/geo.step))*geo.cols:0, shows(i){ const y=Math.floor(i/geo.cols)*geo.step; return i>=0&&y+geo.step>host.scrollTop&&y<host.scrollTop+host.clientHeight; }, thumb(k,u){ for(const [p,b] of live) if(p.key===k) paintThumb(b,u); },
    reveal(i,mid){ draw(); if(i<0||!geo.step) return; if(row) host.scrollLeft=i*geo.step-(host.clientWidth-geo.step)/2; else { const y=Math.floor(i/geo.cols)*geo.step; if(view==='fit') jump(y); else if(mid||y<host.scrollTop||y+geo.step>host.scrollTop+host.clientHeight) jump(y-(host.clientHeight-geo.step)/2); } draw(); } };
}
const grid=photos($('grid'),false), film=photos($('film'),true,true), low=photos($('gridFilm'),true), where=(k=cur)=>list.findIndex(p=>p.key===k);
const chosen=()=>{ const k=body.classList.contains('gridOn')?sel:cur; return k?all.find(p=>p.key===k)||null:null; };
let openT=0;
let chase=null; for(const e of ['wheel','pointerdown']) $('film').addEventListener(e,()=>{ chase=null; },{passive:true}); // 밖에서 연 사진. 폴더를 읽는 동안 사진 띠가 이 사진을 따라간다. 띠를 직접 움직이면 그만둔다
/* 여러 장 고르기. picks: 고른 사진들, sel: 그 가운데 정보를 보여 주는 사진, from: 범위 선택을 시작한 사진 */
const picked=()=>list.filter(p=>picks.has(p.key));
function count(){ arrange.draw(); const f=chosen()&&cull?.flag(chosen()); for(const b of $('infoFlag').children) if(+b.dataset.flag) b.setAttribute('aria-pressed',f===+b.dataset.flag); const n=picks.size; $('gridPick').hidden=n<2&&!many; $('pickInfo').textContent=n+'장 선택함'; const l=n&&!$('gridPick').hidden?picked():[]; $('pickMake').disabled=stills(l).length<2; $('pickSave').disabled=!sendable(l).length; $('infoSave').hidden=!sendable(n?picked():[chosen()].filter(Boolean)).length; const s=l.reduce((m,p)=>Math.min(m,info.stars(p)),l.length?5:0); for(const b of $('pickStars').children) b.classList.toggle('on',b.dataset.v<=s); $('infoMany').hidden=n<2; $('infoMany').textContent=n<2?'':n+'장 선택함. 별점, 내보내기, 이동, 삭제는 모두에 적용돼요.'; }
// 아무것도 고르지 않은 처음 상태로 돌린다. 테두리와 상세 정보도 남기지 않는다
function none(){ many=false; picks.clear(); sel=from=last=null; if(narrow.matches||touch.matches) unselect(); panel.show(null); grid.draw(); count(); return true; }
// 묶음을 접어서 안 보이게 됐으면 그 묶음에서 보이는 사진을 고른다
// 검색하거나 폴더를 꺼서 고른 사진이 목록에서 빠졌으면 고르지 않은 것으로 한다. 안 보이는 사진을 지우거나 내보내지 않게 한다
function unseen(){ const p=sel&&where(sel)<0&&all.find(p=>p.key===sel); if(!p) return; const q=!many&&picks.size<2&&list.find(cull?.front(p)||(()=>false)); if(q){ sel=from=q.key; picks.clear(); picks.add(sel); last=null; return; } many=false; picks.clear(); sel=from=last=null; if(narrow.matches||mid.matches||touch.matches) unselect(); count(); }
function focusOn(p){ if(p) select(p,true); else { sel=null; panel.show(null); grid.draw(); count(); } }
// 하나 더하거나 뺀다
function add(p){ if(!many&&!picks.size&&sel) picks.add(sel); if(picks.delete(p.key)){ if(many&&!picks.size) return none(); from=p.key; const k=picks.has(sel)?sel:[...picks].pop(); return focusOn(list.find(q=>q.key===k)); } picks.add(p.key); from=p.key; focusOn(p); }
// from부터 p까지. more: 이미 고른 것에 더한다
function range(p,more){ let a=where(from); if(a<0) a=where(sel); const b=where(p.key); if(a<0) a=b; from=list[a].key; if(!more) picks.clear(); for(let i=Math.min(a,b);i<=Math.max(a,b);i++) picks.add(list[i].key); focusOn(p); }
function everything(){ if(!list.length) return; for(const p of list) picks.add(p.key); focusOn(list.find(p=>p.key===sel)||list[0]); }
function onlyOne(){ if(picks.size<2&&!many) return false; many=false; picks.clear(); if(sel) picks.add(sel); grid.draw(); count(); return true; }
// 손가락으로는 길게 눌러 여러 장 고르기를 시작하고, 그 뒤로는 누를 때마다 더하거나 뺀다
function hold(b,go){ let t=0, x=0, y=0; const stop=()=>{ clearTimeout(t); t=0; };
  b.addEventListener('pointerdown',e=>{ b.held=false; if(e.pointerType==='mouse'||!e.isPrimary) return stop(); x=e.clientX; y=e.clientY; stop(); t=setTimeout(()=>{ b.held=true; last=null; go(x,y); navigator.vibrate?.(15); },450); });
  b.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-x,e.clientY-y)>10) stop(); }); for(const n of ['pointerup','pointercancel','pointerleave']) b.addEventListener(n,stop);
  b.addEventListener('contextmenu',e=>{ if(t||b.held) e.preventDefault(); }); }
// 우클릭: 고른 사진 위면 고른 사진 모두에, 고르지 않은 사진 위면 그 사진만 골라 메뉴를 연다. 손가락으로 길게 누르기는 여러 장 고르기에 쓴다
function rightClick(e,p,row){ if(e.pointerType==='touch'||e.currentTarget.held) return; e.preventDefault(); last=null; const one={list:sendable([p]),skip:0,cur:null,all:[p]};
  if(row) return app.menu(e,ticking&&ticks.has(p.key)?targets():one); if(!picks.has(p.key)) many?add(p):select(p); app.menu(e,targets()); }
const holdGrid=p=>{ if(!many){ many=true; picks.clear(); sel=null; unselect(); } if(!picks.has(p.key)) add(p); };
for(let i=1;i<=5;i++){ const b=button('','★','p'+i,()=>{ const l=picked(); if(l.length) rateAll(l,l.every(p=>info.stars(p)===i)?0:i); }); b.dataset.v=i; b.title=b.ariaLabel='고른 사진에 별 '+i+'개'; $('pickStars').append(b); }
$('pickAll').onclick=everything; $('pickNone').onclick=none; $('pickSync').onclick=()=>app.sync(stills(picked()),true); $('pickSave').onclick=$('infoSave').onclick=$('stripSave').onclick=()=>app.save(); $('pickMake').onclick=()=>app.make(stills(picked()),p=>info.day(p));
/* 보정 화면 아래의 사진 띠. 누르면 그 사진으로 넘어가고, "선택"을 누르거나 길게 누르면 여러 장을 골라 보정을 붙여넣는다 */
const ticks=new Set(); let ticking=false, tickFrom=null; const ticked=()=>list.filter(p=>ticks.has(p.key));
function strip(on=ticking){ if(!on){ ticks.clear(); tickFrom=null; } ticking=on; const n=ticked().length; body.classList.toggle('stripOn',on); $('stripPick').hidden=!on; $('stripBtn').textContent=on?'취소':'선택'; $('stripBtn').setAttribute('aria-pressed',on); $('stripBtn').title=on?'고르기 끝내기':'여러 장 골라 보정 붙여넣기, 내보내기'; $('stripInfo').textContent=n?n+'장 선택함':'사진을 눌러 골라 주세요'; $('stripSync').disabled=$('stripNone').disabled=!n; $('stripSave').disabled=!sendable(ticked()).length; film.draw(); }
function tick(p,range){ const a=range?where(tickFrom||cur):-1, b=where(p.key); if(a>=0) for(let i=Math.min(a,b);i<=Math.max(a,b);i++){ if(list[i].key!==cur||i===b) ticks.add(list[i].key); } else if(!ticks.delete(p.key)) ticks.add(p.key); tickFrom=p.key; strip(true); }
function pressFilm(p,e){ if(e.currentTarget.held){ e.currentTarget.held=false; return; } if(ticking||e.ctrlKey||e.metaKey||e.shiftKey) return tick(p,e.shiftKey); start(p); }
$('stripBtn').onclick=()=>strip(!ticking); $('stripAll').onclick=()=>{ for(const p of list) if(p.key!==cur) ticks.add(p.key); strip(true); }; $('stripNone').onclick=()=>{ ticks.clear(); tickFrom=null; strip(true); }; $('stripSync').onclick=()=>app.sync(stills(ticked()),false);
// 휴대폰에서는 보정 단추 아래, 화면 맨 밑에 둔다
const layStrip=()=>{ (narrow.matches?document.querySelector('main'):$('work')).append($('strip')); film.draw(); }; layStrip(); narrow.addEventListener('change',layStrip);
function start(p){ clearTimeout(openT); if(PhotojamSynology.plays(p.name)) return app.play(p); app.open(p,link(p.key)); }
// 한 번 누르면 고르고 정보를 보여 준다. 두 번 누르면 보정한다. 첫 번째 누름에 칸이 밀려도 처음 누른 사진을 연다
function press(p,e){ if(e.currentTarget.held){ e.currentTarget.held=false; return; }
  if(e.shiftKey){ last=null; return range(p,e.ctrlKey||e.metaKey); } if(e.ctrlKey||e.metaKey||many){ last=null; return add(p); }
  const v=!touch.matches&&+e.target.dataset?.v; if(v){ last=null; select(p,picks.size>1&&picks.has(p.key)); rate(p,info.stars(p)===v?0:v); return; }
  const again=last&&e.detail>0&&e.timeStamp-last.t<450&&Math.hypot(e.clientX-last.x,e.clientY-last.y)<12; if(again){ const q=last.p; last=null; return start(q); }
  last={p,t:e.timeStamp,x:e.clientX,y:e.clientY}; select(p); }
/* 화면 맞춤에서 큰 사진 아래에 나오는 사진 띠. 큰 사진을 넘기면 따라오고, 누르면 그 사진을 크게 보여 준다. 고르기, 두 번 누르기, 우클릭은 목록과 같다 */
function follow(){ const i=view==='fit'?grid.top():-1, p=list[i], at=p?i+p.key:''; looking=p?.key; if(at===followed) return low.draw(); followed=at; low.reveal(p?i:-1); clearTimeout(settleT); if(p) settleT=setTimeout(match,200); }
// 휠이나 밀기로 넘겨서 멈추면 크게 보이는 사진을 고른다. 정보, 별점, 삭제가 보고 있지 않은 사진에 적용되지 않게 한다. 닫아 둔 정보는 열지 않고, 여러 장을 고르는 중이면 그대로 둔다
let settleT=0; function match(){ const p=list[where(looking)]; if(!p||p.key===sel||many||picks.size>1||where(sel)<0||!body.classList.contains('gridOn')) return; sel=from=p.key; picks.clear(); picks.add(sel); last=null; count(); panel.show(p); grid.draw(); }
function pressLow(p,e){ const held=e.currentTarget.held; if(e.detail) e.currentTarget.blur(); press(p,e); if(!held) grid.reveal(where(p.key)); }
// keep: 고른 다른 사진들을 그대로 둔다
function select(p,keep){ sel=p.key; if(!keep){ picks.clear(); picks.add(sel); from=sel; } count(); if(!many||!narrow.matches){ body.classList.remove('infoOff'); body.classList.add('picked'); } // 휴대폰에서 고르는 동안에는 정보가 목록을 가리지 않게 한다
  panel.show(p); grid.draw(); if(narrow.matches||view==='fit') requestAnimationFrame(()=>grid.reveal(where(sel))); }
function unselect(){ body.classList.add('infoOff'); body.classList.remove('picked'); grid.draw(); }
$('infoClose').onclick=unselect;
// 화살표로 빨리 넘길 때는 멈춘 사진만 받는다. 미리 열어 둔 사진은 바로 연다
function step(d){ const i=where(); let j=i+d; while(list[j]&&PhotojamSynology.plays(list[j].name)) j+=d; const p=list[j]; if(i<0||!p) return i>=0; opened(p.key); clearTimeout(openT); if(app.ready(p)) start(p); else { if(link(p.key)) app.peek(link(p.key)); openT=setTimeout(()=>start(p),250); } return true; }
let way=1; // 바로 앞 사진으로 갔으면 -1. 미리 열 사진을 그쪽에서 고른다
// k가 없으면 목록에 없는 사진을 "열기"로 연 것이다. 전에 고른 것을 잊어, 목록에 다녀와도 연 사진으로 돌아간다
function opened(k){ if(k!==chase) chase=null; if(!k&&sel){ many=false; picks.clear(); sel=from=last=null; count(); } if(cur===(k||null)) return; const was=where(); cur=k||null; way=was>0&&where()===was-1?-1:1; if(cur){ sel=cur; many=false; picks.clear(); picks.add(sel); from=sel; count(); } body.classList.toggle('filmOn',where()>=0); film.reveal(where()); grid.draw(); panel.show(chosen()); }
// 목록에서 화살표로 옮기고(Shift와 함께면 범위를 넓히고), Ctrl+A로 모두 고르고, Esc로 하나만 남기고, Enter로 보정하고, Delete로 휴지통에 보내고, 0~5로 별을 매긴다
addEventListener('keydown',e=>{ if(!body.classList.contains('gridOn')||document.querySelector('dialog[open]')||e.altKey) return;
  // Delete는 "모두 선택"이나 왼쪽 폴더의 네모를 누른 바로 뒤에도 된다. 글자를 쓰는 칸에서만 뺀다
  if(e.key==='Delete'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.target.matches?.('select,textarea,input:not([type=checkbox])')){ e.preventDefault(); if(!e.repeat) arrange.trash(); return; }
  if(/^(INPUT|SELECT)$/.test(e.target.tagName)) return;
  if(e.ctrlKey||e.metaKey){ if(e.key.toLowerCase()==='a'&&!e.shiftKey){ e.preventDefault(); everything(); } return; }
  if(e.key==='Escape'){ onlyOne(); return; }
  const i=where(sel), p=list[i], go={ArrowLeft:-1,ArrowRight:1,ArrowUp:-grid.cols(),ArrowDown:grid.cols()}[e.key], own=e.target===body||['grid','info','gridSize','gridFilm'].some(id=>$(id).contains(e.target)), see=view==='fit'&&!e.shiftKey?grid.top():i;
  if(go&&own){ e.preventDefault(); if(view==='fit'&&!PhotojamSettings.pass(e)) return; const q=i<0&&see<0?list[0]:list[see+go]; // 화면 맞춤에서는 보이는 사진에서 앞뒤로 간다
    if(q){ e.shiftKey&&i>=0?range(q):select(q); grid.reveal(where(sel)); } }
  else if(e.key==='Enter'&&p&&(e.target===body||['grid','gridFilm'].some(id=>$(id).contains(e.target)))){ e.preventDefault(); start(p); } else if(/^[0-5]$/.test(e.key)&&p&&own) rate(p,+e.key); });

/* 사진 고르기. 고른 사진들(보정 화면에서는 연 사진)에 고름(1), 버림(-1)을 표시하거나 지운다(0). next: 다음 사진으로 간다. 함께 찍은 RAW와 JPG는 한 장으로 친다 */
function flag(v,next,stay){ const g=body.classList.contains('gridOn'), p=chosen(); if(!p||!cull) return; const l=g&&picks.size>1?picked():[p], i=where(p.key); if(!cull.set(l,v)) return; const one=l.length===1, skip=(j,d)=>{ while(list[j]&&cull.same(list[j],p)) j+=d; return j; };
  if(cull.on) refresh(); else for(const x of [grid,film,low]) x.draw();
  if(!g){ if(next&&i>=0) step(skip(i+1,1)-i); return v; } if(!one) return v;
  const now=where(p.key), q=list[now<0?Math.min(i,list.length-1):skip(now+1,1)]; if(now>=0&&(stay||!(next||cull.on&&v))) return v; last=null; if($('grid').contains(document.activeElement)) document.activeElement.blur(); // 눌렀던 칸에 초점 테두리가 남으면 그 사진이 골라진 것처럼 보인다
  if(q){ select(q); grid.reveal(where(q.key)); } else if(now<0) none(); return v; }
// 마지막 표시를 되돌리고 그 사진으로 간다
function unflag(){ const k=cull?.undo(); if(!k) return false; refresh(); const l=list.filter(p=>k.includes(p.key)); if(l[0]&&!many&&picks.size<2&&body.classList.contains('picked')&&(l.length===1||l.every(p=>cull.same(p,l[0])))){ last=null; select(l[0]); grid.reveal(where(l[0].key)); } return true; }
for(const b of document.querySelectorAll('[data-flag]')) b.onclick=()=>flag(+b.dataset.flag,false,true); // 단추로 표시하면 그 사진에 머문다
const fold=(p=chosen())=>!!p&&!!cull?.fold(p)&&(refresh(),true); // 묶음을 접거나 편다

/* 화면 바꾸기: 사진 목록과 보정 화면 */
function show(on){ if(on&&!works().length) return false; const was=body.classList.contains('gridOn'); if(on===was) return false; if(ticking) strip(false); if(on) unseen(); body.classList.toggle('gridOn',on); arrange.dock(); body.classList.toggle('picked',on&&!!sel&&!mid.matches); followed=''; closeTree(); const f=document.activeElement; if(on&&f?.closest('#libBtn,#rail')) f.blur(); // 단추에 남은 초점이 화살표를 가로채지 않게 한다
  $('libBtn').querySelector('span').textContent=on?'보정 화면':'사진 목록'; body.classList.toggle('filmOn',where()>=0); (on?grid:film).reveal(where(on?sel:cur)); panel.show(chosen()); return true; }
$('libBtn').onclick=()=>{ if(works().length) return show(!body.classList.contains('gridOn')); if(getComputedStyle($('lib')).display==='none'){ setSide('folder'); return drawer()?drawTree(true):0; } if(closeTree()) return; addRoot(!nasOn); };
$('findBtn').onclick=()=>{ const on=$('find').hidden; $('find').hidden=!on; $('findBtn').setAttribute('aria-expanded',on); if(on&&!eager){ eager=true; feed(); } search.draw(all); grid.draw(); if(on&&!touch.matches) $('findText').focus(); };
const setup=(text='')=>{ $('libSetup').textContent=text; $('libSetup').hidden=!text; };
const oops=e=>{ if(!e.nas&&!e.say) console.error(e); setup(e.nas||e.say?e.message:'폴더를 고르지 못했어요. 다시 해 주세요.'); };
// 첫 작업 폴더를 고를 때, 저장할 곳을 정한 적이 없으면 원본이 있는 폴더에 저장한다
const firstPick=async(i,saveDir)=>{ if(!roots.nas.length&&!roots.pc.length&&!i.dir&&i.target==='pc'&&!saveDir) i=await ns.target('src'); target?.(i); };
async function addNas(d){ const i=await ns.work(d,roots.nas.find(w=>w.dir===d)?.at||d), l=await pc?.info(); await pc?.on(false); await firstPick(i,l?.saveDir); roots.nas=i.works; only(false,d,i.work.at); closeTree(); setup(); }
async function addRoot(onPc){ $('libAsk').hidden=true; try{
    if(onPc){ const l=await pc.pick(); if(!l) return; await firstPick(await ns.info(),l.saveDir); roots.pc=l.dirs; const old=book(true,l.dir)?.x; only(true,l.dir,l.at); if(old) read(true,l.dir,true); }
    else { const d=await ns.pick({title:'추가할 시놀로지 폴더',go:'이 폴더 추가',empty:'이 폴더를 작업 폴더로 쓸 수 있어요.',dir:!pcOn&&root||'/'}); if(!d) return; await addNas(d); }
    closeTree(); setup(); }catch(e){ oops(e); } }
// 목록에서 빼기. 폴더와 사진은 그대로 둔다
let drop=null;
function askDrop(onPc,dir,name){ drop={onPc,dir}; $('libAsk').querySelector('p').textContent='‘'+name+'’ 폴더를 목록에서 뺄까요? 폴더와 사진은 지워지지 않아요.'; $('libAsk').hidden=false; $('libDrop').focus(); }
$('libKeep').onclick=()=>{ $('libAsk').hidden=true; };
$('libDrop').onclick=async()=>{ const {onPc,dir}=drop, l=group(onPc), i=l.findIndex(w=>w.dir===dir); $('libAsk').hidden=true; if(i<0) return;
  try{ await (onPc?pc.drop(dir):ns.unwork(dir)); }catch(e){ return oops(e); }
  l.splice(i,1); books.delete(keyOf(onPc,dir)); const top=keyOf(onPc,dir); if(!works().some(w=>under(top,keyOf(w.onPc,w.dir)))) for(const k of [...marks.keys()]) if(under(k,top)) marks.delete(k); keep(); for(const f of onDrop) f(top+'/');
  if(pcOn===onPc&&root===dir) root=here=''; if(used().length) return refresh(); const next=l[Math.min(i,l.length-1)]&&{onPc,...l[Math.min(i,l.length-1)]}||works()[0]; next?only(next.onPc,next.dir,next.at||next.dir):empty(); };
$('gridSort').onchange=()=>{ again(); try{ localStorage.setItem('photojam-sort',$('gridSort').value); }catch{} };
try{ $('gridSort').value=localStorage.getItem('photojam-sort')||'new'; }catch{} if(!$('gridSort').value) $('gridSort').value='new';
$('gridAgain').onclick=()=>{ for(const [k,x] of urls) if(!x.u) urls.delete(k); info.forget(); for(const w of used()) read(w.onPc,w.dir,true); };
$('gridTidy').onclick=()=>pcOn?pc.show(here).catch(console.error):ns.open(here).catch(e=>{ console.error(e); $('gridMsg').textContent=e.message; });
ns.onTidy(()=>{ for(const b of books.values()) if(!b.onPc) read(false,b.root,true); });

function empty(){ root=here=''; setup('작업할 폴더를 추가하면 그 안의 폴더와 사진이 모두 보여요. 여러 개를 추가할 수 있어요.'); body.classList.remove('gridOn','filmOn'); arrange.dock(); $('libBtn').querySelector('span').textContent='사진 목록'; refresh(); rail(); }
// 켜 둔 작업 폴더를 모두 읽는다. 켜 둔 것이 없으면 마지막으로 보던 폴더를 켠다
function wake(w){ if(!works().length) return empty(); setup(); if(!used().length&&w){ mark(w.onPc,w.at||w.dir,true); } if(!root||!group(pcOn).some(g=>g.dir===root)){ const u=used().find(u=>w&&u.onPc===w.onPc&&u.dir===w.dir)||used()[0]; if(u){ pcOn=u.onPc; root=u.dir; here=u.at&&shown(u.onPc,u.at)?u.at:u.dir; } }
  for(const u of used()){ reach(u.onPc,u.dir,u.at&&inside(u.at,u.dir)?u.at:u.dir); read(u.onPc,u.dir); } refresh(); }
// 시놀로지에 연결했거나 끊었을 때
function linked(i){ nasOn=i.on; roots.nas=i.ready?i.works:[]; if(!i.ready){ for(const b of [...books.values()]) if(!b.onPc){ b.turn++; books.delete(b.key); } if(!pcOn) root=here=''; } wake(i.ready&&i.work?{onPc:false,...i.work}:null); }
$('info').hidden=false; setSide(side); empty();
// 내보낼 사진들. null이면 고르는 중이 아니라서 지금 연 사진을 내보낸다. cur: 사진 띠에서 고르지 않은, 지금 연 사진
function targets(){ const g=body.classList.contains('gridOn'); if(!g&&!(ticking&&ticks.size)) return null; const all=g?picked():ticked(), l=sendable(all); return {list:l,all,skip:all.length-l.length,cur:!g&&!ticks.has(cur)&&list.find(p=>p.key===cur)||null}; }
// 탐색기나 "열기"로 연 사진(o: main.js의 bring). 켜 둔 폴더는 그대로 두고 그 사진의 폴더도 켜고, 새로 생긴 파일까지 보이게 다시 읽는다
let guest=false;
function outside(o){ const {item,root:r,at}=o, p={...item,key:keyOf(true,item.ref.path),dir:at,out:true}; guest=true; roots.pc=o.dirs; setup(); if(search.active()) search.clear();
  cull?.clear(); if(!shown(true,at)) mark(true,at,true); pcOn=true; root=r; here=at; reach(true,r,at); chase=p.key;
  const x=book(true,r)?.x; if(x?.dirs.has(at)) put(x,{...item},at); read(true,r,true); refresh(); feed(); return p; }
return { info:linked, addNas, outside, facts:async p=>{ const m=await info.load(p); return {m,day:m.day||info.day(p)}; }, rail, dragOver:arrange.over, dragLeave:arrange.leave, drop:arrange.drop, show, step, opened, next(n){ const i=where(); return i<0?[]:Array.from({length:n},(_,k)=>list[i+way*(k+1)]).filter(p=>p&&!PhotojamSynology.plays(p.name)); }, closeTree:()=>closeTree()||(body.classList.contains('gridOn')?(many||picks.size>1)&&none():ticking&&(strip(false),true)), picked, // closeTree, back: 휴대폰의 뒤로 가기
  // 목록 위에 열린 상세 정보나 검색 칸을 하나 닫는다. 검색 조건은 그대로 둔다
  back(){ if(!body.classList.contains('gridOn')) return false; if(body.classList.contains('picked')&&!body.classList.contains('infoOff')&&getComputedStyle($('info')).display!=='none'){ unselect(); return true; } if(cull?.filtering){ cull.clear(); again(); return true; } if($('find').hidden) return false; $('findBtn').click(); return true; },
  onTarget:f=>{ target=f; },
  // 매긴 별점들(사진 → 별)과, 다른 기기에서 온 별점 넣기
  ready:info.ready, given:info.given, starred(k,n){ info.star(k,n); later(); },
  // 글쇠(keys.js)가 하는 일. now: 고른(보정 화면에서는 연) 사진과 작은 그림, star: 별점(수나 '+', '-')을 매기고 매긴 별을 돌려주기, leap: 앞뒤나 처음, 끝의 사진 고르기
  now(){ const p=chosen(); return p&&{p,img:link(p.key)}; }, see(){ const i=where(sel); if(i>=0) grid.reveal(i,true); }, only:onlyOne, unpick(){ const p=chosen(); if(p&&picks.size>1) add(p); },
  star(n,next){ const p=chosen(), g=body.classList.contains('gridOn'); if(!p) return; const s=Math.max(0,Math.min(5,n==='+'?info.stars(p)+1:n==='-'?info.stars(p)-1:n)), i=where(p.key); g?rate(p,s):rateAll([p],s); if(next) g?i===where(p.key)&&this.leap(1):step(1); return s; },
  leap(d){ const i=d==='first'?0:d==='last'?list.length-1:(view==='fit'&&grid.top()>=0?grid.top():where(sel))+d, p=list[i]; if(!p) return; last=null; select(p); grid.reveal(i); },
  targets,
  trash,
  // 사진 고르기. near: 지금 보이는 자리부터의 사진들
  setCull(c){ cull=c; refresh(); }, flag, unflag, fold, near:()=>{ const i=Math.max(0,grid.top()); return [...list.slice(i),...list.slice(0,i)]; }, cullChanged(top){ top?again():refresh(); },
  // 우클릭 메뉴에서 사진들(l)에 할 일. stills: 그중 보정할 수 있는 것, make(종류), trash()이고, 지금 할 수 없으면 null이다
  acts(l){ const s=stills(l); return {stills:s,make:s.length>1?k=>app.make(s,p=>info.day(p),k):null,trash:arrange.able('trash',l)?()=>trash(l):null}; },
  // 다른 파일이 검색 조건을 더하는 곳 (photo-search.js의 FACETS 참고). f: {id,name,el,on(),test(사진),text(),clear()}
  addFilter:f=>search.add(f), filterChanged:()=>refresh(), photos:()=>stills(all), thumb:thumbOf,
  // 목록에 있는 RAW를 찍은 카메라들. RAW를 열 때 나오는 이름처럼 회사 이름을 앞에 붙이고, 회사를 모르는 것은 열어 본 뒤에 나온다
  cameras:()=>[...new Set(all.filter(p=>PhotojamInfo.raw(p.name)).map(p=>info.get(p)?.cam).filter(Boolean).map(c=>/^(ILCE|ILME|ILCA|SLT|NEX|DSC|ZV)-/.test(c)?'Sony '+c:/^(DMC|DC)-/.test(c)?'Panasonic '+c:/^(X-|GFX)/.test(c)?'Fujifilm '+c:c).filter(c=>c.includes(' ')))],
  onBook(f){ onBook.push(f); for(const b of books.values()) if(b.x?.done) f(b.key+'/',stills(b.x.photos),b.x.bad>0); }, onDrop:f=>{ onDrop.push(f); },
  async start(quiet){ try{ const l=await pc?.info(), i=await ns.info(); nasOn=i.on; roots.pc=l?.dirs||[]; roots.nas=i.ready?i.works:[]; wake(l?.on&&l.dir?{onPc:true,dir:l.dir,at:l.at}:i.ready&&i.work?{onPc:false,...i.work}:works()[0]); }catch(e){ console.error(e); }
    if(!quiet&&!works().length&&narrow.matches) try{ if(!localStorage.getItem('photojam-tree')){ localStorage.setItem('photojam-tree','1'); setSide('folder'); drawTree(true); } }catch{} // 휴대폰에서 처음 켜면 폴더창을 한 번 열어 보여 준다
    return !quiet&&!guest&&show(true); }, // quiet: 사진을 열면서 켰으면 목록 대신 그 사진을 보여 준다
  // 보정한 사진은 목록에서도 보정한 모습으로 보인다
  edited(k,on,quiet){ on?edited.add(k):edited.delete(k); if(quiet) return; const p=list.find(p=>p.key===k); if(!p) return; const u=link(k); urls.delete(k); if(need(p)>=0){ wait.set(k,p); pump(); } if(u) setTimeout(()=>URL.revokeObjectURL(u),3000); grid.draw(); film.draw(); },
  // 새로 만든 파일을 바로 목록에 넣어 고르고, 폴더를 다시 읽는다
  made(p,dir){ cull?.made(keyOf(!!p.ref.pc,p.ref.path)); const l=booksOf(p.ref.pc).filter(b=>b.x.dirs.has(dir)); for(const b of l) put(b.x,{...p},dir); refresh(); const q=all.find(x=>x.ref.path===p.ref.path&&!x.ref.pc===!p.ref.pc); if(q&&where(q.key)>=0&&body.classList.contains('gridOn')){ many=false; picks.clear(); last=null; select(q); grid.reveal(where(q.key)); } for(const b of l) read(b.onPc,b.root,true); },
  added(p,dir){ cull?.made(keyOf(!!p.ref.pc,p.ref.path)); for(const b of books.values()) if(b.onPc===!!p.ref.pc&&b.x?.dirs.has(dir)) put(b.x,{...p},dir); refresh(); feed(); body.classList.toggle('filmOn',where()>=0); } };
};

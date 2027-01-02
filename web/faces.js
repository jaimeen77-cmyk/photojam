// 사람별로 사진 찾기. 사진에서 얼굴을 찾아 숫자 512개로 바꾸고, 비슷한 얼굴끼리 묶는다.
// 모두 이 기기 안에서 계산하고, 얼굴 데이터는 이 기기의 IndexedDB(photojam-faces)에만 둔다. 지우면 그 저장소를 통째로 없앤다.
//   const faces=PhotojamFaces({ box:목록 자리, look:사진→그림, ready:()=>지금 찾아도 되는지, changed:()=>목록 다시 거르기, near:()=>먼저 찾을 사진들 })
//   faces.feed(사진들, 앞부분): 다 읽은 작업 폴더의 사진. faces.test(사진): 고른 사람이 나온 사진인지. faces.clear(): 고른 사람 풀기
self.PhotojamFaces=({box,look,ready,changed,near=()=>[]})=>{
const NAME='photojam-faces'+(self.photojamNS||''), SIDE=1280, SMALL=36; // SMALL: 이보다 작은 얼굴(픽셀)은 구별하기 어려워 뺀다
const SAME=.4, MERGE=.36; // 얼굴 사이의 평균 비슷함이 이보다 크면 같은 사람으로 본다. 얼굴 사진 760장(LFW)에서 다른 사람이 섞이는 일이 드문 값으로 골랐다
const recs=new Map(), people=new Map(), picked=new Set(), roots=new Map(); // recs: 사진 이름 → {k,s,t,f:[{e:숫자, p:사람, q:대표 그림으로 좋은 정도}]}
let db=null, on=false, stopped=false, next=1, running=false, note='', bad=0, all=false, todo=[], total=0, loaded=null, era=0;

/* 저장소 */
const ask=q=>new Promise((ok,no)=>{ q.onsuccess=()=>ok(q.result); q.onerror=()=>no(q.error); });
async function open(){ if(db) return db; const q=indexedDB.open(NAME,1); q.onupgradeneeded=()=>{ const d=q.result; d.createObjectStore('photo',{keyPath:'k'}); d.createObjectStore('who',{keyPath:'id'}); d.createObjectStore('crop'); d.createObjectStore('set'); }; db=await ask(q); db.onversionchange=()=>{ db?.close(); db=null; }; return db; }
async function write(f){ const d=await open(), t=d.transaction(['photo','who','crop','set'],'readwrite'), done=new Promise((ok,no)=>{ t.oncomplete=ok; t.onerror=t.onabort=()=>no(t.error); }); f(n=>t.objectStore(n)); return done; }
const saved=p=>({id:p.id,name:p.name,hide:p.hide,apart:[...p.apart]});
const load=()=>loaded??=(async()=>{
  if(indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name===NAME)) return; // 쓴 적이 없으면 저장소도 만들지 않는다
  const d=await open(), t=d.transaction(['photo','who','set']), [ph,wh,o]=await Promise.all([ask(t.objectStore('photo').getAll()),ask(t.objectStore('who').getAll()),ask(t.objectStore('set').get('on'))]);
  on=!!o; for(const w of wh) person(w); for(const r of ph){ recs.set(r.k,r); r.f.forEach((f,i)=>{ if(f.p) join(r,i,f.p); }); }
  for(const p of [...people.values()]) if(!p.n) people.delete(p.id);
})().catch(e=>{ console.error(e); note='얼굴 데이터를 읽지 못했어요.'; });

/* 사람 */
const person=(w={})=>{ const p={id:w.id||next,name:w.name||'',hide:!!w.hide,apart:new Set(w.apart),n:0,sum:new Float32Array(512),photos:new Map(),best:null}; next=Math.max(next,p.id+1); people.set(p.id,p); return p; };
const unit=e=>{ let s=0; for(const v of e) s+=v*v; return 1/(Math.sqrt(s)||1); };
const dot=(a,b)=>{ let s=0; for(let i=0;i<512;i++) s+=a[i]*b[i]; return s; };
function join(r,i,id){ const f=r.f[i], p=people.get(id)||person({id}), k=unit(f.e); f.p=id; for(let j=0;j<512;j++) p.sum[j]+=f.e[j]*k; p.n++; p.photos.set(r.k,(p.photos.get(r.k)||0)+1); if(!p.best||f.q>p.best.q) p.best={k:r.k,i,q:f.q}; return p; }
function leave(r,i){ const f=r.f[i], p=people.get(f.p); f.p=0; if(!p) return; const k=unit(f.e), c=p.photos.get(r.k)-1; for(let j=0;j<512;j++) p.sum[j]-=f.e[j]*k; p.n--; c?p.photos.set(r.k,c):p.photos.delete(r.k);
  if(p.best?.k===r.k&&p.best.i===i){ p.best=null; for(const k2 of p.photos.keys()) recs.get(k2)?.f.forEach((g,j)=>{ if(g.p===p.id&&(!p.best||g.q>p.best.q)) p.best={k:k2,i:j,q:g.q}; }); }
  if(!p.n){ people.delete(p.id); picked.delete(p.id); } }
// 새 얼굴의 자리를 정한다. 한 사진에 같은 사람이 두 번 나오지는 않는다고 본다
function place(r,i,not){ const e=r.f[i].e, k=unit(e); let best=null, top=SAME; for(const p of people.values()){ if(!p.n||p.photos.has(r.k)||not?.has(p.id)) continue; const s=dot(p.sum,e)*k/p.n; if(s>top){ top=s; best=p; } } return join(r,i,(best||person()).id); }
function absorb(a,b){ const t=[b.id]; for(const k of [...b.photos.keys()]){ const r=recs.get(k); r.f.forEach((f,i)=>{ if(f.p===b.id){ f.p=a.id; } }); t.push(k); }
  for(let j=0;j<512;j++) a.sum[j]+=b.sum[j]; a.n+=b.n; for(const [k,c] of b.photos) a.photos.set(k,(a.photos.get(k)||0)+c); if(b.best&&(!a.best||b.best.q>a.best.q)) a.best=b.best; a.name||=b.name; a.hide&&=b.hide;
  for(const x of b.apart) if(x!==a.id){ a.apart.add(x); people.get(x)?.apart.add(a.id); } a.apart.delete(b.id); people.delete(b.id); if(picked.delete(b.id)) picked.add(a.id); return t; }
const storeMerged=(a,t)=>write(s=>{ s('who').delete(t[0]); s('who').put(saved(a)); for(const x of a.apart) if(people.has(x)) s('who').put(saved(people.get(x))); for(const k of t.slice(1)) s('photo').put(recs.get(k)); });
// 찾은 순서 때문에 둘로 나뉜 사람을 다시 합친다. 사용자가 나눠 놓은 사람과 이름이 서로 다른 사람은 그대로 둔다
async function tidy(){ const me=era; for(let again=true;again;){ again=false; const l=[...people.values()].filter(p=>p.n).sort((a,b)=>b.n-a.n);
    for(let i=0;i<l.length;i++){ const a=l[i]; if(!people.has(a.id)) continue; if(i%20===0){ await new Promise(r=>setTimeout(r)); if(me!==era) return; }
      for(let j=i+1;j<l.length;j++){ const b=l[j]; if(!people.has(b.id)||!people.has(a.id)||!a.n||!b.n||a.apart.has(b.id)||a.name&&b.name&&a.name!==b.name||a.hide!==b.hide) continue; if(dot(a.sum,b.sum)/(a.n*b.n)<MERGE) continue;
        let both=0; for(const k of b.photos.keys()) if(a.photos.has(k)) both++; if(both) continue; await storeMerged(a,absorb(a,b)); if(me!==era) return; again=true; } } } }

/* 찾기 */
const stale=p=>{ const r=recs.get(p.key); return !r||r.s!==p.size||r.t!==p.time; };
function plan(){ const all=new Map(); for(const l of roots.values()) for(const p of l) all.set(p.key,p); total=all.size; todo=[...all.values()].filter(stale); todo.sort((a,b)=>b.time-a.time); }
// 없어진 사진의 얼굴은 버린다. 같은 작업 폴더 안에서 옮긴 사진은 이름, 크기, 날짜로 알아보고 이어 쓴다
const same=(k,s,t)=>[k.slice(k.lastIndexOf('/')+1),s,t].join('|');
async function prune(prefix,list){ const keep=new Set(list.map(p=>p.key)), inner=[...roots.keys()].filter(d=>d!==prefix&&(d.startsWith(prefix)||prefix.startsWith(d)&&!list.length)), gone=[...recs.values()].filter(r=>r.k.startsWith(prefix)&&!keep.has(r.k)&&!inner.some(d=>r.k.startsWith(d))); // 겹친 다른 작업 폴더의 사진은 둔다
  if(!gone.length) return;
  const to=new Map(); for(const p of list) if(!recs.has(p.key)) to.set(same(p.key,p.size,p.time),p.key); const lost=[];
  for(const r of gone){ const k=to.get(same(r.k,r.s,r.t)); if(!k){ lost.push(r); continue; } to.delete(same(r.k,r.s,r.t)); await move(r,k); } if(lost.length) await forget(lost); }
async function move(r,k){ const old=r.k, d=await open(), t=d.transaction('crop').objectStore('crop'), crops=await Promise.all(r.f.map((_,i)=>ask(t.get(old+'|'+i)))); recs.delete(old); r.k=k; recs.set(k,r);
  for(const id of new Set(r.f.map(f=>f.p))){ const p=people.get(id); if(!p) continue; p.photos.set(k,p.photos.get(old)); p.photos.delete(old); if(p.best?.k===old) p.best.k=k; }
  await write(s=>{ s('photo').delete(old); s('photo').put(r); crops.forEach((b,i)=>{ s('crop').delete(old+'|'+i); if(b) s('crop').put(b,k+'|'+i); }); }); }
async function forget(l){ const ids=new Set(people.keys()); for(const r of l){ r.f.forEach((f,i)=>{ if(f.p) leave(r,i); }); recs.delete(r.k); }
  await write(s=>{ for(const r of l){ s('photo').delete(r.k); r.f.forEach((_,i)=>s('crop').delete(r.k+'|'+i)); } for(const id of ids) if(!people.has(id)) s('who').delete(id); }); }
const TO=[[38.2946,51.6963],[73.5318,51.5014],[56.0252,71.7366],[41.5493,92.3655],[70.7299,92.2041]]; // 모델이 배운 112×112 안의 두 눈, 코끝, 입꼬리 자리
function align(q){ const {EYES,sum}=PhotojamPerson, at=[sum(q,EYES[0]),sum(q,EYES[1]),...[4,61,291].map(i=>[q[i*2],q[i*2+1]])], m=l=>[0,1].map(c=>l.reduce((s,p)=>s+p[c],0)/5), A=m(TO), B=m(at); let a=0,b=0,n=0;
  for(let i=0;i<5;i++){ const x=TO[i][0]-A[0], y=TO[i][1]-A[1], u=at[i][0]-B[0], v=at[i][1]-B[1]; a+=x*u+y*v; b+=x*v-y*u; n+=x*x+y*y; } a/=n; b/=n; const x=56-A[0], y=56-A[1];
  return {x:B[0]+a*x-b*y,y:B[1]+b*x+a*y,s:Math.hypot(a,b)*112,a:Math.atan2(b,a)}; }
async function study(p,img){ const s=Math.min(1,SIDE/Math.max(img.width,img.height)), w=Math.max(1,Math.round(img.width*s)), h=Math.max(1,Math.round(img.height*s)), c=new OffscreenCanvas(w,h), x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(img,0,0,w,h);
  const r={k:p.key,s:p.size,t:p.time,f:[]}, crops=[], {pyr,faces}=await PhotojamPerson.look(x.getImageData(0,0,w,h).data,w,h,SMALL);
  for(const f of faces){ const g=align(f.q), y=(await PhotojamPerson.run('who',PhotojamPerson.crop(pyr,g.x,g.y,g.s,g.a,112,2,-1),112)).y.data, k=unit(y), e=new Int8Array(512); let m=0; for(const v of y) m=Math.max(m,Math.abs(v)); for(let i=0;i<512;i++) e[i]=Math.round(y[i]/m*127); if(!(k<1e3)) continue;
    // 크고 정면을 본 얼굴일수록 대표 그림으로 쓰기 좋다
    const q=f.q, d=(a,b)=>Math.hypot(q[a*2]-q[b*2],q[a*2+1]-q[b*2+1]), l=d(1,234), t=d(1,454), o=new OffscreenCanvas(128,128), z=o.getContext('2d'); z.imageSmoothingQuality='high'; z.translate(64,64); z.rotate(-g.a); z.scale(128/(g.s*1.35),128/(g.s*1.35)); z.drawImage(c,-g.x,-g.y);
    crops.push(await o.convertToBlob({type:'image/jpeg',quality:.82})); r.f.push({e,p:0,q:+(Math.min(1,f.s/160)*Math.min(l,t)/Math.max(l,t,1)).toFixed(3)}); }
  return {r,crops}; }
async function keep({r,crops}){ const old=recs.get(r.k); if(old) await forget([old]); recs.set(r.k,r); const who=new Set(); r.f.forEach((_,i)=>who.add(place(r,i))); await write(s=>{ s('photo').put(r); crops.forEach((b,i)=>s('crop').put(b,r.k+'|'+i)); for(const p of who) s('who').put(saved(p)); }); }
const wait=ms=>new Promise(r=>setTimeout(r,ms)), fatal=e=>['auth','signed-out','cert','network','timeout'].includes(e?.nas?.code);
async function run(){ if(running||!on||stopped) return; running=true; const me=era, live=()=>me===era&&on&&!stopped, ahead=[]; note=''; bad=0; plan(); const queue=todo.slice(); let since=0, first=new Set(), tick=0; draw();
  const take=()=>{ if(tick++%20===0) first=new Set(near().map(p=>p.key)); const i=first.size?queue.findIndex(p=>first.has(p.key)):0; return queue.splice(Math.max(0,i),1)[0]; }; // 지금 켜 둔 폴더의 사진부터
  try{ while(live()){
      if(!ready()){ await wait(500); continue; } // 사진을 보정하는 동안에는 쉰다
      while(ahead.length<3&&queue.length){ const p=take(); ahead.push([p,look(p).then(img=>({img}),e=>({e}))]); } // 다음 사진을 미리 받아 둔다
      if(!ahead.length) break; const [p,j]=ahead.shift(), {img,e}=await j; if(!live()){ img?.close?.(); break; }
      if(e){ if(fatal(e)){ note='연결이 끊겨 멈췄어요.'; stopped=true; break; } bad++; }
      else { const f=await study(p,img); img.close?.(); if(!live()) break; await keep(f); if(++since>=Math.max(300,recs.size/5)){ since=0; await tidy(); } }
      todo=todo.filter(x=>x!==p); later(); }
    if(live()) await tidy(); }
  catch(e){ console.error(e); if(me===era){ note='얼굴을 찾다가 멈췄어요.'; stopped=true; } }
  finally{ for(const [,j] of ahead) j.then(r=>r.img?.close?.()); running=false; if(me===era){ draw(); if(picked.size) changed(); if(on&&!stopped&&again){ again=false; run(); } } } }
let again=false;

/* 화면 */
const make=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text) e.textContent=text; if(tag==='button') e.type='button'; return e; };
const btn=(text,go,cls)=>{ const b=make('button',cls,text); b.onclick=go; return b; }, count=n=>n.toLocaleString()+'장';
const urls=new Map(); async function crop(i,k,n){ const id=k+'|'+n; let u=urls.get(id); if(!u){ const b=await ask((await open()).transaction('crop').objectStore('crop').get(id)); if(!b) return; u=urls.get(id)||URL.createObjectURL(b); urls.set(id,u); } i.src=u; }
const label=p=>p.name||'이름 없음', shown=()=>[...people.values()].filter(p=>p.n&&!p.hide&&(all||p.name||p.photos.size>1||picked.has(p.id))).sort((a,b)=>b.photos.size-a.photos.size||a.id-b.id);
let drawT=0, held=false, line=null; const later=()=>{ drawT||=setTimeout(()=>{ drawT=0; if(held) return later(); draw(); if(picked.size&&running) changed(); },1000); }; // 누르는 동안에는 단추를 갈아 끼우지 않는다
box?.addEventListener('pointerdown',()=>{ held=true; }); for(const e of ['pointerup','pointercancel']) addEventListener(e,()=>{ held=false; },true);
function face(p,go){ const b=btn('',go,'who'), i=new Image(), n=make('span','',label(p)); i.alt=''; if(p.best) crop(i,p.best.k,p.best.i).catch(console.error); b.title=label(p)+' '+count(p.photos.size); b.setAttribute('aria-label',b.title); b.dataset.id=p.id; b.append(i,n); return b; }
function draw(){ clearTimeout(drawT); drawT=0; if(!box) return; const f=box.contains(document.activeElement)?document.activeElement.dataset.id:null, top=box.querySelector('.whos')?.scrollLeft||0, out=[];
  if(!on&&!recs.size){ out.push(make('p','','사진에서 얼굴을 찾아 같은 사람끼리 묶어요. 이 기기 안에서만 계산하고, 사진과 얼굴 데이터는 밖으로 보내지 않아요.'),btn('얼굴 찾기 시작',start,'go')); if(note) out.push(make('p','',note)); return box.replaceChildren(...out); }
  const l=shown(), sign=JSON.stringify([era,all,l.map(p=>[p.id,p.name,p.best?.k,p.best?.i,picked.has(p.id)])]), old=line?.sign===sign?line.row:null, row=old||make('div','whos'+(all?' all':'')); line={sign,row}; // 바뀐 것이 없으면 그림을 다시 불러오지 않는다
  if(old) l.forEach((p,i)=>{ const b=row.children[i]; b.title=label(p)+' '+count(p.photos.size); b.setAttribute('aria-label',b.title); }); else for(const p of l){ const b=face(p,()=>{ picked.has(p.id)?picked.delete(p.id):picked.add(p.id); draw(); changed(); }); b.setAttribute('aria-pressed',picked.has(p.id)); row.append(b); }
  if(l.length) out.push(row); else if(!todo.length) out.push(make('p','','아직 찾은 사람이 없어요.'));
  const bar=make('div','whobar'); if(picked.size===1) bar.append(btn('이름, 얼굴 고치기',()=>edit([...picked][0])));
  if(picked.size>1) bar.append(btn('같은 사람으로 합치기',joinPicked)); if(picked.size) bar.append(btn('선택 풀기',()=>{ picked.clear(); draw(); changed(); }));
  if(all||[...people.values()].some(p=>p.n&&!p.hide&&!p.name&&p.photos.size<2)) bar.append(btn(all?'줄여 보기':'한 장뿐인 사람도 보기',()=>{ all=!all; draw(); })); if(bar.childNodes.length) out.push(bar);
  if(picked.size>1) out.push(make('p','','고른 사람이 모두 함께 나온 사진만 보여요.'));
  const s=make('div','whobar'), left=todo.length; s.append(make('p','',[note,running&&left?'얼굴 찾는 중 '+(total-left).toLocaleString()+' / '+count(total)+(ready()?'':' (보정하는 동안에는 쉬어요)'):left&&on?'아직 '+count(left)+' 남았어요.':'사진 '+count(recs.size)+'을 살펴봤어요.',bad?count(bad)+'은 미리 보기 그림이 없어 건너뛰었어요.':''].filter(Boolean).join(' ')));
  if(on&&left) s.append(running?btn('멈춤',()=>{ stopped=true; draw(); }):btn('이어서 찾기',()=>{ stopped=false; run(); })); if([...people.values()].some(p=>p.hide&&p.n)) s.append(btn('숨긴 사람',hidden)); s.append(btn('얼굴 데이터 지우기',askWipe)); out.push(s);
  box.replaceChildren(...out); row.scrollLeft=top; if(f) box.querySelector(`[data-id="${f}"]`)?.focus({preventScroll:true}); }

let dlg=null; function sheet(title,...body){ if(!dlg){ dlg=make('dialog'); dlg.id='whoBox'; dlg.onclick=e=>{ if(e.target===dlg) dlg.close(); }; document.body.append(dlg); } dlg.replaceChildren(make('h2','',title),...body); if(!dlg.open) dlg.showModal(); return dlg; }
const shut=()=>dlg?.close(), done=()=>{ shut(); draw(); changed(); }, tell=e=>{ console.error(e); note='바꾼 내용을 저장하지 못했어요.'; done(); };
async function start(){ on=true; stopped=false; try{ await write(s=>s('set').put(true,'on')); }catch(e){ on=false; note='이 기기에 저장할 수 없어서 시작하지 못했어요.'; console.error(e); return draw(); } run(); }
async function joinPicked(){ const l=[...picked].map(i=>people.get(i)).filter(Boolean).sort((a,b)=>!!b.name-!!a.name||b.n-a.n), go=async()=>{ try{ for(const b of l.slice(1)){ l[0].apart.delete(b.id); await storeMerged(l[0],absorb(l[0],b)); } done(); }catch(e){ tell(e); } };
  const names=[...new Set(l.map(p=>p.name).filter(Boolean))]; if(names.length<2) return go(); const b=make('div','row'); b.append(btn('합치기',go,'main'),btn('취소',shut)); sheet('같은 사람으로 합칠까요?',make('p','','이름은 ‘'+l[0].name+'’만 남아요.'),b); }
// 이름을 붙이고, 잘못 묶인 얼굴을 골라 뺀다
function edit(id){ const p=people.get(id); if(!p) return; const f=make('form','row'), n=make('input'), g=make('div','crops'), out=new Set(), cut=btn('고른 얼굴 빼기',async()=>{ cut.disabled=true; try{ await split(p,out); done(); }catch(e){ tell(e); } }), more=btn('더 보기',()=>add()), b=make('div','row');
  n.value=p.name; n.placeholder='이름'; n.maxLength=40; n.setAttribute('aria-label','이름'); n.setAttribute('list','whoNames'); const dl=make('datalist'); dl.id='whoNames'; for(const x of new Set([...people.values()].map(q=>q.name).filter(x=>x&&x!==p.name))){ const o=make('option'); o.value=x; dl.append(o); }
  const ok=make('button','main','저장'); ok.type='submit'; f.append(n,dl,ok); f.onsubmit=async e=>{ e.preventDefault(); const v=n.value.trim(), same=v&&[...people.values()].find(q=>q!==p&&q.name===v&&q.n); try{ if(same){ same.apart.delete(p.id); p.name=''; await storeMerged(same,absorb(same,p)); } else { p.name=v; await write(s=>s('who').put(saved(p))); } done(); }catch(e){ tell(e); } };
  const l=[]; for(const k of p.photos.keys()) recs.get(k).f.forEach((x,i)=>{ if(x.p===p.id) l.push([k,i,(dot(p.sum,x.e)*unit(x.e)-1)/Math.max(1,p.n-1)]); }); l.sort((a,b)=>a[2]-b[2]); let at=0; // 가장 안 닮은 얼굴부터 보여 준다
  const add=()=>{ for(const [k,i] of l.slice(at,at+60)){ const c=btn('',()=>{ const id=k+'|'+i, y=!out.delete(id); if(y) out.add(id); c.setAttribute('aria-pressed',y); cut.disabled=!out.size||out.size===l.length; }), m=new Image(); m.alt=k.slice(k.lastIndexOf('/')+1); c.title=m.alt; c.setAttribute('aria-pressed',false); crop(m,k,i).catch(console.error); c.append(m); g.append(c); } at+=60; more.hidden=at>=l.length; };
  add(); cut.disabled=true; b.append(cut,more,btn('목록에서 숨기기',async()=>{ p.hide=true; picked.delete(p.id); try{ await write(s=>s('who').put(saved(p))); done(); }catch(e){ tell(e); } }),btn('닫기',shut));
  sheet(label(p)+' '+count(p.photos.size),f,make('p','','같은 이름을 붙이면 한 사람으로 합쳐져요. 다른 사람의 얼굴이 섞여 있으면 눌러서 고른 뒤 빼 주세요.'),g,b); }
// 뺀 얼굴은 그 사람과 다시 합쳐지지 않게 적어 두고, 닮은 다른 사람이 있으면 그쪽으로 보낸다
async function split(p,ids){ const rs=new Set(), who=new Set([p]); for(const id of ids){ const j=id.lastIndexOf('|'), r=recs.get(id.slice(0,j)), i=+id.slice(j+1); if(r?.f[i]?.p!==p.id) continue; leave(r,i); const q=place(r,i,new Set([p.id])); q.apart.add(p.id); p.apart.add(q.id); who.add(q); rs.add(r); }
  await write(s=>{ for(const r of rs) s('photo').put(r); for(const q of who) if(people.has(q.id)) s('who').put(saved(q)); }); }
function hidden(){ const g=make('div','whos all'); for(const p of people.values()) if(p.hide&&p.n) g.append(face(p,async()=>{ p.hide=false; try{ await write(s=>s('who').put(saved(p))); done(); }catch(e){ tell(e); } })); const b=make('div','row'); b.append(btn('닫기',shut)); sheet('숨긴 사람',make('p','','누르면 다시 목록에 보여요.'),g,b); }
function askWipe(){ const b=make('div','row'); b.append(btn('지우기',()=>wipe().then(done,tell),'main'),btn('취소',shut)); sheet('얼굴 데이터를 지울까요?',make('p','','이 기기에 저장한 얼굴 그림, 묶음, 붙인 이름을 모두 지우고 얼굴 찾기를 꺼요. 사진은 지워지지 않아요. 되돌릴 수 없어요.'),b); }
async function wipe(){ era++; on=false; stopped=false; note=''; bad=0; for(const m of [recs,people,picked]) m.clear(); for(const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); next=1; plan(); while(running) await wait(50); db?.close(); db=null; await ask(indexedDB.deleteDatabase(NAME)); }

draw();
return {
  // list: 작업 폴더 하나의 사진 목록, prefix: 그 폴더 사진 이름의 앞부분, part: 열지 못한 폴더가 있어 목록이 덜 찼는지
  async feed(prefix,list,part){ await load(); roots.set(prefix,list); if(recs.size&&!part) try{ await prune(prefix,list); }catch(e){ console.error(e); } plan(); if(running) again=true; else run(); draw(); if(picked.size) changed(); },
  // 작업 폴더를 목록에서 빼면 그 얼굴 데이터도 지운다
  async drop(prefix){ await load(); roots.delete(prefix); await prune(prefix,[]); plan(); draw(); },
  test:p=>{ for(const id of picked) if(!people.get(id)?.photos.has(p.key)) return false; return true; },
  clear(){ if(!picked.size) return; picked.clear(); draw(); },
  text:()=>[...picked].map(id=>label(people.get(id))).join(', '),
  // 사진 한 장에 나온 사람들의 단추
  who(p){ const l=[...new Set((recs.get(p?.key)?.f||[]).map(f=>f.p))].map(id=>people.get(id)).filter(x=>x&&!x.hide), d=make('div','whos all'); for(const x of l) d.append(face(x,()=>edit(x.id))); return l.length?d:null; },
  get active(){ return picked.size>0; },
  back(){ if(!dlg?.open) return false; dlg.close(); return true; }, wipe, state:()=>({on,running,left:todo.length,bad,people:shown().map(p=>({id:p.id,name:p.name,n:p.photos.size}))}),
};
};
// 얼굴을 찾을 그림. data: JPEG 등, turn: 카메라가 적어 둔 방향(RAW에서 꺼낸 그림만, 아니면 0), big: 이보다 큰 파일(바이트)은 너비 w로 줄여 읽는다
PhotojamFaces.picture=async(data,turn,w=1280,big=6e5)=>{ const f=data instanceof Blob?data:new Blob([data]), b=await createImageBitmap(f,{...(f.size>big&&{resizeWidth:w,resizeQuality:'medium'}),imageOrientation:turn?'none':'from-image'}), q={3:2,6:1,8:3}[turn]||0; if(!q) return b;
  const c=new OffscreenCanvas(q%2?b.height:b.width,q%2?b.width:b.height), x=c.getContext('2d'); x.translate(c.width/2,c.height/2); x.rotate(q*Math.PI/2); x.drawImage(b,-b.width/2,-b.height/2); b.close(); return c; };

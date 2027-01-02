// 사진 고르기. 비슷한 연사를 한 묶음으로 모으고, 흔들린 사진과 눈 감은 사진을 찾아 묶음마다 잘 나온 한 장을 추천한다. 고름과 버림 표시도 여기서 맡는다.
// 모두 이 기기 안에서 계산하고, 잰 값과 표시는 이 기기의 IndexedDB(photojam-cull)에만 둔다. 사진 파일은 바꾸지 않는다. 계산은 burst.js, 픽셀은 cull-worker.js
//   const cull=PhotojamCull({look:사진→그림, facts:사진→촬영 정보, ready:()=>지금 계산해도 되는지, photos:()=>켜 둔 폴더의 사진들, near:()=>먼저 볼 사진들, changed:()=>목록 다시 그리기, trash:사진들→휴지통, back:()=>마지막 표시 되돌리기})
//   목록(library.js)이 부르는 것. plan(사진들): 묶음을 다시 정한다, test, arrange: 거르고 묶음끼리 모은다, mark(사진): 칸에 붙일 표시, set(사진들, 1 고름 | -1 버림 | 0 지움)
self.PhotojamCull=({look,facts,ready,photos,near,changed,trash,back})=>{
const $=id=>document.getElementById(id), B=PhotojamBurst, VERSION=1, LOST=['auth','signed-out','cert','network','timeout'];
const SMALL=44; // 이보다 작은 얼굴(긴 변 1280에서의 픽셀)은 눈을 보기 어려워 뺀다
// 눈 감음 모델(blink)에 넣는 얼굴의 점 146개
const DOTS=[0,1,4,5,6,7,8,10,13,14,17,21,33,37,39,40,46,52,53,54,55,58,61,63,65,66,67,70,78,80,81,82,84,87,88,91,93,95,103,105,107,109,127,132,133,136,144,145,146,148,149,150,152,153,154,155,157,158,159,160,161,162,163,168,172,173,176,178,181,185,191,195,197,234,246,249,251,263,267,269,270,276,282,283,284,285,288,291,293,295,296,297,300,308,310,311,312,314,317,318,321,323,324,332,334,336,338,356,361,362,365,373,374,375,377,378,379,380,381,382,384,385,386,387,388,389,390,397,398,400,402,405,409,415,454,466,468,469,470,471,472,473,474,475,476,477];
const seen=new Map(), flags=new Map(), blank=new Set(); // seen: 사진 → 잰 값, flags: 사진 → 1이나 -1, blank: 볼 그림이 없는 사진
let on=false, shots=new Map(), of=new Map(), state=new Map(), groups=[], spot=new Map(), filter='', folded=false, hidden=0, running=false, stopped=false, note='', told='', emptied=false; const steps=[], odd=new Set(); // steps: 되돌릴 표시들, emptied: 방금 사진을 지웠는지, odd: folded와 다르게 펴거나 접은 묶음

/* 저장소. 쓸 수 없으면 앱을 켜 둔 동안만 기억한다 */
const db=new Promise(ok=>{ try{ const q=indexedDB.open('photojam-cull'+(self.photojamNS||''),1); q.onupgradeneeded=()=>{ q.result.createObjectStore('seen'); q.result.createObjectStore('flags'); }; q.onsuccess=()=>ok(q.result); q.onerror=()=>ok(null); }catch{ ok(null); } });
const all=(d,s)=>new Promise(ok=>{ const t=d.transaction(s), o=t.objectStore(s), k=o.getAllKeys(), v=o.getAll(); t.oncomplete=()=>ok(k.result.map((x,i)=>[x,v.result[i]])); t.onabort=t.onerror=()=>ok([]); });
const write=(s,l)=>db.then(d=>{ if(!d||!l.length) return; const o=d.transaction(s,'readwrite').objectStore(s); for(const [k,v] of l) v===undefined?o.delete(k):o.put(v,k); }).catch(console.error);
const loaded=db.then(async d=>{ if(!d) return; for(const [k,v] of await all(d,'flags')) if(!flags.has(k)) flags.set(k,v); if(flags.size) changed(); }).catch(console.error);
let past=null, recalled=false; const recall=()=>past??=db.then(async d=>{ if(d) for(const [k,v] of await all(d,'seen')) if(v.v===VERSION&&!seen.has(k)) seen.set(k,v); }).catch(console.error).then(()=>{ recalled=true; }); // 잰 값은 사진 고르기를 처음 켤 때 읽는다

/* 한 장. 같은 폴더에 이름이 같은 RAW와 JPG는 함께 찍은 한 장으로 본다. 포토잼이 내보낸 사진은 표시만 하고, 재거나 묶지 않는다 */
const OURS=/_포토잼([ _]?\(?\d+\)?)?\.[^.]+$/, shotOf=p=>p.key.replace(/\.[^./]+$/,'').toLowerCase(), still=p=>!PhotojamSynology.plays(p.name), ours=p=>OURS.test(p.name.normalize('NFC'))||!!seen.get(p.key)?.ours, mine=p=>still(p)&&!ours(p);
function split(l){ const m=new Map(); for(const p of l) if(still(p)&&ours(p)) m.set('='+p.key,{id:'='+p.key,p,all:[p],ours:true}); else if(still(p)){ const id=shotOf(p), s=m.get(id); if(s){ s.all.push(p); if(PhotojamInfo.raw(s.p.name)&&!PhotojamInfo.raw(p.name)) s.p=p; } else m.set(id,{id,p,all:[p]}); } return m; } // p: 재 볼 사진. 읽기 쉬운 JPG가 먼저다
const twins=p=>{ if(!mine(p)) return [p]; const id=shotOf(p); return (on?shots.get(id)?.all:photos().filter(q=>mine(q)&&shotOf(q)===id))||[p]; };
const record=s=>{ const r=seen.get(s.p.key); return r&&r.s===s.p.size&&r.t===s.p.time?r:null; }, done=s=>s.ours||!!record(s)||blank.has(s.p.key), flagOf=s=>{ for(const p of s.all){ const v=flags.get(p.key); if(v) return v; } return 0; };

/* 묶음 정하기. 닮은 정도는 기억해 두고, 처음 잴 것이 많으면 조금씩 나누어 화면이 멈추지 않게 한다 */
const likes=new Map(); let moreT=0;
function plan(list){ if(!on) return; shots=split(list); if(emptied){ emptied=false; if(filter&&![...shots.values()].some(KINDS.find(k=>k[0]===filter)[2])) filter=''; } of=new Map(); const l=[], t=performance.now(); let more=false;
  for(const s of shots.values()){ for(const p of s.all) of.set(p.key,s); const r=!s.ours&&record(s); if(r) l.push({...r,name:s.p.name,shot:s}); }
  const like=(a,b)=>(x,y,n)=>{ const k=a.shot.id+'|'+b.shot.id+'|'+n; let v=likes.get(k); if(v===undefined){ if(performance.now()-t>40){ more=true; return -1; } likes.set(k,v=B.alike(x,y,n)); } return v; };
  state=new Map(l.map(r=>[r.shot.id,{blur:B.blurry(r),shut:B.shut(r)}]));
  groups=B.bundle(l,(a,b)=>B.near(a,b,like(a,b))).map(m=>{ const g={id:m[0].shot.id,shots:m.map(r=>r.shot),stack:B.bracket(m)}, j=B.judge(m); if(!g.stack) g.best=g.shots[j.best]; m.forEach((r,i)=>{ const s=state.get(r.shot.id); s.g=g; s.blur=!g.stack&&j.blur[i]; s.best=g.best===r.shot; }); return g; });
  if(more){ clearTimeout(moreT); moreT=setTimeout(changed,30); } draw(); run(); }
// 묶음에서 추천할 한 장. 이미 고른 것이 있으면 추천하지 않고, 버린 것은 빼고 다시 정한다
function advice(g){ if(g.stack||g.shots.some(s=>flagOf(s)>0)) return null; const l=g.shots.filter(s=>!flagOf(s)); if(!l.length) return null; return l.includes(g.best)?g.best:l[B.judge(l.map(record)).best]; }
const KINDS=[['','전체',()=>true],['best','추천',s=>{ const g=state.get(s.id)?.g; return !!g&&advice(g)===s; }],['yes','고름',s=>flagOf(s)>0],['no','버림',s=>flagOf(s)<0],['none','아직',s=>!flagOf(s)],['blur','흔들림',s=>!!state.get(s.id)?.blur],['shut','눈 감음',s=>!!state.get(s.id)?.shut]];
const test=p=>{ if(!on||!filter) return true; const s=of.get(p.key); return !!s&&KINDS.find(k=>k[0]===filter)[2](s); };
const closed=g=>!filter&&folded!==odd.has(g.id), faces=g=>{ const l=g.shots.filter(s=>flagOf(s)>0); return l.length?l:[advice(g)||g.shots[0]]; }; // 접은 묶음에서 보여 줄 사진. 고른 것은 모두, 없으면 한 장
// 묶음의 사진들을 그 묶음에서 가장 앞에 있는 사진의 자리로 모은다. 접은 묶음은 보여 줄 사진만 남긴다
function arrange(list){ spot=new Map(); hidden=0; if(!on||!groups.length) return list; const by=new Map(), out=[]; let n=0;
  for(const p of list){ const g=state.get(of.get(p.key)?.id)?.g; if(g) by.has(g)?by.get(g).push(p):by.set(g,[p]); }
  for(const p of list){ const g=state.get(of.get(p.key)?.id)?.g, l=g&&by.get(g); if(!g){ out.push(p); continue; } if(!l) continue; by.delete(g);
    const shut=closed(g), some=shut&&faces(g), show=shut?l.filter(q=>some.includes(of.get(q.key))):l; hidden+=l.length-show.length; show.forEach((q,i)=>spot.set(q.key,{first:!i,end:i===show.length-1,tone:n%2,shut})); n++; out.push(...show); }
  return out; }
// 칸에 붙일 표시. 사진 고르기를 끄면 고름과 버림만 보인다
function mark(p){ const s=on&&of.get(p.key), x=s&&state.get(s.id), f=s?flagOf(s):flags.get(p.key)||0, at=x?.g&&spot.get(p.key), labels=[];
  if(f) labels.push(f>0?['yes','고름']:['no','버림']); else if(x?.g&&advice(x.g)===s) labels.push(['best','추천']); if(x?.blur) labels.push(['bad','흔들림']); if(x?.shut) labels.push(['bad','눈 감음']);
  if(!labels.length&&!at) return null; const run=at?.first?(x.g.stack?'노출 ':'연사 ')+x.g.shots.length+'장':'';
  return {flag:f,labels,at,run,title:run&&(x.g.stack?'밝기를 바꿔 가며 찍은 사진이라 추천하지 않아요. ':'')+(at.shut?'눌러서 묶음 펴기 (S)':'눌러서 묶음 접기 (S)'),text:[run,...labels.map(l=>l[1])].filter(Boolean).join(', '),sig:[f,labels.map(l=>l[1]),run,at&&[at.end,at.tone,at.shut]].join('/')}; }
function fold(p){ const g=on&&state.get(of.get(p?.key)?.id)?.g; if(!g||filter) return false; odd.has(g.id)?odd.delete(g.id):odd.add(g.id); return true; }
const front=p=>{ const g=on&&state.get(of.get(p.key)?.id)?.g, l=g&&closed(g)&&faces(g); return l?q=>l.includes(of.get(q.key)):null; }; // 접혀서 안 보이는 사진의 묶음에서 보이는 사진인지

/* 고름과 버림. 표시를 바꾼 것은 하나씩 되돌릴 수 있다 */
function keep(l){ steps.push(l.map(([k])=>[k,flags.get(k)||0])); if(steps.length>100) steps.shift(); }
function undo(){ const l=steps.pop(); if(!l) return null; told=''; put(l); draw(); return l.map(([k])=>k); } // 되돌린 사진들의 key
function put(l){ for(const [k,v] of l) v?flags.set(k,v):flags.delete(k); write('flags',l.map(([k,v])=>[k,v||undefined])); }
function set(l,v){ const keys=[...new Set(l.filter(p=>!PhotojamSynology.plays(p.name)).flatMap(twins).map(p=>p.key))]; if(!keys.length) return false; told=''; const to=keys.map(k=>[k,v]); if(to.some(([k])=>(flags.get(k)||0)!==v)) keep(to); put(to); draw(); return true; }
// 추천대로 나누기: 묶음마다 추천한 한 장은 고름, 나머지는 버림. 이미 표시한 사진과 연사가 아닌 사진은 그대로 둔다
function share(){ const l=[]; let yes=0, no=0; for(const g of groups){ if(g.stack) continue; const best=advice(g), rest=g.shots.filter(s=>!flagOf(s)); if(!rest.length) continue; for(const s of rest){ const v=s===best?1:-1; v>0?yes++:no++; for(const p of s.all) l.push([p.key,v]); } }
  if(!l.length) return; keep(l); put(l); told=`${yes.toLocaleString()}장을 고름, ${no.toLocaleString()}장을 버림으로 표시했어요. 아직 지우지 않았어요.`; changed(); }

/* 재기 */
let worker=null, ask=0; const asks=new Map();
function measure(img){ if(!worker){ worker=new Worker('cull-worker.js'); worker.onmessage=({data:d})=>{ const a=asks.get(d.id); asks.delete(d.id); d.error?a?.no(new Error(d.error)):a?.ok(d.r); }; worker.onerror=e=>{ for(const a of asks.values()) a.no(new Error(e.message||'cull-worker')); asks.clear(); worker=null; }; }
  const b=img.transferToImageBitmap?.()||img; return new Promise((ok,no)=>{ const id=++ask; asks.set(id,{ok,no}); worker.postMessage({id,img:b},[b]); }); }
const seconds=d=>Date.parse(d.replace(' ','T')+'Z')/1000;
// 사진 한 장의 또렷함, 얼굴마다 눈을 감은 정도, 찍은 시각
async function study(p,a,m){ if(m.soft==='Photojam') return {v:VERSION,ours:1}; const c=a.fine||a, k=a.fine?.k||1, middle=B.power(c.cells,[c.w*.25,c.h*.25,c.w*.75,c.h*.75]), f=[];
  for(const e of (await PhotojamPerson.look(a.px,a.w,a.h,SMALL)).faces){ const q=e.q, d=(i,j)=>Math.hypot(q[i*2]-q[j*2],q[i*2+1]-q[j*2+1]), l=d(1,234), r=d(1,454), {y}=await photoAI.run('blink',{x:{data:Float32Array.from(DOTS.flatMap(i=>[q[i*2],q[i*2+1]])),dims:[1,146,2]}}), h=e.s*.38;
    f.push({s:Math.round(e.s),b:+Math.min(y.data[9],y.data[10]).toFixed(3),y:+(Math.min(l,r)/Math.max(l,r,1)).toFixed(3),p:B.power(c.cells,[(e.x-h)*k,(e.y-h)*k,(e.x+h)*k,(e.y+h)*k])}); } // 덜 감은 쪽 눈으로 본다. 한쪽만 감은 것은 윙크다
  const day=m.day&&seconds(m.day); return {v:VERSION,s:p.size,t:p.time,d:day||p.time||0,sure:!!day,c:m.cam||'',e:m.ev,a:+(a.w/a.h).toFixed(3),k:a.k,q:B.sharp(a.cells),p:B.power(c.cells).map((v,i)=>v+middle[i]),f}; }
const wait=ms=>new Promise(r=>setTimeout(r,ms)), thrifty=()=>navigator.connection?.type==='cellular'||navigator.connection?.saveData; let allowed=false;
const left=()=>[...shots.values()].filter(s=>!done(s)), costly=()=>thrifty()&&!allowed&&left().some(s=>!s.p.ref.pc); // 이동통신으로 시놀로지의 사진을 받기 전에는 먼저 묻는다
async function run(){ if(running||!on||stopped||recalled&&!left().length||costly()) return; running=true; note=''; const ahead=[], took=new Set(), tries=new Map(); const live=()=>on&&!stopped;
  const next=()=>{ const ok=s=>s&&!done(s)&&!took.has(s.id); for(const p of near()){ const s=of.get(p.key); if(ok(s)) return s; } return left().find(ok); }; // 지금 보고 있는 자리의 사진부터
  const got=s=>Promise.all([look(s.p).then(measure),facts(s.p).catch(e=>{ if(LOST.includes(e?.nas?.code)) throw e; return {}; })]).then(([a,m])=>({a,m}),e=>({e}));
  try{ await recall(); changed(); await wait(0);
    while(live()){ if(!ready()){ await wait(500); continue; } // 사진을 보정하는 동안에는 쉰다
      while(ahead.length<3){ const s=next(); if(!s) break; took.add(s.id); ahead.push([s,got(s)]); } if(!ahead.length) break;
      const [s,j]=ahead.shift(), {a,m,e}=await j; if(!live()) break; if(e&&LOST.includes(e.nas?.code)){ note='연결이 끊겨 멈췄어요.'; stopped=true; break; }
      if(e) blank.add(s.p.key); else try{ const r=await study(s.p,a,m); seen.set(s.p.key,r); write('seen',[[s.p.key,r]]); }catch(e){ const n=(tries.get(s.id)||0)+1; if(e.name!=='AbortError'||n>3) throw e; tries.set(s.id,n); took.delete(s.id); } // 보정하려고 계산을 멈춘 것이면 다시 한다
      later(); } }
  catch(e){ console.error(e); note='사진을 살펴보다가 멈췄어요.'; stopped=true; }
  finally{ for(const [,j] of ahead) await j; running=false; worker?.terminate(); worker=null; if(on) changed(); } }
let laterT=0; const later=()=>{ laterT||=setTimeout(()=>{ laterT=0; if(on) changed(); },seen.size>5000?3000:1000); };

/* 화면 */
const box=$('cull'), make=(text,go,cls)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=text; b.onclick=go; if(cls) b.className=cls; return b; }, num=n=>n.toLocaleString();
const chips=new Map(KINDS.map(([k,name])=>{ const b=make(name,()=>{ filter=filter===k?'':k; changed(true); }), n=document.createElement('small'); b.dataset.k=k; b.append(n); $('cullKinds').append(b); return [k,b]; }));
function draw(){ if(!on) return; const l=[...shots.values()], rest=left().length, bursts=groups.filter(g=>!g.stack).length;
  for(const [k,,f] of KINDS){ const b=chips.get(k), n=k?l.filter(f).length:l.length; b.lastChild.textContent=num(n); b.setAttribute('aria-pressed',filter===k); b.disabled=!n&&filter!==k; }
  const bad=l.filter(s=>blank.has(s.p.key)).length, pause=running&&!ready()?' 보정하는 동안에는 쉬어요.':'';
  $('cullInfo').textContent=[note,told||(costly()?`이동통신으로 연결되어 있어요. 시놀로지 사진 ${num(rest)}장의 작은 그림을 받아야 해요.`:rest?(running?'사진을 살펴보는 중이에요. ':'')+`${num(l.length-rest)} / ${num(l.length)}장`+pause:l.length?`사진 ${num(l.length)}장을 살펴봤어요. `+(bursts?`연사가 ${num(bursts)}묶음 있어요.`:'묶을 만한 연사는 없어요.'):'살펴볼 사진이 없어요. 폴더를 켜 주세요.'),bad&&!told?`${num(bad)}장은 볼 수 있는 그림이 없어 건너뛰었어요.`:''].filter(Boolean).join(' ');
  $('cullBar').hidden=!running||!rest; $('cullBar').value=l.length?(l.length-rest)/l.length:0; const go=$('cullGo'); go.hidden=!rest; go.textContent=running&&!stopped?'멈춤':costly()?'살펴보기 시작':'이어서 살펴보기'; $('cullBack').hidden=!steps.length;
  const can=groups.some(g=>!g.stack&&g.shots.some(s=>!flagOf(s))); $('cullSplit').disabled=!can; $('cullFold').disabled=!groups.length||!!filter; $('cullFold').textContent=folded?'묶음 펴기':'묶음 접기'; const n=photos().filter(p=>flags.get(p.key)<0).length; $('cullTrash').disabled=!n; $('cullTrash').textContent=n?`버린 ${num(n)}장 휴지통으로`:'휴지통으로'; }
$('cullGo').onclick=()=>{ if(running&&!stopped) stopped=true; else { stopped=false; allowed=true; note=''; } draw(); run(); };
$('cullSplit').onclick=share; $('cullBack').onclick=()=>back(); $('cullFold').onclick=()=>{ folded=!folded; odd.clear(); changed(); };
$('cullTrash').onclick=()=>{ const l=photos().filter(p=>flags.get(p.key)<0); if(l.length) trash(l); };
function toggle(v=!on){ on=v; document.body.classList.toggle('culling',on); box.hidden=!on; $('cullBtn').setAttribute('aria-expanded',on); filter=''; told=''; note=''; if(on) stopped=false; changed(true); }
$('cullBtn').onclick=()=>toggle();
return { loaded, plan, test, arrange, mark, set, undo, fold, flag:p=>flags.get(p.key)||0, front, toggle, get on(){ return on; }, get filtering(){ return on&&!!filter; }, get hidden(){ return hidden; }, get running(){ return running&&!stopped; }, same:(a,b)=>mine(a)&&mine(b)&&shotOf(a)===shotOf(b),
  clear(){ if(!filter) return false; filter=''; return true; },
  // 포토잼이 내보낸 사진. 이름을 바꿔 내보내도 연사로 묶지 않게 기억한다. 다른 기기에서는 파일에 적힌 이름(Software)으로 안다
  made(k){ const r={v:VERSION,ours:1}; seen.set(k,r); write('seen',[[k,r]]); },
  // 옮긴 사진은 표시와 잰 값이 따라가고, 지운 사진의 것은 버린다. left: 원본도 그대로 있으면 양쪽에 둔다
  move(a,b,left){ const go=(m,s)=>{ const v=m.get(a); v===undefined?m.delete(b):m.set(b,v); if(!left) m.delete(a); write(s,[[b,v],...(left?[]:[[a,undefined]])]); }; go(flags,'flags'); if(!left) for(const l of steps) for(const x of l) if(x[0]===a) x[0]=b; recall().then(()=>go(seen,'seen')); },
  gone(k){ emptied=true; told=''; steps.forEach((l,i)=>{ steps[i]=l.filter(x=>x[0]!==k); }); for(let i=steps.length;i--;) if(!steps[i].length) steps.splice(i,1); if(flags.delete(k)) write('flags',[[k,undefined]]); if(seen.delete(k)) write('seen',[[k,undefined]]); },
  state:()=>({on,running,left:left().length,blank:blank.size,groups:groups.map(g=>({n:g.shots.length,stack:g.stack,best:g.best?.p.name})),flags:[...flags]}) };
};

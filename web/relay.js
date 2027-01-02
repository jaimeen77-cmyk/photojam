// 이어 쓰기: 시놀로지에 있는 사진의 보정값과 별점을 시놀로지에 함께 두어 PC, 휴대폰, 시놀로지의 웹 버전에서 이어서 쓴다. 원본 파일은 건드리지 않는다.
// 사진이 있는 폴더마다 숨은 폴더(.photojam)를 만들고, 기기마다 제 파일 하나에만 쓴다. 여러 기기가 함께 써도 서로 덮어쓰지 않는다. 읽을 때는 같은 계정으로 쓴 모든 기기의 파일을 모아 사진의 항목마다 가장 나중 것을 쓴다.
//   파일: {v:1, photos:{사진 이름:{size: 원본 크기, 항목:{t: 고친 때, v: 값(null이면 지움)}}}}. 값이 크면 v 대신 at을 적고 따로 둔다
//   항목은 fields로 정한다. 사진마다 기억하는 값을 새로 이어 쓰려면 fields에 하나 더하고, 바뀔 때 touch를 부른다
//     {pack(값): 파일에 적을 모양(null이면 지움), open(적힌 것): 쓸 수 있는 값, sign(적힌 것): 바뀌었는지 볼 글, read(이름,크기): 이 기기의 값(없으면 undefined), write(이름,값,크기): 다른 기기에서 온 값을 이 기기에 넣기}
//   사진의 이름(key)은 시놀로지의 경로다. /로 시작하지 않으면(PC 폴더, Synology Photos에서 연 것) 이어 쓰지 않는다
(root=>{
const BIG=8000, hash=s=>{ let a=0xdeadbeef, b=0x41c6ce57; for(let i=0;i<s.length;i++){ const c=s.charCodeAt(i); a=Math.imul(a^c,2654435761); b=Math.imul(b^c,1597334677); } a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909); b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909); return (4294967296*(2097151&b)+(a>>>0)).toString(36); };
const cut=key=>{ const i=key.lastIndexOf('/'); return [key.slice(0,i),key.slice(i+1)]; }, obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);

// api: {list(폴더): [{name,size,time}], read(폴더,이름): 글, write(폴더,이름,글): {size,time}}, store: {get,put,keys} 이 기기의 저장소, on(): 켜져 있는지, said(): 상태가 바뀌었을 때
const Relay=({api,store,fields,on,said=()=>{},now=Date.now,wait=3000})=>{
const names=Object.keys(fields), photos=new Map(), mine=new Map(), had=new Set(), dirty=new Set(), jobs=new Map(), lines=new Map(), timers=new Map(), checked=new Map(); // photos: 폴더 → 사진 이름과 크기, mine: 아직 적은 적 없는 이 기기의 값이 있을 수 있는 폴더 → 이름들, had: 기록이 있는 폴더
let who='', ready=false, me='', pending=new Map(), pendT=0, trouble='', last=0;
const sid=d=>'relay:'+who+':'+d, load=async d=>({own:{},seen:{},spare:{},files:{},dirty:false,n:0,...await store.get(sid(d))}); // own: 이 기기 파일의 내용, seen: 이 기기의 값 {항목:[고친 때, 표시]}, spare: 사진이 목록에 없어 아직 쓰지 못한 기록, files: 읽어 본 파일들
// 폴더마다 한 번에 하나씩 고친다. 통신하는 동안에는 잡아 두지 않는다
const lock=(d,f)=>{ const k=sid(d), r=(lines.get(k)||Promise.resolve()).then(async()=>{ const s=await load(d); drain(d,s); const v=await f(s); await store.put(k,s); had.add(d); s.dirty?dirty.add(d):dirty.delete(d); return v; }); const q=r.catch(()=>{}); lines.set(k,q); q.then(()=>{ if(lines.get(k)===q) lines.delete(k); }); return r; };
const sign=(f,j)=>hash(f.sign?f.sign(j):JSON.stringify(j)), seenOf=(s,n,size)=>{ const r=s.seen[n]; return r&&(r.size===size||r.size===undefined||size===undefined)?r:null; };

// 이 기기에서 바뀐 값을 적는다. soft: 사람이 고친 것이 아니라 열면서 정리된 값이라, 다른 기기에서 나중에 고친 것을 이기지 못하게 한다
function write(s,n,k,j,size,soft){ const was=seenOf(s,n,size), old=was?.[k], h=sign(fields[k],j); if(old?old[1]===h:j===null) return;
  const t=soft?(old?.[0]||0)+1:Math.max(now(),(old?.[0]||0)+1); s.seen[n]={...was,size:size??was?.size,[k]:[t,h]}; const o=s.own[n]; s.own[n]={...(o&&(o.size===size||size===undefined||o.size===undefined)?o:{}),size:size??o?.size,[k]:{t,v:j}}; s.dirty=true; s.n++; }
function drain(d,s){ const l=pending.get(d); if(!l) return; pending.delete(d); for(const [n,k,j,size,soft] of l) write(s,n,k,j,size,soft); }
function flush(){ clearTimeout(pendT); pendT=0; return Promise.all([...pending.keys()].map(d=>lock(d,()=>{}).then(()=>{ if(dirty.has(d)) soon(d); }))).catch(console.error); }
const soon=(d,ms=wait)=>{ clearTimeout(timers.get(d)); timers.set(d,setTimeout(()=>{ timers.delete(d); sync(d); },ms)); };
function touch(key,k,v,size,soft=false){ if(!who||key[0]!=='/') return; const [d,n]=cut(key), j=v==null?null:fields[k].pack(v); if(!pending.has(d)) pending.set(d,[]); pending.get(d).push([n,k,j,size,soft]); const p=photos.get(d); if(p&&size!==undefined) p.set(n,size); pendT||=setTimeout(flush,200); }

// 다른 기기의 기록(r)이 이 기기의 값보다 나중이면 넣는다. 그 사진이 목록에 없거나 크기가 다르면 두었다가 보이면 쓴다
async function take(d,s,n,k,r,size){ const have=photos.get(d)?.get(n), old=seenOf(s,n,have)?.[k]; if(have===undefined||size!==undefined&&size!==have){ const x=s.spare[n]; if(!x?.[k]||x[k].t<r.t||x.size!==size) s.spare[n]={...(x?.size===size?x:{}),size,[k]:{t:r.t,v:r.v}}; return; }
  if(r.t<=(old?.[0]||0)) return; const f=fields[k], v=r.v===null?null:f.open(r.v); if(v===undefined) return; const h=sign(f,v===null?null:f.pack(v)); s.seen[n]={...seenOf(s,n,have),size:have,[k]:[r.t,h]};
  if(s.own[n]?.[k]&&s.own[n][k].t<r.t){ delete s.own[n][k]; if(!names.some(q=>s.own[n][q])) delete s.own[n]; } // 이긴 기록은 그 기기의 파일에 있으니 여기서는 뺀다
  if(old?old[1]!==h:v!==null) await f.write(d+'/'+n,v,have); }
const parse=text=>{ let j; try{ j=JSON.parse(text); }catch{ return null; } return j?.v===1&&obj(j.photos)?j.photos:null; };
const records=function*(l){ for(const [n,r] of Object.entries(l)) if(obj(r)) for(const k of names){ const x=r[k]; if(obj(x)&&Number.isFinite(x.t)&&x.t>0) yield [n,k,x,Number.isFinite(x.size??r.size)?x.size??r.size:undefined]; } };

async function pass(d){
  await lock(d,async s=>{ const l=mine.get(d), p=photos.get(d); if(l&&p) for(const n of [...l]){ if(!p.has(n)) continue; l.delete(n); const size=p.get(n); for(const k of names) if(!seenOf(s,n,size)?.[k]){ const v=await fields[k].read(d+'/'+n,size); if(v!=null) write(s,n,k,fields[k].pack(v),size,true); } } if(l&&!l.size) mine.delete(d); // 이 기능이 생기기 전에 한 보정과 별점. 언제 했는지 몰라서 가장 오래된 것으로 친다
    for(const [n,k,r,size] of [...records(s.spare)]) if(p?.has(n)){ if(size===undefined||size===p.get(n)){ delete s.spare[n][k]; await take(d,s,n,k,r,size); if(!names.some(q=>s.spare[n]?.[q])) delete s.spare[n]; } } });
  if(!ready||!on()) return;
  const s=await load(d), list=await api.list(d), got=[];
  for(const f of list){ if(f.name.includes('-')) continue; const old=s.files[f.name]; if(old&&old.size===f.size&&old.time===f.time) continue; const l=parse(await api.read(d,f.name)); if(!l) continue; const out=[];
    for(const [n,k,r,size] of records(l)){ if(r.at===undefined){ if(r.v!==undefined) out.push([n,k,{t:r.t,v:r.v},size]); continue; }
      if(r.t<=(s.seen[n]?.[k]?.[0]||0)||!/^[a-z0-9]+$/.test(r.at)) continue; let b; try{ b=JSON.parse(await api.read(d,f.name+'-'+r.at)); }catch(e){ if(e.nas&&typeof e.nas.code!=='number') throw e; } if(obj(b)&&b.v!==undefined) out.push([n,k,{t:r.t,v:b.v},size]); }
    got.push([f,out]); }
  await lock(d,async s=>{ for(const [f,l] of got){ for(const [n,k,r,size] of l){
        if(f.name===me&&!(s.own[n]?.[k]?.t>=r.t)&&!(s.seen[n]?.[k]?.[0]>r.t)){ s.own[n]={...s.own[n],size,[k]:r}; s.n++; } // 이 기기의 기록을 잃었으면 시놀로지에 남은 것에서 되찾는다. 그대로 쓰면 전에 적은 것이 지워진다
        await take(d,s,n,k,r,size); } s.files[f.name]={size:f.size,time:f.time}; } });
  await send(d); last=Date.now(); }
async function send(d){ const {own,n,isDirty}=await lock(d,s=>({own:structuredClone(s.own),n:s.n,isDirty:s.dirty})); if(!isDirty) return; const out={}, big=[];
  for(const [p,r] of Object.entries(own)){ out[p]={size:r.size}; for(const k of names) if(r[k]){ const {t,v,at}=r[k], j=at===undefined&&JSON.stringify(v); if(j&&j.length>BIG){ const at=hash(p+'|'+k); await api.write(d,me+'-'+at,JSON.stringify({t,v})); big.push([p,k,t,at]); out[p][k]={t,at}; } else out[p][k]=at===undefined?{t,v}:{t,at}; } }
  const f=await api.write(d,me,JSON.stringify({v:1,photos:out})+' '.repeat(n%61)); // 파일의 날짜는 초까지만 나온다. 잇달아 고쳐도 다른 기기가 알아채게 크기를 바꾼다
  await lock(d,s=>{ for(const [p,k,t,at] of big) if(s.own[p]?.[k]?.t===t) s.own[p][k]={t,at}; if(f) s.files[me]={size:f.size,time:f.time}; if(s.n===n) s.dirty=false; }); if(dirty.has(d)) soon(d); }
// 한 폴더를 맞춘다. 이미 하고 있으면 끝난 뒤에 한 번 더 한다
let busy=0; const queue=[]; const turn=()=>{ while(busy<2&&queue.length){ busy++; queue.shift()().finally(()=>{ busy--; turn(); }); } };
function sync(d,first){ const j=jobs.get(d); if(j){ if(!j.started) return j.done; return j.again??=j.done.then(()=>sync(d,first)); } const me={started:false}; jobs.set(d,me); if(!who) { jobs.delete(d); return Promise.resolve(); }
  me.done=new Promise(ok=>{ queue[first?'unshift':'push'](async()=>{ me.started=true; let bad=''; try{ await pass(d); checked.set(d,Date.now()); }catch(e){ bad=e.nas?.code??'failed'; if(!e.nas) console.error(e); } jobs.delete(d); if(bad!==trouble||!bad){ trouble=bad; said(); } ok(!bad); }); turn(); }); return me.done; }

const api2={
  // 처음 한 번. keys: 이 기기에 보정값이나 별점이 있는 사진들
  async start(keys){ me=await store.get('relay-me'); if(!/^[a-z0-9]{12}$/.test(me||'')){ me=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>(b%36).toString(36)).join(''); await store.put('relay-me',me); }
    for(const key of keys) if(key[0]==='/'){ const [d,n]=cut(key); if(!mine.has(d)) mine.set(d,new Set()); mine.get(d).add(n); } },
  // 시놀로지에 연결했거나 끊었을 때. 계정이 다르면 따로 기억한다
  async account(name,ok){ const w=String(name||'').toLowerCase(), was=ready; if(w!==who){ await flush(); who=w; had.clear(); dirty.clear(); checked.clear(); const at=sid(''); for(const k of w?await store.keys():[]) if(String(k).startsWith(at)){ const d=k.slice(at.length); had.add(d); if((await store.get(k))?.dirty) dirty.add(d); } } ready=!!ok&&!!me; if(ready&&!was) for(const d of new Set([...dirty,...[...photos.keys()].filter(d=>had.has(d)||mine.has(d))])) sync(d); },
  // 폴더를 읽었을 때. side: 그 폴더에 이어 쓰기 기록이 있는지
  folder(d,items,side){ photos.set(d,new Map(items.map(p=>[p.name,p.size]))); if(side) had.add(d); if(had.has(d)||mine.has(d)) sync(d); },
  // 사진을 열기 직전에 그 폴더의 기록을 확인한다. 방금 확인했으면 바로 끝난다
  look(key,size){ if(!who||key[0]!=='/') return Promise.resolve(); const [d,n]=cut(key), p=photos.get(d)||new Map(), had=p.get(n)===size; photos.set(d,p.set(n,size)); return had&&Date.now()-(checked.get(d)||0)<5000?Promise.resolve():sync(d,true); },
  touch, flush,
  // 사진을 다른 곳으로 옮겼다. 기록은 남겨 두어, 나중에 같은 자리로 돌아오면 다시 쓴다
  left(key){ if(!who||key[0]!=='/') return; const [d,n]=cut(key); photos.get(d)?.delete(n); mine.get(d)?.delete(n); lock(d,s=>{ delete s.seen[n]; if(s.own[n]) s.spare[n]=Object.fromEntries(Object.entries(s.own[n]).filter(([k,r])=>!r?.at)); }).catch(console.error); },
  // 앱으로 돌아왔거나 인터넷이 다시 됐을 때. 폴더가 아주 많으면 기록이 있는 폴더만 본다
  again(all=true){ const l=new Set(dirty); if(all) for(const d of photos.keys()) if(photos.size<=30||had.has(d)) l.add(d); for(const d of l) sync(d); },
  get state(){ return {trouble,last,waiting:dirty.size+pending.size}; },
};
return api2; };

// 보정값을 적을 모양으로 바꾸고 되돌린다. 처음 값과 같은 것은 적지 않는다. zero(): 처음 값, limit: {막대 이름:[최소,최대]}
Relay.edits=(zero,limit)=>{ const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  // 다른 기기가 쓴 파일이라 그대로 믿지 않는다. 꼴이 다른 값은 버리고, 글에서 화면을 바꿀 수 있는 글자를 뺀다
  const scrub=v=>typeof v==='string'?v.replace(/[<>"]/g,''):Array.isArray(v)?v.map(scrub):obj(v)?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,scrub(x)])):v;
  const fits=(k,v,z)=>typeof z==='number'?typeof v==='number':typeof z==='string'?typeof v==='string':Array.isArray(z)?Array.isArray(v):k==='crop'?obj(v)&&['x','y','w','h'].every(q=>Number.isFinite(v[q])):true;
  return { pack(e){ const z=zero(), p={}; for(const k of Object.keys(e.p).sort()) if(!same(e.p[k],z[k])) p[k]=e.p[k]; return JSON.parse(JSON.stringify({p,...(e.find&&{find:e.find}),...(e.fresh&&{fresh:e.fresh})})); },
    open(j){ if(!obj(j)||!obj(j.p)) return undefined; const z=zero(), p={...z}; for(const [k,v] of Object.entries(scrub(j.p))) if(k!=='__proto__'&&fits(k,v,z[k])) p[k]=limit[k]&&typeof v==='number'?Math.max(limit[k][0],Math.min(limit[k][1],v)):v; return {p,...(Array.isArray(j.find)&&{find:scrub(j.find)}),...((j.fresh===true||Array.isArray(j.fresh))&&{fresh:scrub(j.fresh)})}; },
    sign:j=>JSON.stringify(j&&{...j,p:{...j.p,log:0}}) }; }; // 적용한 순서(log)만 다르면 같은 보정이다
Relay.stars={pack:n=>n,open:n=>Number.isInteger(n)&&n>=0&&n<=5?n:undefined};
if(typeof module==='object'&&module.exports) module.exports=Relay; else root.PhotojamRelay=Relay;
})(globalThis);

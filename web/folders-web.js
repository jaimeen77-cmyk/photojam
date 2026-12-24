// 웹 버전에서 이 기기의 사진을 작업 폴더로 쓴다. PC 앱의 photojamPC.local과 같은 모양을 돌려준다. 브라우저가 허락하는 만큼만 되므로 세 가지로 나뉜다
//   live: https로 연 PC의 크롬과 엣지. 폴더를 기억하고, 하위 폴더까지 읽고, 원본이 있는 폴더에 저장한다
//   그 밖의 PC: 폴더를 고르면 그 안의 파일을 받아 읽기만 한다. 브라우저가 폴더를 기억하지 못해서 새로고침하면 다시 골라야 한다
//   휴대폰: 사진 앱에서 고른 사진을 한곳에 모아 읽기만 한다. 역시 새로고침하면 다시 고른다
self.PhotojamFoldersWeb=(phone,live=!phone&&!!self.isSecureContext&&'showDirectoryPicker' in self)=>{
const PHOTO=/\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i, PLAIN=/\.(jpe?g|png|webp|avif|bmp|gif|heic|heif)$/i, shows=n=>PHOTO.test(n)||PhotojamSynology.movie(n), KEY='photojam-webfolder'+photojamNS, PICKED='고른 사진';
const say=(t,o)=>Object.assign(new Error(t),{say:true,...o}), base=p=>p.slice(p.lastIndexOf('/')+1), up=p=>p.slice(0,Math.max(0,p.lastIndexOf('/')));
let state={dirs:[],dir:'',on:false}; const roots=new Map(); // roots: 작업 폴더의 이름 → live면 폴더 핸들, 아니면 {경로: File}
const db=(mode,fn)=>new Promise((ok,no)=>{ const o=indexedDB.open('photojam-dirs'+photojamNS,1); o.onupgradeneeded=()=>o.result.createObjectStore('d'); o.onerror=()=>no(o.error);
  o.onsuccess=()=>{ const t=o.result.transaction('d',mode), q=fn(t.objectStore('d')); t.oncomplete=()=>{ o.result.close(); ok(q.result); }; t.onerror=t.onabort=()=>{ o.result.close(); no(t.error); }; }; });
const keep=()=>{ if(live) localStorage.setItem(KEY,JSON.stringify(state)); };
const loaded=live?(async()=>{ try{ const s=JSON.parse(localStorage.getItem(KEY)), names=await db('readonly',s=>s.getAllKeys()), all=await db('readonly',s=>s.getAll()); names.forEach((n,i)=>roots.set(n,all[i]));
  if(s) state={...s,dirs:s.dirs.filter(d=>roots.has(d.dir))}; if(!roots.has(state.dir)){ state.dir=''; state.on=false; } }catch(e){ console.error(e); } })():Promise.resolve();
const info=async()=>{ await loaded; return {dirs:state.dirs.map(d=>({...d})),dir:state.dir,at:state.dirs.find(d=>d.dir===state.dir)?.at||state.dir,on:state.on,saveDir:false}; };
const put=(dir,at)=>{ const l=state.dirs, d=l.find(x=>x.dir===dir); if(d) d.at=at||d.at; else l.push({dir,at:at||dir}); state.dir=dir; state.on=true; keep(); };
const rootOf=p=>{ const r=p.split('/')[0]; if(!roots.has(r)) throw say('이 폴더를 다시 추가해 주세요.'); return roots.get(r); };

// 브라우저를 다시 켜면 폴더를 볼 허락이 풀린다. 단추를 누른 바로 뒤에만 다시 물을 수 있다
async function allow(h,mode='read'){ if(await h.queryPermission({mode})==='granted') return; let r=''; try{ r=await h.requestPermission({mode}); }catch{}
  if(r!=='granted') throw say(mode==='read'?'브라우저를 다시 켜서 폴더를 볼 허락이 풀렸어요.':'이 폴더에 저장하려면 브라우저가 묻는 창에서 허락해 주세요.',{again:'다시 허락하기'}); }
const gone=e=>{ throw e.name==='NotFoundError'?say('파일이나 폴더를 찾지 못했어요. 옮겼거나 지워졌으면 새로고침을 눌러 주세요.'):e; };
async function dirAt(p){ let h=rootOf(p); await allow(h); for(const n of p.split('/').slice(1)) h=await h.getDirectoryHandle(n).catch(gone); return h; }
const fileAt=async p=>{ if(!live){ const f=rootOf(p)[p]; if(!f) throw say('파일을 찾지 못했어요. 폴더를 다시 추가해 주세요.'); return f; } return (await(await dirAt(up(p))).getFileHandle(base(p)).catch(gone)).getFile(); };
// 이름 그대로 넣는다. 같은 이름이 있으면 덮어쓰지 않고, 온전히 들어갔는지 확인한다. 브라우저는 파일 날짜를 정하지 못해서 넣은 날짜가 된다
async function add(dir,name,b){ if(!name||/[\\/:*?"<>|\0-\x1f]/.test(name)) throw say('이 폴더에 쓸 수 없는 이름이에요.'); await allow(rootOf(dir),'readwrite'); const d=await dirAt(dir);
  try{ await d.getFileHandle(name); return {error:'exists'}; }catch(e){ if(e.name==='TypeMismatchError') return {error:'exists'}; if(e.name!=='NotFoundError') throw e; }
  const h=await d.getFileHandle(name,{create:true}); let w; try{ w=await h.createWritable(); await w.write(b); await w.close(); if((await h.getFile()).size!==(b.size??b.length)) throw new Error('short'); return {ok:name}; }
  catch(e){ await w?.abort().catch(()=>{}); await d.removeEntry(name).catch(()=>{}); if(e.name==='QuotaExceededError') return {error:'full'}; if(e.name==='NoModificationAllowedError') return {error:'locked'}; throw e; } }
// 원본을 지운다. 브라우저는 휴지통으로 보내지 못하므로, 새 자리에 온전히 들어간 뒤에만 부른다
async function away(path){ await allow(rootOf(path),'readwrite'); await(await dirAt(up(path))).removeEntry(base(path)).catch(gone); return {ok:true}; }
async function move(path,dir){ const from=await dirAt(up(path)); if(await from.isSameEntry(await dirAt(dir))) return {error:'same-dir'}; await allow(rootOf(path),'readwrite'); // 겹친 작업 폴더로 같은 곳을 두 번 열어 두었을 수 있다
  const r=await add(dir,base(path),await fileAt(path)); if(r.error) return r;
  try{ return await away(path); }catch(e){ await(await dirAt(dir)).removeEntry(base(path)).catch(()=>{}); throw e; } } // 원본을 지우지 못했으면 새로 넣은 것을 치운다
// 브라우저는 윈도우 휴지통에 넣지 못해서, 작업 폴더 안의 이 폴더로 옮긴다. #으로 시작하는 폴더는 목록에 나오지 않는다
const BIN='#포토잼 휴지통';
async function trash(path){ const root=path.split('/')[0], n=base(path), dot=n.lastIndexOf('.'), cut=dot>0?dot:n.length, f=await fileAt(path); await allow(rootOf(path),'readwrite'); await rootOf(path).getDirectoryHandle(BIN,{create:true});
  for(let i=1;;i++){ const to=i>1?n.slice(0,cut)+' ('+i+')'+n.slice(cut):n, r=await add(root+'/'+BIN,to,f); if(r.error==='exists') continue; if(r.error) return r;
    try{ return await away(path); }catch(e){ await(await dirAt(root+'/'+BIN)).removeEntry(to).catch(()=>{}); throw e; } } }
const https=location.port==='5000'?'https://'+location.hostname+':5001/photojam':'https로 시작하는 주소';
const stuck=live?'':phone?'휴대폰 브라우저는 고른 사진을 읽기만 할 수 있어요.':self.isSecureContext?'이 브라우저는 PC 폴더를 읽기만 할 수 있어요. PC의 크롬이나 엣지로 열어 주세요.':'http 주소에서는 PC 폴더를 읽기만 할 수 있어요. '+https+'로 열어 주세요.'; // PC 폴더의 사진을 옮길 수 없는 까닭
const item=(path,f)=>({name:base(path),size:f.size,time:f.lastModified/1000,ref:{path,pc:true}});
const choose=set=>new Promise(ok=>{ const i=document.createElement('input'); i.type='file'; i.multiple=true; set(i); i.hidden=true; document.body.append(i); const end=l=>{ i.remove(); ok(l); }; i.onchange=()=>end([...i.files]); i.oncancel=()=>end(null); i.click(); });
const hidden=p=>p.split('/').some(n=>/^[.$@#]/.test(n));

// RAW 안에 카메라가 넣어 둔 JPEG를 꺼낸다. TIFF 계열(ARW, RW2, DNG, NEF, CR2 등)만 된다. desktop/local.js의 preview와 같은 규칙
async function preview(f,big){
  const read=async(at,n)=>{ if(at<0||n<0||at+n>f.size) throw new Error('range'); return new DataView(await f.slice(at,at+n).arrayBuffer()); }, h=await read(0,8), m=h.getUint16(0); if(m!==0x4949&&m!==0x4d4d) return null;
  const le=m===0x4949, u16=(b,o)=>b.getUint16(o,le), u32=(b,o)=>b.getUint32(o,le), todo=[u32(h,4)], seen=new Set(), jpegs=[]; let turn=1;
  while(todo.length&&seen.size<12){ const at=todo.shift(); if(!at||seen.has(at)) continue; seen.add(at);
    try{ const n=u16(await read(at,2),0), b=await read(at+2,n*12+4); let start=0, len=0;
      for(let i=0;i<n;i++){ const o=i*12, tag=u16(b,o), type=u16(b,o+2), c=u32(b,o+4), v=type===3?u16(b,o+8):u32(b,o+8);
        if(tag===0x112&&seen.size===1) turn=v; else if(tag===0x201) start=v; else if(tag===0x202) len=v; else if(tag===0x2e&&c>4){ start=v; len=c; }
        else if(tag===0x14a){ if(c===1) todo.push(v); else { const s=await read(v,Math.min(c,8)*4); for(let k=0;k<s.byteLength;k+=4) todo.push(u32(s,k)); } } }
      if(start&&len) jpegs.push([start,len]); todo.push(u32(b,n*12));
    }catch(e){ if(e.message!=='range') throw e; } }
  jpegs.sort((a,b)=>a[1]-b[1]); const p=jpegs.find(j=>j[1]>(big?60000:30000))||jpegs.at(-1); if(!p) return null;
  const d=await read(...p); return d.getUint16(0)===0xffd8?{data:new Uint8Array(d.buffer),turn}:null;
}

return { info, name:phone?'휴대폰':'PC', show:null, readOnly:!live, stuck, ...(live&&{move,away,trash,binText:'PC의 사진은 작업 폴더 안의 ‘'+BIN+'’ 폴더에서',put:(name,b,dir)=>add(dir,name,b),take:(f,dir)=>add(dir,f.name,f)}), // 옮기기와 끌어다 놓기 (arrange.js)
  async pick(){ await loaded;
    if(live){ let h; try{ h=await showDirectoryPicker({id:'photojam',mode:'read'}); }catch(e){ if(e.name==='AbortError') return null; throw e; }
      let dir=''; for(const [n,o] of roots) if(await h.isSameEntry(o)) dir=n; if(!dir){ const n=(h.name||'').replace(/[\\/]/g,'')||'드라이브'; dir=n; for(let i=2;roots.has(dir);i++) dir=n+' ('+i+')'; await db('readwrite',s=>s.put(h,dir)); }
      roots.set(dir,h); put(dir); return info(); }
    if(phone){ const l=await choose(i=>{ i.accept='image/*'; }); if(!l?.length) return null; const all=roots.get(PICKED)||{};
      // 이름이 같아도 다른 사진이면 번호를 붙인다. 같은 사진을 또 고르면 하나만 둔다
      for(const f of l){ const dot=f.name.lastIndexOf('.'), a=dot>0?f.name.slice(0,dot):f.name, b=dot>0?f.name.slice(dot):''; for(let i=1;;i++){ const p=PICKED+'/'+a+(i>1?' ('+i+')':'')+b, o=all[p]; if(o&&(o.size!==f.size||o.lastModified!==f.lastModified)) continue; all[p]=f; break; } }
      roots.set(PICKED,all); put(PICKED); return info(); }
    const l=await choose(i=>{ i.webkitdirectory=true; }); if(!l) return null; if(!l.length) throw say('고른 폴더가 비어 있어요.');
    const dir=l[0].webkitRelativePath.split('/')[0], all={}; for(const f of l) if(shows(f.name)&&!hidden(f.webkitRelativePath.slice(dir.length+1))) all[f.webkitRelativePath]=f; if(!Object.keys(all).length) throw say('이 폴더에는 열 수 있는 사진이 없어요.');
    roots.set(dir,all); put(dir,dir); return info(); },
  at:async(dir,at)=>put(dir,at), on:async on=>{ state.on=on; keep(); },
  async drop(dir){ roots.delete(dir); state.dirs=state.dirs.filter(d=>d.dir!==dir); if(state.dir===dir){ state.dir=''; state.on=false; } keep(); if(live) await db('readwrite',s=>s.delete(dir)); },
  async scan(path){
    if(!live){ const folders=new Map(), items=[], all=rootOf(path); for(const p in all) if(p.startsWith(path+'/')){ const rest=p.slice(path.length+1), i=rest.indexOf('/'); if(i<0) items.push(item(p,all[p])); else folders.set(rest.slice(0,i),{id:path+'/'+rest.slice(0,i),name:rest.slice(0,i)}); } return {folders:[...folders.values()],items}; }
    const h=await dirAt(path), folders=[], files=[], items=[]; for await(const [n,e] of h.entries()){ if(hidden(n)) continue; if(e.kind==='directory'){ if(n!=='System Volume Information') folders.push({id:path+'/'+n,name:n}); } else if(shows(n)) files.push(e); }
    for(let i=0;i<files.length;i+=32) items.push(...(await Promise.all(files.slice(i,i+32).map(e=>e.getFile().then(f=>item(path+'/'+e.name,f),()=>null)))).filter(Boolean)); return {folders,items}; },
  async thumb(path,big){ const f=await fileAt(path); if(!PLAIN.test(path)){ const p=await preview(f,big).catch(()=>null); if(p) return p; if(shows(path)) return null; } return {data:f,turn:0}; },
  part:async(path,at,n)=>new Uint8Array(await(await fileAt(path)).slice(at,at+n).arrayBuffer()),
  open:async path=>({name:base(path),data:await fileAt(path)}),
  // 저장할 허락은 단추를 누른 바로 뒤에 받아 둔다. 사진을 다 만든 뒤에는 브라우저가 묻지 못한다
  ready:async path=>allow(rootOf(path),'readwrite'),
  async save(name,b,dir){ await allow(rootOf(dir),'readwrite'); const d=await dirAt(dir), n=PhotojamSynology.safeName(name), dot=n.lastIndexOf('.');
    for(let i=1;;i++){ const to=i>1?n.slice(0,dot)+' ('+i+')'+n.slice(dot):n; try{ await d.getFileHandle(to); continue; }catch(e){ if(e.name==='TypeMismatchError') continue; if(e.name!=='NotFoundError') throw e; } // 이미 있는 파일은 덮어쓰지 않는다
      const w=await(await d.getFileHandle(to,{create:true})).createWritable(); try{ await w.write(b); await w.close(); }catch(e){ await w.abort().catch(()=>{}); await d.removeEntry(to).catch(()=>{}); throw e; } return to; } },
};
};

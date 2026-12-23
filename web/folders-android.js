// 휴대폰 안의 작업 폴더. PC 앱의 photojamPC.local과 같은 모양을 돌려준다. 실제 일은 FoldersPlugin.java가 맡는다
self.PhotojamFoldersAndroid=(cap,stage)=>{
const PHOTO=/\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i, KEY='photojam-folder';
const load=()=>{ try{ return JSON.parse(localStorage.getItem(KEY))||{}; }catch{ return {}; } }, set=o=>localStorage.setItem(KEY,JSON.stringify({...load(),...o}));
const call=(m,o={})=>cap.nativePromise('Folders',m,{tree:load().tree,...o}), discard=file=>cap.nativePromise('Nas','discard',{file}).catch(()=>{});
const info=async()=>{ const {dir='',at='',on=false}=load(); return {dir,at,on,saveDir:false}; };
return { info, name:'휴대폰', show:null,
  label:p=>p.replace(/^[^/]+\/?/,'')||'내장 저장공간',
  async pick(){ const old=load(); let r; try{ r=await call('pick',old.dir?{at:old.dir}:{}); }catch(e){ if(e.code==='folder-kind') throw Object.assign(new Error('휴대폰 저장공간에 있는 폴더를 골라 주세요. 다운로드는 왼쪽 메뉴의 기기 이름에서 들어가 주세요.'),{say:true}); throw e; }
    if(!r?.dir) return null; set({tree:r.tree,dir:r.dir,at:r.dir,on:true}); return info(); },
  at:async at=>set({at}), on:async on=>set({on}),
  async scan(path){ const {list}=await call('scan',{path}), l=list.filter(f=>!/^\./.test(f.name));
    return { folders:l.filter(f=>f.dir).map(f=>({id:f.path,name:f.name})), items:l.filter(f=>!f.dir&&PHOTO.test(f.name)).map(f=>({name:f.name,size:f.size,time:f.time,ref:{path:f.path,pc:true}})) }; },
  async thumb(path){ const {data}=await call('thumb',{path}); return new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'}); },
  async open(path){ const {file}=await call('open',{path}); try{ const r=await fetch(cap.convertFileSrc(file)); if(!r.ok) throw new Error('file'); return {name:path.split('/').pop(),data:await r.blob()}; } finally{ discard(file); } },
  async save(name,b,dir){ const file=await stage(b); try{ return (await call('save',{path:dir,name,mime:b.type,file})).path.split('/').pop(); } finally{ discard(file); } }
};
};

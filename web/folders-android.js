// 휴대폰 안의 작업 폴더. PC 앱의 photojamPC.local과 같은 모양을 돌려준다. 실제 일은 FoldersPlugin.java가 맡는다
self.PhotojamFoldersAndroid=(cap,stage)=>{
const PHOTO=/\.(jpe?g|png|webp|avif|bmp|gif|arw|rw2|dng|cr2|cr3|crw|nef|nrw|sr2|srf|raf|orf|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i, KEY='photojam-folder';
const load=()=>{ try{ return JSON.parse(localStorage.getItem(KEY))||{}; }catch{ return {}; } }, set=o=>localStorage.setItem(KEY,JSON.stringify({...load(),...o}));
const dirs=()=>{ const {dirs,dir,at,tree}=load(); return dirs||(dir?[{dir,at,tree}]:[]); }; // 0.6.0은 하나만 기억했다
const put=d=>{ const l=dirs(); set({dirs:l.some(x=>x.dir===d.dir)?l.map(x=>x.dir===d.dir?{...x,...d}:x):[...l,d],dir:d.dir,on:true}); };
const tree=p=>dirs().find(d=>p===d.dir||p.startsWith(d.dir+'/'))?.tree||''; // 그 경로를 허락받은 작업 폴더
const call=(m,o={})=>cap.nativePromise('Folders',m,o.path?{tree:tree(o.path),...o}:o), discard=file=>cap.nativePromise('Nas','discard',{file}).catch(()=>{});
const info=async()=>{ const {dir='',on=false}=load(), l=dirs(); return {dirs:l.map(({dir,at})=>({dir,at})),dir,at:l.find(d=>d.dir===dir)?.at||dir,on,saveDir:false}; };
return { info, name:'휴대폰', show:null,
  label:p=>p.replace(/^[^/]+\/?/,'')||'내장 저장공간',
  async pick(){ const old=load(); let r; try{ r=await call('pick',old.dir?{at:old.dir}:{}); }catch(e){ if(e.code==='folder-kind') throw Object.assign(new Error('휴대폰 저장공간에 있는 폴더를 골라 주세요. 다운로드는 왼쪽 메뉴의 기기 이름에서 들어가 주세요.'),{say:true}); throw e; }
    if(!r?.dir) return null; put({tree:r.tree,dir:r.dir,at:dirs().find(d=>d.dir===r.dir)?.at||r.dir}); return info(); },
  at:async(dir,at)=>put({dir,at}), on:async on=>set({on}),
  // 목록에서 빼고, 안드로이드가 허락한 권한도 돌려준다. 폴더와 사진은 건드리지 않는다
  async drop(dir){ const now=load().dir===dir, l=dirs(), old=l.find(d=>d.dir===dir)?.tree; set({dirs:l.filter(d=>d.dir!==dir),...(now&&{dir:'',on:false})}); await call('drop',{tree:old}).catch(console.error); },
  async scan(path){ const {list}=await call('scan',{path}), l=list.filter(f=>!/^\./.test(f.name));
    return { folders:l.filter(f=>f.dir).map(f=>({id:f.path,name:f.name})), items:l.filter(f=>!f.dir&&(PHOTO.test(f.name)||PhotojamSynology.movie(f.name))).map(f=>({name:f.name,size:f.size,time:f.time,ref:{path:f.path,pc:true}})) }; },
  async thumb(path,big){ const {data}=await call('thumb',big?{path,size:big===true?1280:big}:{path}); // big: true나 긴 변의 픽셀
    return new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'}); },
  async part(path,at,n){ const {data}=await call('part',{path,at,n}); return Uint8Array.from(atob(data),c=>c.charCodeAt(0)); },
  async open(path){ const {file}=await call('open',{path}); try{ const r=await fetch(cap.convertFileSrc(file)); if(!r.ok) throw new Error('file'); return {name:path.split('/').pop(),data:await r.blob()}; } finally{ discard(file); } },
  // 휴대폰의 휴지통. 보낼 수 있는 사진은 {path,uri}로, 없는 사진(안드로이드 10, 사진으로 등록되지 않은 파일)은 uri 없이 준다
  media:async path=>(await call('media',{path})).uri,
  // 안드로이드가 사용자에게 묻는다. 허락하지 않으면 false
  bin:async(uris,on)=>(await call('trash',{uris,on})).ok,
  exists:async path=>(await call('exists',{path})).yes, erase:path=>call('erase',{path}),
  async save(name,b,dir){ const file=await stage(b); try{ return (await call('save',{path:dir,name,mime:b.type,file})).path.split('/').pop(); } finally{ discard(file); } }
};
};

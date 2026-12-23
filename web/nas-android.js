// 안드로이드 앱에서 시놀로지를 쓰게 해 준다. PC 앱의 photojamPC.nas와 같은 모양을 돌려준다.
// 규칙은 synology-core.js, 실제 전송과 암호화는 NasPlugin.java가 맡는다.
self.PhotojamNasAndroid=cap=>{
const {nasService,NasError}=PhotojamSynology, call=(m,o={})=>cap.nativePromise('Nas',m,o), KEY='photojam-nas', CHUNK=1536*1024;
const base64=b=>new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1)); r.onerror=()=>no(r.error); r.readAsDataURL(b); });
const progress=new Map(); let ids=0, listen=null;
cap.addListener?.('Nas','progress',e=>progress.get(e.id)?.(e.got,e.total));
const discard=file=>call('discard',{file}).catch(()=>{});
// 큰 사진은 한꺼번에 넘기면 메모리가 모자라므로 조각으로 넘긴다
async function stage(b){ let file; try{ for(let i=0;i<b.size||!file;i+=CHUNK) file=(await call('stage',{file,data:await base64(b.slice(i,i+CHUNK))})).file; return file; }catch(e){ if(file) discard(file); throw e; } }
const transport=(base,pin)=>({
  close(){},
  async send({method,url,headers,body,onProgress,idle,cut}){
    const o={method,url,headers,idle,cut:cut||0,pin:pin||''}, id=onProgress&&String(++ids); let file;
    try{
      if(body){ o.head=await base64(new Blob([body[0]])); if(body.length>1){ file=o.file=await stage(new Blob([body[1]])); o.tail=await base64(new Blob([body[2]])); } }
      if(id){ o.progress=id; progress.set(id,onProgress); }
      let r; try{ r=await call('send',o); }catch(e){ if(e.code==='cert') throw new NasError('cert',{fingerprint:e.data?.fingerprint||'',changed:!!pin}); throw ['timeout','network','not-https'].includes(e.code)?new NasError(e.code):e; }
      let data; if(r.file){ try{ const f=await fetch(cap.convertFileSrc(r.file)); if(!f.ok) throw new Error('file'); data=await f.blob(); } finally{ discard(r.file); } }
      else data=Uint8Array.from(atob(r.data||''),c=>c.charCodeAt(0));
      const text=data instanceof Blob?await(/json|text/.test(r.type)?data.text():''):new TextDecoder().decode(data);
      return {status:r.status,type:r.type||'',location:r.location,data,text:()=>text};
    } finally{ if(id) progress.delete(id); if(file) discard(file); }
  }
});
const nas=nasService({ load:()=>{ try{ return JSON.parse(localStorage.getItem(KEY)); }catch{ return null; } }, save:n=>localStorage.setItem(KEY,JSON.stringify(n)), canKeep:()=>true, transport, device:'PhotoJam Android',
  seal:async v=>(await call('seal',{text:JSON.stringify(v)})).sealed, unseal:async s=>JSON.parse((await call('unseal',{sealed:s})).text), onProgress:(got,total)=>listen?.(got,total) });
nas.stage=stage; // 휴대폰 폴더에 저장할 때도 쓴다 (folders-android.js)
return {...nas,onProgress:f=>{ listen=f; },send:text=>call('share',{text})};
};

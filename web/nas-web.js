// 시놀로지에 깔아 브라우저로 여는 웹 버전에서 그 시놀로지를 쓰게 해 준다. PC 앱의 photojamPC.nas와 같은 모양을 돌려준다.
// 화면과 DSM의 주소가 같아야만 된다. 그래서 DSM 패키지로 깔아 DSM의 주소 아래에서 연다(scripts/build-spk.sh).
// Web Station처럼 주소나 포트가 다른 곳에 두면 브라우저가 요청을 막는다. 규칙은 synology-core.js가 맡는다.
// 로그인해야 열리고, 작업은 계정마다 따로 둔다. 다른 파일들은 저장소 이름 뒤에 photojamNS를 붙인다. 다른 앱에서는 비어 있다
self.photojamNS='';
if(document.documentElement.dataset.nas==='web'){ const read=(s,k)=>{ try{ return JSON.parse(s.getItem(k))||{}; }catch{ return {}; } }, n=read(localStorage,'photojam-nas'); self.photojamNS='@'+String(read(sessionStorage,'photojam-session').account||(n.secret?n.account:'')||'').toLowerCase(); }
self.PhotojamNasWeb=()=>{
const {nasService,NasError}=PhotojamSynology, KEY='photojam-nas', HERE='https://this-nas'; // 주소는 늘 지금 열린 곳이라 이름표만 둔다
// DSM에 로그인해 둔 쿠키와 섞이지 않게 쿠키는 보내지 않고, 로그인 번호(sid)는 요청에 직접 넣는다
const transport=()=>{ const all=new AbortController(); return {
  close(){ all.abort(); },
  async send({method,url,headers,body,onProgress,idle=60000,cut}){
    const {Cookie,...h}=headers; url=url.replace(/^https?:\/\/[^/]+/,''); if(Cookie&&/^multipart/.test(h['Content-Type'])) url+='&_sid='+encodeURIComponent(Cookie.replace(/^id=/,''));
    const stop=new AbortController(), quit=()=>stop.abort(); let late=false, timer; const wait=()=>{ clearTimeout(timer); timer=setTimeout(()=>{ late=true; quit(); },idle); };
    all.signal.aborted?quit():all.signal.addEventListener('abort',quit);
    try{
      // 올릴 때는 얼마나 갔는지 알 수 없어서, 크기에 맞춰 넉넉히 기다린다(초당 100KB)
      const data=body&&new Blob(body); if(data) idle+=data.size/100; wait();
      const r=await fetch(url,{method,headers:h,body:data,credentials:'omit',cache:'no-store',signal:stop.signal});
      const type=r.headers.get('content-type')||'', total=+r.headers.get('content-length')||0, parts=[], rd=r.body?.getReader(); let got=0;
      for(;rd;){ wait(); const {done,value}=await rd.read(); if(done) break; parts.push(value); got+=value.length; onProgress?.(got,total); if(cut&&got>=cut){ rd.cancel().catch(()=>{}); break; } }
      const out=new Blob(parts), text=/json|text/.test(type)?await out.text():'';
      return {status:r.status,type,data:out,text:()=>text};
    }catch(e){ if(e instanceof NasError) throw e; throw new NasError(late?'timeout':'network',{detail:e?.message}); }
    finally{ clearTimeout(timer); all.signal.removeEventListener('abort',quit); }
  }
}; };
// 비밀번호는 꺼낼 수 없는 열쇠로 암호화해 이 브라우저에만 둔다. https가 아니면 브라우저가 암호화를 막아서 저장하지 않는다
const canKeep=()=>!!(self.isSecureContext&&self.crypto?.subtle&&self.indexedDB);
const store=(mode,fn)=>new Promise((ok,no)=>{ const o=indexedDB.open('photojam-key',1); o.onupgradeneeded=()=>o.result.createObjectStore('k'); o.onerror=()=>no(o.error);
  o.onsuccess=()=>{ const t=o.result.transaction('k',mode), q=fn(t.objectStore('k')); t.oncomplete=()=>{ o.result.close(); ok(q.result); }; t.onerror=t.onabort=()=>{ o.result.close(); no(t.error); }; }; });
const key=async()=>{ const old=await store('readonly',s=>s.get('nas')); if(old) return old; const k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']); await store('readwrite',s=>s.put(k,'nas')); return k; };
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))), raw=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let listen=null;
// 로그인 번호는 이 탭에만 둔다. 새로고침은 이어지고, 탭을 닫으면 다시 로그인한다
const SESSION='photojam-session', session={ load(){ try{ return JSON.parse(sessionStorage.getItem(SESSION)); }catch{ return null; } }, save(v){ v?sessionStorage.setItem(SESSION,JSON.stringify(v)):sessionStorage.removeItem(SESSION); } };
const nas=nasService({ session, load:()=>{ try{ return JSON.parse(localStorage.getItem(KEY)); }catch{ return null; } }, save:n=>localStorage.setItem(KEY,JSON.stringify(n)), canKeep, transport, device:'PhotoJam Web', onProgress:(got,total)=>listen?.(got,total),
  seal:async v=>{ const iv=crypto.getRandomValues(new Uint8Array(12)); return b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),new TextEncoder().encode(JSON.stringify(v)))); },
  unseal:async s=>{ const [iv,d]=s.split('.'); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw(iv)},await key(),raw(d)))); } });
// 화면에는 이름표 대신 지금 열린 주소를 보여 준다
const real=f=>async(...a)=>{ const r=await f(...a); if(r.ok?.address!==undefined) r.ok.address=location.origin; return r; };
const out=Object.fromEntries(Object.entries(nas).map(([k,f])=>[k,real(f)]));
return {...out,web:true,login:o=>out.login({...o,address:HERE}),onProgress:f=>{ listen=f; }};
};

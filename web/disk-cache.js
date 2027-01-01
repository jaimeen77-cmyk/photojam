// 디스크 캐시: 다시 만드는 데 오래 걸리는 것(현상한 RAW, AI 노이즈 제거와 AI 선명 효과의 결과, 찾은 얼굴과 AI 마스크의 자리)을 기기에 두고, 설정에서 정한 크기를 넘으면 오래 안 쓴 것부터 버린다.
// 보정값과 별점은 여기에 들지 않는다. 비워도 사진과 보정은 그대로다.
//   AI 결과는 app.js의 저장소(IndexedDB)에 'ai:', 'ais:', 'face:', 'spot:'으로 두고 여기서는 크기만 센다. RAW는 한 장이 수백 MB라 브라우저의 파일 저장소(OPFS)에 픽셀을 두고, 나머지 값만 저장소에 둔다
self.PhotojamDisk=({get,put,del,limit})=>{ // get, put, del: app.js의 저장소, limit(): 바이트
  const NAME='photojam-raw'+(self.photojamNS||''), STEP=16<<20, RAWS=4, raw=e=>e.k.startsWith('raw:');
  let list=null, line=Promise.resolve(); const queue=f=>{ const r=line.then(f); line=r.catch(e=>console.warn('디스크 캐시',e)); return r; }; // 한 번에 하나씩 해서 목록이 어긋나지 않게 한다
  const files=(async()=>{ try{ const d=await navigator.storage.getDirectory(); return await d.getDirectoryHandle(NAME,{create:true}); }catch{ return null; } })(); // 쓸 수 없는 브라우저에서는 RAW를 두지 않는다
  // RAW를 현상하는 프로그램이 바뀌면 옛 결과를 쓰지 않는다
  const form=(async()=>{ const parts=await Promise.all(['raw-worker.js','vendor/libraw.wasm'].map(async u=>{ const r=await fetch(u); if(!r.ok) throw new Error(u); return r.arrayBuffer(); })), h=await crypto.subtle.digest('SHA-256',await new Blob(parts).arrayBuffer()); return [...new Uint8Array(h,0,6)].map(b=>b.toString(16).padStart(2,'0')).join(''); })().catch(()=>'');
  const nameOf=async(id,half)=>{ const f=await form; return f&&await files?'raw:'+f+'_'+id.replace(/[^\w]/g,'_')+(half?'_half':''):''; };
  async function load(){ if(list) return list; const l=await get('disk'); if(l) list=l;
    else { list=[]; for(const [a,b] of [['aiList','ai:'],['aisList','ais:']]){ for(const {k,n} of await get(a)||[]) list.push({k:b+k,n}); } } // 0.6.61까지는 둘을 따로 셌다
    // 목록에 없는 파일은 쓰다가 앱이 꺼진 것이다
    const d=await files, f=await form; if(d&&f){ const on=new Set(list.filter(raw).map(e=>e.k.slice(4))); for await(const n of d.keys()) if(!on.has(n)) await d.removeEntry(n).catch(()=>{}); for(const e of list.filter(e=>raw(e)&&!e.k.startsWith('raw:'+f+'_'))) await drop(e); }
    save(); for(const k of ['aiList','aisList']) del(k); return list; }
  const save=()=>put('disk',list), sum=l=>l.reduce((n,e)=>n+e.n,0);
  async function drop(e){ list=list.filter(x=>x!==e); await del(e.k); if(raw(e)) await (await files)?.removeEntry(e.k.slice(4)).catch(()=>{}); }
  // need: 새로 넣을 크기. RAW가 4분의 1을 넘게 쓰면 RAW에서, 아니면 AI 결과에서 오래된 것을 버린다. RAW는 몇 초면 다시 현상하지만 AI 결과는 몇 분이 걸려서, RAW에 밀려나지 않게 한다. keep: 버리지 않을 것
  async function trim(need=0,keep='',isRaw=false){ const max=limit(); for(;;){ if(sum(list)+need<=max) return; const r=list.filter(raw), a=list.filter(e=>!raw(e)), many=sum(r)+(isRaw?need:0)>max/RAWS; const e=[...(many?[a,r]:[r,a])].flatMap(l=>l.filter(e=>e.k!==keep)).at(-1); if(!e) return; await drop(e); } }
  return {
    // 저장소에 방금 넣은 AI 결과를 센다
    kept:(k,n)=>queue(async()=>{ await load(); list=[{k,n},...list.filter(e=>e.k!==k)]; await trim(0,k); await save(); }),
    // 다른 AI 결과를 버리지 않고 넣을 수 있는지
    room:(k,n)=>queue(async()=>{ await load(); const max=limit(); return sum(list.filter(e=>!raw(e)&&e.k!==k))+n<=max-max/RAWS; }),
    // 아직 버리지 않았는지
    has:k=>queue(async()=>(await load()).some(e=>e.k===k)),
    // 사진을 다른 폴더로 옮겼을 때 AI 결과의 이름을 바꾼다
    move:(a,b)=>queue(async()=>{ await load(); const e=list.find(e=>e.k===a), v=e&&await get(a); if(!v) return; await put(b,v); await del(a); list=list.filter(x=>x.k!==b).map(x=>x===e?{k:b,n:e.n}:x); await save(); }),
    // 다시 썼으니 나중에 버린다
    touch:k=>queue(async()=>{ await load(); const e=list.find(e=>e.k===k); if(e&&list[0]!==e){ list=[e,...list.filter(x=>x!==e)]; await save(); } }),
    // 현상해 둔 RAW. 없거나 온전하지 않으면 null
    async raw(id,half){ const k=await nameOf(id,half); if(!k) return null; await queue(load); if(!list.some(e=>e.k===k)) return null;
      try{ const d=await get(k), f=await (await (await files).getFileHandle(k.slice(4))).getFile(); if(!d||f.size!==d.bytes) throw new Error('온전하지 않은 파일'); const {bytes,...rest}=d, px=new Uint16Array(await f.arrayBuffer()); this.touch(k); return {...rest,px}; }
      catch(e){ console.warn('디스크 캐시',e); await queue(async()=>{ const x=list.find(e=>e.k===k); if(x){ await drop(x); await save(); } }); return null; } },
    // 현상한 RAW를 둔다. 이미 있으면 다시 쓴 것으로만 친다. 여유 공간이 적으면 두지 않는다
    async keep(id,half,d){ const k=await nameOf(id,half); if(!k) return; return queue(async()=>{ await load(); if(list.some(e=>e.k===k)) return void this.touch(k); const {px,...rest}=d, n=px.byteLength; if(n>limit()/2) return;
      await trim(n,'',true); const q=await navigator.storage.estimate(); if(q.quota-q.usage<n+(1<<30)) return save();
      const h=await (await files).getFileHandle(k.slice(4),{create:true}), w=await h.createWritable(); try{ for(let i=0;i<n;i+=STEP) await w.write(new Uint8Array(px.buffer,px.byteOffset+i,Math.min(STEP,n-i))); await w.close(); }catch(e){ await w.abort().catch(()=>{}); await (await files).removeEntry(k.slice(4)).catch(()=>{}); await save(); throw e; }
      await put(k,{...rest,bytes:n}); list=[{k,n},...list]; await save(); }); },
    // 크기를 줄였을 때
    fit:()=>queue(async()=>{ await load(); await trim(); await save(); }),
    clear:()=>queue(async()=>{ await load(); for(const e of [...list]) await drop(e); await save(); }),
    used:()=>queue(async()=>{ await load(); const r=list.filter(raw); return {bytes:sum(list),raws:r.length,ais:list.length-r.length}; }),
  };
};

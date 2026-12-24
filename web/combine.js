// 고른 사진 여러 장을 한 장으로 합치기: 초점 합성과 파노라마. 계산은 combine-worker.js가 맡고, 여기서는 사진을 건네고 결과를 받는다. 사진은 기기 밖으로 나가지 않는다
//   const c=PhotoCombine('stack'|'pano', 사진 수, async (번호, 긴 변)=>캔버스나 ImageBitmap, {phone, step(글,0~1)});
//   await c.preview(설정) → {view:ImageData, note}, await c.make(설정) → {done:Blob, w, h, note}, c.stop()
self.PhotoCombine=(kind,n,frame,{phone=false,step}={})=>{
  const w=new Worker('combine-worker.js'), mem=navigator.deviceMemory||(phone?4:8); let wait=null, dead=null, line=Promise.resolve();
  const end=e=>{ dead??=e; w.terminate(); const q=wait; wait=null; q?.no(e); };
  const give=async(i,edge)=>{ let c=null; try{ c=await frame(i,edge); if(dead) return; const b=c instanceof ImageBitmap?c:await createImageBitmap(c); w.postMessage({frame:i,bitmap:b},[b]); }catch(e){ if(!dead){ console.error(e); w.postMessage({frame:i,error:e.message||'frame',say:!!(e.say||e.nas)}); } } finally{ if(c&&!(c instanceof ImageBitmap)) c.width=c.height=0; } }; // 다 쓴 큰 캔버스는 바로 비운다
  w.onmessage=({data:d})=>{ if(d.need!==undefined) return give(d.need,d.edge); if(d.step) return step?.(...d.step); const q=wait; wait=null; d.error?q?.no(Object.assign(new Error(d.error),{say:d.say})):q?.ok(d); };
  w.onerror=e=>end(new Error(e.message||'combine-worker'));
  const send=m=>new Promise((ok,no)=>{ if(dead) return no(dead); wait={ok,no}; w.postMessage(m); }), run=m=>{ const r=line.then(()=>send(m)); line=r.catch(()=>{}); return r; };
  const ready=run({start:{kind,n,phone,mem}}); ready.catch(end); // 시작하지 못했으면 다음에 부르는 것도 같은 까닭으로 끝난다
  return { preview:o=>ready.then(()=>run({preview:o})), make:o=>ready.then(()=>run({make:o})), stop:()=>end(new DOMException('취소','AbortError')), get dead(){ return !!dead; } };
};

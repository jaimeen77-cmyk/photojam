// 기기 안에서 AI 모델을 돌린다. 사진은 밖으로 나가지 않는다.
//   const out = await photoAI.run('모델', { 입력: { data: Float32Array, dims: [1,3,H,W] } }, { signal });
// 모델은 models/모델.onnx. 요청은 순서대로 처리하고, 입력 배열은 작업자로 넘어가서 다시 쓸 수 없다.
{
let worker=null, id=0, idle, line=Promise.resolve(), now=null;
const stop=e=>{ worker?.terminate(); worker=null; clearTimeout(idle); const n=now; now=null; n?.no(e); };
const aborted=()=>new DOMException('취소','AbortError');
function send(name,inputs,signal){
  if(signal?.aborted) return Promise.reject(aborted());
  clearTimeout(idle);
  if(!worker){ worker=new Worker('ai-worker.js?power='+(self.PhotojamSettings?.power||'high-performance'),{type:'module'});
    worker.onmessage=({data:d})=>{ if(now?.id!==d.id) return; const n=now; now=null; if(d.error) n.no(new Error(d.error)); else{ photoAI.on=d.on; n.ok(d.out); } };
    worker.onerror=e=>stop(new Error(e.message||'ai-worker')); }
  let me; const cut=()=>{ if(now===me) stop(aborted()); }; signal?.addEventListener('abort',cut); // 취소하면 돌고 있는 조각이 끝나기를 기다리지 않는다
  return new Promise((ok,no)=>{ me=now={id:++id,ok,no}; worker.postMessage({id,name,inputs},Object.values(inputs).map(i=>i.data.buffer)); })
    .finally(()=>{ signal?.removeEventListener('abort',cut); clearTimeout(idle); idle=setTimeout(()=>stop(),60e3); }); // 1분 동안 안 쓰면 모델이 쓰던 메모리를 비운다
}
self.photoAI={
  fix:document.documentElement.dataset.ai!=='off', // AI 노이즈 제거와 AI 선명 효과를 쓰는 앱인지. 안드로이드 앱과 시놀로지에서는 뺐다(scripts/build.sh)
  on:'', // 마지막으로 돌린 곳: webgpu 또는 wasm
  run(name,inputs,{signal}={}){ const r=line.then(()=>send(name,inputs,signal)); line=r.catch(()=>{}); return r; },
  // 어디서 돌지 미리 묻는다: webgpu 또는 wasm
  where(){ return this.on?Promise.resolve(this.on):photoAI.run('',{}).then(()=>this.on); },
  stop:()=>stop(aborted()), // 돌고 있는 계산을 바로 멈춘다. 다음에 부르면 모델을 다시 읽는다
};
}

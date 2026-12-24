// AI 모델을 화면과 분리된 스레드에서 돌리는 공용 작업자. 부르는 쪽은 web/ai.js
import * as ort from './vendor/ort/ort.webgpu.min.mjs';
ort.env.logLevel='error';
ort.env.wasm.wasmPaths=new URL('./vendor/ort/',import.meta.url).href;
ort.env.wasm.numThreads=typeof SharedArrayBuffer!=='undefined'?Math.max(1,Math.min(8,Math.ceil((navigator.hardwareConcurrency||2)/2))):1;
// 설정에서 고른 그래픽 프로세서(web/settings.js). ONNX Runtime이 스스로 장치를 찾을 때도 따르게 한다
const power=new URL(self.location.href).searchParams.get('power'); if(power&&navigator.gpu){ const ask=navigator.gpu.requestAdapter.bind(navigator.gpu); navigator.gpu.requestAdapter=o=>ask({...o,powerPreference:power}); }
const models=new Map(); let gpu;
// 소프트웨어로 흉내 내는 그래픽 장치는 CPU보다 느리므로 쓰지 않는다
const hasGpu=()=>gpu??=(async()=>{ try{ const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}); return !!a&&!(a.info?.isFallbackAdapter??a.isFallbackAdapter)&&!/swiftshader|llvmpipe/i.test(a.info?.description+' '+a.info?.architecture); }catch{ return false; } })();
async function load(name,cpu){
  const r=await fetch(new URL('./vendor/models/'+name+'.onnx',import.meta.url)); if(!r.ok) throw new Error('model');
  const file=new Uint8Array(await r.arrayBuffer()), open=ep=>ort.InferenceSession.create(file,{executionProviders:[ep],graphOptimizationLevel:'all'});
  if(!cpu&&await hasGpu()) try{ return {s:await open('webgpu'),on:'webgpu'}; }catch(e){ console.warn('WebGPU 대신 CPU로 돌려요:',e?.message); }
  return {s:await open('wasm'),on:'wasm'};
}
async function run(name,inputs){
  if(!name) return {out:{},on:await hasGpu()?'webgpu':'wasm'};
  if(!models.has(name)){ const l=load(name); models.set(name,l); l.catch(()=>models.delete(name)); }
  const go=async m=>{ const feeds={}; for(const k in inputs) feeds[k]=new ort.Tensor(inputs[k].type||'float32',inputs[k].data,inputs[k].dims);
    const r=await m.s.run(feeds), out={}; for(const k in r){ out[k]={data:await r[k].getData(),dims:[...r[k].dims]}; r[k].dispose(); } return {out,on:m.on}; };
  const m=await models.get(name);
  try{ return await go(m); }
  catch(e){ // 그래픽 장치가 도중에 끊기거나 모델의 연산을 지원하지 않으면 CPU로 한 번 더 한다
    if(m.on!=='webgpu') throw e; console.warn('WebGPU 대신 CPU로 돌려요:',e?.message); const l=load(name,true); models.set(name,l); l.catch(()=>models.delete(name)); return go(await l); }
}
self.onmessage=async({data:{id,name,inputs}})=>{
  try{ const r=await run(name,inputs); self.postMessage({id,...r},[...new Set(Object.values(r.out).map(o=>o.data.buffer))].filter(b=>b instanceof ArrayBuffer)); }
  catch(e){ self.postMessage({id,error:String(e?.message||e)}); }
};

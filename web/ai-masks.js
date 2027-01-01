// AI로 피사체, 하늘, 인물 고르기. 사진을 작게 줄여 이 기기 안에서만 계산하고 어디로도 보내지 않는다.
// 모델은 scripts/mask-models.py가 만들고, 실행은 다른 AI 기능과 같은 photoAI(ai.js)가 맡는다.
{
// 보정하지 않은 사진 전체를 n×n으로 줄여 모델에 넣는다. zero: 아무것도 바꾸지 않은 보정값
function run(name,n,E,zero){
  const px=E.read({...zero,masks:[]},n,n), x=new Float32Array(n*n*3);
  for(let i=0;i<n*n;i++) for(let c=0;c<3;c++) x[c*n*n+i]=px[i*4+c]/255;
  return photoAI.run(name,{x:{data:x,dims:[1,3,n,n]}});
}
const sig=v=>1/(1+Math.exp(-v)), PERSON=1;
const PLACE=new Set([15,62,63,64,65,67,70]); // 벤치, 의자, 소파, 화분, 침대, 식탁, 변기: 주인공이기보다 배경일 때가 많다
// 사진에 있는 물체들: {c: 종류(COCO 번호), p: 확실한 정도, a: 넓이(0~1), k: 눈에 띄는 정도, m: 자리(시그모이드 전)}
async function objects(E,zero){
  const {score,mask}=await run('objects',432,E,zero), [,Q,C]=score.dims, [,,H,W]=mask.dims, out=[];
  for(let q=0;q<Q;q++){ let c=0, s=-99; for(let i=1;i<C;i++){ const v=score.data[q*C+i]; if(v>s){ s=v; c=i; } } const p=sig(s); if(p<.2) continue;
    const m=mask.data.subarray(q*H*W,(q+1)*H*W); let n=0,x=0,y=0; for(let i=0;i<m.length;i++) if(m[i]>0){ n++; x+=i%W; y+=i/W|0; } if(!n) continue;
    const far=Math.hypot(x/n/W-.5,y/n/H-.5)/.71, a=n/m.length; out.push({c,p,a,m,k:Math.sqrt(a)*p*(1-.5*far)*(PLACE.has(c)?.3:1)}); }
  return {list:out,W,H};
}
// 사진 끝에 닿은 물체는 모델이 맨 끝 세 칸을 자신 없어 해서 가장자리에 띠가 남는다. 끝에서 둘째 칸까지 물체면 그 안쪽 값을 끝까지 잇는다
function reach(m,W,H){ const o=m.slice(), line=(a,d)=>{ if(o[a+d]>0) for(let i=0;i<3;i++) o[a+i*d]=Math.max(o[a+i*d],o[a+3*d]); };
  for(let x=0;x<W;x++){ line(x,W); line((H-1)*W+x,-W); } for(let y=0;y<H;y++){ line(y*W,1); line(y*W+W-1,-1); } return o; }
// 고른 물체들을 하나로 합치며 두 배로 키운다. 시그모이드 전 값에서 키워야 윤곽이 뭉개지지 않는다
function join(list,W,H){ const w=W*2, h=H*2, o=new Float32Array(w*h).fill(-99);
  for(const m of list.map(l=>reach(l.m,W,H))) for(let y=0;y<h;y++){ const v=Math.max(0,(y+.5)/2-.5), y0=v|0, y1=Math.min(H-1,y0+1), f=v-y0;
    for(let x=0;x<w;x++){ const u=Math.max(0,(x+.5)/2-.5), x0=u|0, x1=Math.min(W-1,x0+1), g=u-x0, r=(m[y0*W+x0]*(1-g)+m[y0*W+x1]*g)*(1-f)+(m[y1*W+x0]*(1-g)+m[y1*W+x1]*g)*f; if(r>o[y*w+x]) o[y*w+x]=r; } }
  return {a:o.map(sig),w,h}; }
// 하늘에서 따로 떨어진 작은 얼룩을 지운다. 가장 큰 덩어리의 part배보다 작은 것이 얼룩이다
function tidy(m,part){ const {a,w,h}=m, id=new Int32Array(w*h), size=[0], st=[];
  for(let s=0;s<a.length;s++){ if(a[s]<.5||id[s]) continue; const k=size.length; size.push(0); id[s]=k; st.push(s);
    while(st.length){ const p=st.pop(), x=p%w; size[k]++; for(const q of [x?p-1:-1,x<w-1?p+1:-1,p-w,p+w]) if(q>=0&&q<a.length&&!id[q]&&a[q]>=.5){ id[q]=k; st.push(q); } } }
  const min=Math.max(...size)*part, big=i=>id[i]&&size[id[i]]>=min;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ let near=false; for(let j=Math.max(0,y-1);j<=Math.min(h-1,y+1);j++) for(let i=Math.max(0,x-1);i<=Math.min(w-1,x+1);i++) near||=big(j*w+i); if(!near) a[y*w+x]=0; }
  return m; }

self.PhotojamAiMask={
  // 기억해 둔 자리가 있으면 그것을 쓰고, 없으면 찾아서 기억한다. get(이름), put(이름,{sig,m}), id: 사진의 이름, sig: 그 사진과 지운 곳. asking(): 정말로 찾을 때. 모델이나 찾는 방법을 바꾸면 숫자를 올린다
  async recall(what,E,zero,{get,put,id,sig,asking}){ const k='spot:'+id, name=sig+'|m1', old=await get(k).catch(()=>null), m=old?.sig===name?old.m:{}; if(what in m) return m[what];
    await asking?.(); const d=await this.find(what,E,zero); await Promise.resolve(put(k,{sig:name,m:{...m,[what]:d}})).catch(e=>console.warn('마스크의 자리를 기억하지 못했어요',e)); return d; },
  // what: subject(피사체), back(배경. 피사체를 뒤집어 쓴다), sky(하늘), person(인물). 찾지 못하면 null
  async find(what,E,zero){
    let m;
    if(what==='sky'){ const {y}=await run('sky',770,E,zero); m=tidy({a:Float32Array.from(y.data,v=>Math.max(0,Math.min(1,(v-.25)/.4))),w:y.dims[3],h:y.dims[2]},.08); }
    else { const {list,W,H}=await objects(E,zero); let l;
      if(what==='person') l=list.filter(o=>o.c===PERSON&&o.p>.4);
      else { const sure=list.filter(o=>o.p>.4), all=sure.length?sure:list, top=Math.max(0,...all.map(o=>o.k)); l=all.filter(o=>o.k>=top*.35); }
      if(!l.length) return null; m=join(l,W,H); }
    let sum=0; for(const v of m.a) sum+=v; if(sum/m.a.length<(what==='sky'?.01:.002)) return null;
    return PhotoEngine.pack(Uint8Array.from(m.a,v=>{ const q=Math.round(v*255); return q<6?0:q>249?255:q; }),m.w,m.h); }
};
}

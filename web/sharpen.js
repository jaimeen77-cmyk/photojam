// AI 선명 효과와 슈퍼 해상도. 모델(super.onnx)이 사진을 두 배로 키우면서 흐린 윤곽을 되살린다.
// 선명 효과: 되살린 사진을 제 크기로 줄여 무늬(밝기 차이)만 텍스처에 모으고, 세기는 셰이더가 곱한다. 큰 사진은 줄인 크기에서도 한 번씩 더 해서 겹친다.
// 슈퍼 해상도: 저장할 때 두 배로 키운다.
{
const S=.1, PAD=16, VIEW=1000, // S: 텍스처에 담는 차이의 끝값. VIEW: 줄인 사진의 긴 변이 이보다 작아지기 전까지 겹친다
   aborted=e=>e?.name==='AbortError';
const G=Array.from({length:9},(_,i)=>Math.exp(-((i-4)**2)/(2*1.3*1.3))), GS=G.reduce((a,b)=>a+b);
// x: 3×h×w (0~1). 다른 AI 기능을 멈추면 작업자가 함께 멈추므로, 내가 멈춘 것이 아니면 한 번 더 한다
async function twice(x,w,h,signal){
  for(let again=0;;again++) try{ return (await photoAI.run('super',{inp:{data:x.slice(),dims:[1,3,h,w]}},{signal})).out.data; }
  catch(e){ if(!aborted(e)||signal?.aborted||again) throw e; }
}
const cuts=(n,t)=>{ const a=[]; for(let i=0;i<n;i+=t) a.push([i,Math.min(t,n-i)]); return a; };
// 조각마다 둘레를 PAD만큼 더 읽어 이음매가 보이지 않게 한다
async function tiles(W,H,t,progress,one){ const xs=cuts(W,t), ys=cuts(H,t); let n=0; for(const [y,h] of ys) for(const [x,w] of xs){ const a=Math.max(0,x-PAD), b=Math.max(0,y-PAD), c=Math.min(W,x+w+PAD), d=Math.min(H,y+h+PAD); await one({x,y,w,h,a,b,pw:c-a,ph:d-b}); progress?.(++n/xs.length/ys.length); } }

self.PhotoSharpen={
  GAIN:255/127*S*3,
  // 기억해 둔 결과의 이름표. 계산 방법을 바꾸면 숫자를 올린다. 0.6.98까지의 결과(이름표 없음)는 한 픽셀 굵기의 무늬만 있어 화면에 맞춰 줄여 보면 사라졌다
  tag:sig=>sig+'|s2',
  // 결과를 압축해 두었다가 같은 사진을 다시 열 때 쓴다. 그 사이 다른 사진을 열어도 끝까지 저장한다
  async pack(E){ const tex=E.sharp, w=E.w, h=E.h, R=256, rows=[], free=E.hold(tex); try{ for(let y=0;y<h;y+=R){ if(E.gl.isContextLost()) throw new Error('context'); const n=Math.min(R,h-y), d=E.peek(tex,0,y,w,n,0,new Uint8Array(w*n*4)), o=new Uint8Array(w*n); for(let i=0;i<o.length;i++) o[i]=d[i*4]; rows.push(o); await new Promise(r=>setTimeout(r)); } } finally{ free(); }
    return new Response(new Blob(rows).stream().pipeThrough(new CompressionStream('gzip'))).blob(); },
  // 기억해 둔 결과를 넣는다. 쓸 수 없으면 false. name: 이름표(tag)와 '|', erase: 지금의 지우개 획
  // 선명하게 한 뒤에 더 지운 것만 다르면 그대로 쓰고, 그 자리만 비운다. 보정 화면도 지운 자리를 그렇게 비우므로(engine.js의 writeSrc) 보던 것과 같다
  async unpack(E,old,name,erase,signal){ if(!old?.sig?.startsWith(name)) return false; let was; try{ was=JSON.parse(old.sig.slice(name.length)); }catch{ return false; } if(was.length>erase.length||JSON.stringify(erase.slice(0,was.length))!==JSON.stringify(was)) return false;
    const src=E.src, d=new Uint8Array(await new Response(old.blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); signal?.throwIfAborted(); if(E.src!==src) throw new DOMException('취소','AbortError'); if(d.length!==E.w*E.h) return false;
    const er=new PhotoErase(E,{}); for(const e of erase.slice(was.length)){ const b=er.spot(e); for(let y=b.y;y<b.y+b.h;y++) d.fill(128,y*E.w+b.x,y*E.w+b.x+b.w); }
    E.startSharp(); E.pokeSharp(0,0,E.w,E.h,d); return true; },
  // 겹칠 크기들. 0은 제 크기, 1은 절반. 5000만 화소를 화면에 맞추면 여섯 픽셀이 하나로 줄어서, 제 크기에서 찾은 무늬만으로는 아무것도 달라 보이지 않는다
  levels(w,h){ let n=0; while(Math.max(w,h)/2**(n+1)>=VIEW) n++; return Array.from({length:n+1},(_,i)=>n-i); },
  async run(E,{tile,signal,progress}){
    const k=2**(E.base/2.4), lv=this.levels(E.w,E.h), dim=l=>[Math.max(1,E.w>>l),Math.max(1,E.h>>l)], all=lv.reduce((a,l)=>a+.25**l,0); E.startSharp(); const tex=E.sharp; let low=null, lw=0, lh=0, done=0;
    for(const l of lv){ const [W,H]=dim(l), sum=l?new Float32Array(W*H):null;
      await tiles(W,H,tile,p=>progress?.((done+p*.25**l)/all),async({x,y,w,h,a,b,pw,ph})=>{
        const px=E.readSrc(a,b,pw,ph,l), n=pw*ph, inp=new Float32Array(n*3); for(let i=0;i<n;i++) for(let c=0;c<3;c++) inp[c*n+i]=Math.max(0,Math.min(1,px[i*4+c]*k));
        const o=await twice(inp,pw,ph,signal); signal?.throwIfAborted(); if(E.sharp!==tex) throw new DOMException('취소','AbortError');
        const L=new Float32Array(n), N=n*4; for(let j=0;j<ph;j++) for(let i=0;i<pw;i++){ let s=0; for(const q of [j*4*pw+i*2,j*4*pw+i*2+1,(j*2+1)*pw*2+i*2,(j*2+1)*pw*2+i*2+1]) s+=o[q]*.2126+o[N+q]*.7152+o[N*2+q]*.0722; L[j*pw+i]=s/4; }
        const T=new Float32Array(n), d=l?null:new Uint8Array(w*h); for(let j=0;j<ph;j++) for(let i=0;i<pw;i++){ let s=0; for(let q=-4;q<=4;q++) s+=L[j*pw+Math.max(0,Math.min(pw-1,i+q))]*G[q+4]; T[j*pw+i]=s/GS; }
        for(let j=0;j<h;j++){ const Y=j+y-b, v=Math.max(0,Math.min(lh-1,(j+y+.5)*lh/H-.5)), y0=v|0, fy=v-y0, r0=y0*lw, r1=Math.min(lh-1,y0+1)*lw;
          for(let i=0;i<w;i++){ const X=i+x-a; let s=0; for(let q=-4;q<=4;q++) s+=T[Math.max(0,Math.min(ph-1,Y+q))*pw+X]*G[q+4]; s=L[Y*pw+X]-s/GS;
            if(low){ const u=Math.max(0,Math.min(lw-1,(i+x+.5)*lw/W-.5)), x0=u|0, fx=u-x0, x1=Math.min(lw-1,x0+1); s+=(low[r0+x0]*(1-fx)+low[r0+x1]*fx)*(1-fy)+(low[r1+x0]*(1-fx)+low[r1+x1]*fx)*fy; }
            if(l) sum[(y+j)*W+x+i]=s; else d[j*w+i]=128.5+127*Math.tanh(s/S); } } // 옅은 무늬는 그대로, 큰 경계는 끝값을 넘지 않게 눌러 테두리가 하얗게 뜨지 않게 한다
        if(!l) E.pokeSharp(x,y,w,h,d); });
      done+=.25**l; low=sum; lw=W; lh=H; }
  },
  // 보정한 사진(캔버스)을 가로세로 두 배로 키운다. 기기가 그만큼 큰 캔버스를 만들지 못하면 null
  async double(src,{tile,progress}){
    const W=src.width, H=src.height, out=document.createElement('canvas'); out.width=W*2; out.height=H*2; const x=out.getContext('2d'), r=src.getContext('2d'); let ok=false;
    if(x){ x.fillStyle='#fff'; x.fillRect(W*2-1,H*2-1,1,1); try{ ok=x.getImageData(W*2-1,H*2-1,1,1).data[0]===255; }catch{} } if(!ok){ out.width=out.height=0; return null; }
    x.imageSmoothingQuality='high'; x.drawImage(src,0,0,W*2,H*2);
    await tiles(W,H,tile,progress,async t=>{ const p=r.getImageData(t.a,t.b,t.pw,t.ph).data, n=t.pw*t.ph, inp=new Float32Array(n*3); for(let i=0;i<n;i++) for(let c=0;c<3;c++) inp[c*n+i]=p[i*4+c]/255;
      const o=await twice(inp,t.pw,t.ph), N=n*4, X=t.x*2, Y=t.y*2, w=t.w*2, h=t.h*2, g=x.getImageData(X,Y,w,h), d=g.data;
      // 붓으로 칠한 것처럼 매끈해지지 않게, 그냥 키운 사진을 조금 섞는다
      for(let j=0;j<h;j++) for(let i=0;i<w;i++){ const s=((j+(t.y-t.b)*2)*t.pw*2+i+(t.x-t.a)*2), q=(j*w+i)*4; for(let c=0;c<3;c++) d[q+c]=o[N*c+s]*255*.75+d[q+c]*.25; } x.putImageData(g,X,Y); });
    return out;
  },
};

// 화면: 단추, 진행 막대, 계산 결과 기억하기. 세기 막대(ais)는 다른 막대와 같다
self.PhotoSharpenPanel=({E,get,edit,store,say,changed,phone,active})=>{
  const $=id=>document.getElementById(id); let key='', sig='', job=null, saving=null, ready=false, on=false;
  const show=(t,p)=>{ $('sharpInfo').textContent=t; $('sharpBar').hidden=p==null; if(p!=null) $('sharpBar').value=p; };
  const note=()=>{ $('sharpGo').hidden=!!job||get().ais>0&&ready; $('sharpStop').hidden=!job; if(!job) show(ready&&get().ais>0?'막대로 세기를 바꿀 수 있어요.':'AI로 사진을 선명하게 하세요. 사진은 이 기기 안에서만 계산해요.'); };
  function save(s){ const k='ais:'+key; return store.hold(k,(async()=>{ const blob=await PhotoSharpen.pack(E); await store.put(k,{sig:s,blob}); await store.kept(k,blob.size); })()); }
  function run(){ const c=new AbortController(), me=job={c}; note();
    me.done=(async()=>{ show('준비하고 있어요',0); const old=await store.get('ais:'+key); c.signal.throwIfAborted(); const erase=structuredClone(get().erase), hit=await PhotoSharpen.unpack(E,old,sig,erase,c.signal);
      if(!hit){ await saving; c.signal.throwIfAborted(); await PhotoSharpen.run(E,{tile:phone?224:480,signal:c.signal,progress:p=>show('사진을 선명하게 하고 있어요. '+Math.round(p*100)+'%',p)}); } // 앞 사진의 결과를 저장하는 중이면 끝난 뒤에 계산해서 그래픽 메모리에 셋이 쌓이지 않게 한다
      E.touchSharp(); ready=true; changed(); if(!hit){ const v=saving=save(sig+JSON.stringify(erase)).catch(e=>console.warn('AI 선명 효과의 결과를 기억하지 못했어요',e)).finally(()=>{ if(saving===v) saving=null; }); } })()
    .catch(e=>{ if(job!==me) return; E.dropSharp(); if(!aborted(e)){ console.error(e); say(/memory|alloc/i.test(e.message)?'메모리가 부족해서 AI 선명 효과를 쓰지 못했어요.':'AI 선명 효과를 쓰지 못했어요. 다시 해 보세요.',6000); } edit(P=>{ P.ais=0; }); })
    .finally(()=>{ if(job===me){ job=null; note(); } }); }
  const before=E.onFree; E.onFree=()=>{ before?.(); on=ready=false; if(job){ const j=job; job=null; j.c.abort(); } };
  $('sharpGo').onclick=()=>{ if(active()) edit(P=>{ P.ais=60; }); }; $('sharpStop').onclick=()=>job?.c.abort();
  return { open(k,s){ key=k; sig=PhotoSharpen.tag(s+'|'+E.w+'x'+E.h)+'|'; on=true; }, get busy(){ return !!job; }, get saving(){ return saving; },
    sync(){ if(photoAI.fix&&on&&get().ais>0&&!ready&&!job) run(); else if(!get().ais&&job&&!job.c.signal.aborted) job.c.abort(); else note(); },
    async settle(tell){ while(job){ tell('AI 선명 효과가 끝나기를 기다리고 있어요. ',$('sharpBar').value); await Promise.race([job.done,new Promise(r=>setTimeout(r,300))]); } } };
};
}

// 사진을 화면에 열지 않고, 보정한 모습을 원하는 크기의 캔버스로 꺼낸다. 만들기(make.js)의 GIF, 영상, 초점 합성, 파노라마가 함께 쓴다
//   const shots=PhotojamShots({...}); const c=await shots.frame(사진, 긴 변 픽셀 또는 0=원본 크기, 글=>…); … c.width=c.height=0; shots.close()
// 한 번에 한 장씩만 연다. 메모리를 아끼려고 다 쓴 캔버스는 부른 쪽이 비우고, 다 끝나면 close()로 그래픽 메모리를 돌려준다
//   자동 보정: const r=shots.ready(사진, 멈춤 신호)로 미리 읽고 현상해 두고, shots.auto(사진, 기억해 둔 값, 글=>…, r)로 잰다. ready는 여러 장을 함께 해도 된다. quick(파일, 멈춤 신호): 재는 데 쓸 작은 RAW 현상
//   get: 기억해 둔 값, aiGet, aiKey: 기억해 둔 AI 결과와 그 이름, aiKeep(이름,결과,남는 자리에만): 기억해 두기, put(이름,값): 지우개로 채운 것을 두는 곳, read(사진): 원본 파일, thumb(사진,크기): 목록의 그림, isRaw, bitmap, develop(파일,세밀하게,알림): RAW 현상. 현상해 둔 것이 없을 때만 알림을 부른다, profiles(E,파일이나 현상 결과): 카메라 프로필, begin(E,카메라,기억해 둔 값): 연 적이 없는 RAW의 처음 보정값 {p,find}, starts(사진): RAW 기본 프리셋으로 시작하는 사진인지, zero, same, phone
self.PhotojamShots=({get,aiGet,aiKey,aiKeep,put,read,thumb,isRaw,bitmap,develop,quick,profiles,begin,starts,zero,same,phone})=>{
let E=null, last=Promise.resolve();
const size=(w,h,n)=>{ const f=n?Math.min(1,n/Math.max(w,h)):1; return [Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f))]; };
// 크게 줄일 때도 자글거리지 않게 반씩 줄여 간다
function shrink(src,n){ let w=src.width, h=src.height, from=src; const [W,H]=size(w,h,n);
  for(;;){ const a=Math.max(W,Math.ceil(w/2)), b=Math.max(H,Math.ceil(h/2)), c=document.createElement('canvas'); c.width=a; c.height=b; const x=c.getContext('2d'); if(!x) throw new Error('canvas'); x.imageSmoothingQuality='high'; x.drawImage(from,0,0,a,b); if(from===src) src.close?.(); else from.width=from.height=0; from=c; w=a; h=b; if(a===W&&b===H) return c; } }
const long=b=>Math.max(b.width,b.height);

// 사진을 연 뒤에 계산해야 하는 것을 모두 넣는다: 지우개, AI 노이즈 제거, AI 선명 효과, AI 마스크의 자리, 얼굴. E에 그 사진이 들어 있어야 한다
// 새로 계산한 AI 결과는 기억해 두어(aiKeep) 다시 내보내거나 그 사진을 열 때 그대로 쓴다
// stop: 멈춤 신호. 미리 계산해 둘 때만 주고, 기억해 둔 이름들을 돌려준다. 없으면(내보내기, 만들기) 디스크 캐시에 남는 자리가 있을 때만 기억한다. 차례를 기다리는 다른 사진의 결과를 밀어내면 그 사진을 다시 계산해야 한다
async function extras(P,find,f,fine,p,tell,stop){ const keys=[], keep=async(k,sig,pack)=>{ tell('결과를 저장하는 중이에요'); try{ await aiKeep(k,{sig,blob:await pack()},!stop); }catch(x){ if(stop) throw x; console.warn(x); } };
  const sig=[f.name,f.size].join('|')+(fine?'|fine':'')+'|'+E.w+'x'+E.h, id=aiKey(p.key,fine), tile=phone?256:512, pct=t=>q=>tell(t+' '+Math.round(q*100)+'%');
  // 지우개, AI 노이즈 제거, AI 선명 효과: 보정할 때 기억해 둔 결과를 쓰고, 없으면 다시 계산한다
  const er=new PhotoErase(E,{small:phone,busy(){},done(){},fail(){}});
  if(P.erase.length){ const old=await aiGet('fix:'+id); if(old?.sig===sig) for(const [i,v] of old.m) er.fills.set(i,v); const miss=P.erase.some(e=>!er.fills.has(e.id)); if(miss) tell('지운 곳을 채우는 중이에요'); await er.want(P.erase); if(miss) await put('fix:'+id,{sig,m:P.erase.filter(e=>er.fills.has(e.id)).map(e=>[e.id,er.fills.get(e.id)])}); }
  if(photoAI.fix&&P.ai>0){ const old=await aiGet('ai:'+id); let ok=false; if(old?.sig===PhotoDenoise.tag(sig)) try{ await PhotoDenoise.unpack(E,old.blob); ok=true; }catch(x){ console.warn(x); }
    if(!ok) await PhotoDenoise.run(E,(...a)=>er.before('under',...a),{tile,signal:stop,progress:pct('노이즈를 지우는 중이에요')}); E.touchRes(); er.layAll(); if(er.on.length) E.touchRes();
    if(!ok) await keep('ai:'+id,PhotoDenoise.tag(sig),()=>PhotoDenoise.pack(E,er)); keys.push('ai:'+id); }
  if(photoAI.fix&&P.ais>0){ const name=PhotoSharpen.tag(sig)+'|', ok=await PhotoSharpen.unpack(E,await aiGet('ais:'+id),name,P.erase).catch(x=>{ console.warn(x); return false; });
    if(!ok) await PhotoSharpen.run(E,{tile:phone?224:480,signal:stop,progress:pct('선명하게 하는 중이에요')}); E.touchSharp(); if(!ok) await keep('ais:'+id,name+JSON.stringify(P.erase),()=>PhotoSharpen.pack(E)); keys.push('ais:'+id); }
  if(find){ const found={}, out=[]; for(const m of PhotojamMasks.copy(find)){ let dead=false; m.id=Math.random().toString(36).slice(2); // app.js의 refit과 같은 규칙
      for(const q of [...m.parts]){ q.id=Math.random().toString(36).slice(2); if(q.kind!=='ai') continue; const k=q.what==='back'?'subject':q.what; if(!(k in found)) found[k]=await PhotojamAiMask.recall(k,E,zero(),{get:aiGet,put:(k,v)=>aiKeep(k,v,!stop),id,sig:[f.name,f.size,E.w+'x'+E.h].join('|')+JSON.stringify(P.erase),asking:()=>tell('마스크를 넣을 곳을 찾는 중이에요')}); if(found[k]) q.data=found[k]; else { if(q.op==='int') dead=true; m.parts=m.parts.filter(o=>o!==q); } }
      if(!dead&&m.parts.length&&m.parts[0].op==='add') out.push(m); } P.masks=[...out,...P.masks].slice(0,16); }
  if(P.person){ const k='face:'+id, name=PhotojamPerson.tag(f.name,f.size,E); let r=await PhotojamPerson.unpack(await aiGet(k),name,P.rot).catch(x=>{ console.warn(x); return null; });
    if(!r){ tell('얼굴을 찾는 중이에요'); r=await PhotojamPerson.find(E,zero(),P.rot); try{ await aiKeep(k,await PhotojamPerson.pack(r,name),!stop); }catch(x){ console.warn(x); } } E.skin.set(PhotojamPerson.plane(r,P.person.fix||{},true,P.person.v?.hl>0?P.person.hl||[]:null)); }
  return keys;
}
async function draw(p,n,tell,like=n,exact=false){
  const got=await get('edit:'+p.key), e=got?.size===p.size?got:null, fresh=!e||!!e.fresh; let P={...zero(),...e?.p}, find=e?.find||null; const plain=!find&&same(P,zero())&&!(fresh&&starts(p));
  // 보정하면서 만들어 둔 그림(1080px)으로 되는 크기면 그것을 쓴다
  if(!exact&&!plain&&n&&n<=1080&&e?.img&&!e.rough&&!find){ const b=await createImageBitmap(e.img).catch(()=>null); if(b&&long(b)>=n*.95) return shrink(b,n); b?.close(); }
  if(!exact&&plain&&n&&n<=1000){ const b=await thumb(p,n).then(createImageBitmap).catch(()=>null); if(b&&long(b)>=n*.8) return shrink(b,n); b?.close(); }
  tell('원본을 읽는 중이에요'); const f=await read(p), raw=await isRaw(f);
  if(!exact&&plain&&!raw) return shrink(await bitmap(f),n);
  // 보정하지 않은 RAW는 카메라가 넣어 둔 그림이 넉넉하면 그것을 쓴다. 현상보다 훨씬 빠르다
  if(!exact&&plain&&n){ const b=await thumb(p,like).then(createImageBitmap).catch(()=>null); if(b&&long(b)>=like*.8) return shrink(b,n); b?.close(); }
  E??=new PhotoEngine(document.createElement('canvas')); const fine=+!!(P.rd&&!phone); let d=null;
  if(raw){ tell('RAW 파일을 여는 중이에요'); d=await develop(f,fine,()=>{ try{ tell('RAW 파일을 현상하는 중이에요'); }catch{} }); // 멈춤은 다음 글에서 알아챈다
    E.setRaw16(d.px,d.w,d.h,d.lens,d.cam); } else { const b=await bitmap(f); E.setImage(b); b.close?.(); }
  const cut=!!(d?d.halved&&!phone:E.shrunk), finish=async()=>{ const r=await E.render(P,n); r.canvas.reduced=r.reduced||cut&&!n; return r.canvas; };
  if(raw&&fresh){ await profiles(E,d); ({p:P,find}=await begin(E,d.camera,e)); } else if(P.cam) await profiles(E,d||f);
  if(plain) return finish();
  await extras(P,find,f,fine,p,tell);
  return finish();
}
// 자동 보정에 쓸 원본을 읽고, RAW면 줄여서 현상해 둔다. 글이 바뀌면 그때 재고 있는 쪽(o.tell)에 알린다
function ready(p,stop){ const o={text:'원본을 읽는 중이에요',tell(){}}, say=t=>{ o.text=t; o.tell(t); };
  o.done=(async()=>{ const f=await read(p), raw=await isRaw(f); stop?.throwIfAborted(); if(raw) say('RAW 파일을 현상하는 중이에요'); return {f,raw,d:raw?await quick(f,stop):null}; })(); o.done.catch(()=>{}); return o; } // 실패는 그 사진의 차례에 알린다
// 자동 보정(e: 기억해 둔 값, 없으면 null). was: 자동 보정하기 전의 값, find: 열 때 자리를 찾을 마스크. 원본을 열어 보정값을 정하고, 목록에 보일 작은 그림(긴 변 800px)과 함께 돌려준다. RAW는 카메라가 넣어 둔 그림과 밝기가 달라서 현상해서 재되, 줄여서 현상해도 값이 같으므로 원본 크기로 하지 않는다
async function auto(p,e,tell,r=ready(p)){ let P={...zero(),...e?.p}, find=e?.find||null; tell(r.text); r.tell=tell; const {f,raw,d}=await r.done; E??=new PhotoEngine(document.createElement('canvas'));
  if(raw) E.setRaw16(d.px,d.w,d.h,d.lens,d.cam); else { const b=await bitmap(f); E.setImage(b); b.close?.(); } if(raw&&(!e||e.fresh)){ await profiles(E,d); ({p:P,find}=await begin(E,d.camera,e)); } else if(P.cam) await profiles(E,d||f);
  const q={...P,...PhotoAuto(E,P),...(E.lens?.d&&{lens:1,ca:1})}, o=E.outSize(q), [w,h]=size(o.w,o.h,800), c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(E.read(q,w,h),w,h),0,0);
  return {p:q,was:P,find,img:await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85))}; }
// 여러 장에 붙여넣은 AI 설정(sync.js)을 사진을 열기 전에 미리 계산해 둔다. e: 기억해 둔 값. was: 붙여넣기 전의 값, keys: 기억해 둔 AI 결과의 이름들. 작은 그림은 보정 화면이 남기는 것과 같은 1080px이다
async function early(p,e,tell,stop){ let P={...zero(),...e.p}, find=e.find||null, was=e.was; tell('원본을 읽는 중이에요'); const f=await read(p), raw=await isRaw(f), fine=+!!(P.rd&&!phone); stop.throwIfAborted(); E??=new PhotoEngine(document.createElement('canvas'));
  if(raw){ tell('RAW 파일을 여는 중이에요'); const d=await develop(f,fine,()=>{ try{ tell('RAW 파일을 현상하는 중이에요'); }catch{} }); stop.throwIfAborted(); E.setRaw16(d.px,d.w,d.h,d.lens,d.cam);
    if(e.fresh){ await profiles(E,d); was=(await begin(E,d.camera,null)).p; ({p:P,find}=await begin(E,d.camera,e)); } else if(P.cam) await profiles(E,d); }
  else { const b=await bitmap(f); E.setImage(b); b.close?.(); if(P.cam) await profiles(E,f); }
  const keys=await extras(P,find,f,fine,p,tell,stop), o=E.outSize(P), [w,h]=size(o.w,o.h,1080), c=document.createElement('canvas'); stop.throwIfAborted(); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(E.read(P,w,h),w,h),0,0);
  return {p:P,was,keys,img:await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85))}; }
return {
  ready,
  early(p,e,tell,stop){ const r=last.then(()=>early(p,e,tell,stop)); last=r.catch(()=>{}); return r; },
  auto(p,e,tell=()=>{},got){ const r=last.then(()=>auto(p,e,tell,got)); last=r.catch(()=>{}); return r; },
  // 여러 번 불러도 차례대로 한 장씩 한다
  // like: 나중에 같은 사진을 이 크기로 또 꺼낼 때. RAW에 들어 있는 그림과 현상한 것은 자리가 조금 달라서, 두 번 모두 같은 쪽을 쓰게 한다
  // exact: 목록의 그림이나 기억해 둔 작은 그림을 쓰지 않고 원본에서 만든다(내보내기). 기기 한계로 줄였으면 캔버스의 reduced가 참이다
  frame(p,n=0,tell=()=>{},like,exact){ const r=last.then(()=>draw(p,n,tell,like,exact)); last=r.catch(()=>{}); return r; },
  close(){ last=last.then(()=>{ if(!E) return; E.free(); E.gl.getExtension('WEBGL_lose_context')?.loseContext(); E=null; }); },
};
};

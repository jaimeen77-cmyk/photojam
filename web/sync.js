// 보정 동기화: 한 사진의 보정을 고른 여러 장에 한꺼번에 붙여넣는다. 사진 목록과 보정 화면 아래의 사진 띠에서 쓴다.
// 사진을 하나씩 열지 않고 기억해 둔 보정값('edit:'+key)만 고친다. 원본 파일은 건드리지 않는다.
//   was: 바꾸기 전의 보정값. 그 사진을 열면 실행 취소로 돌아갈 수 있다
//   find: AI 마스크가 든 마스크들. 자리는 사진마다 달라서, 그 사진을 열 때 app.js가 찾아 넣는다
//   fresh: 아직 연 적이 없는 사진이라는 표시이고, 붙여넣은 값들의 이름이다. 열 때 app.js가 RAW 기본 프리셋(settings.js) 위에 그 값들을 얹는다
//   rough: 작은 그림을 목록의 작은 그림으로 어림해서 만들었다는 표시. 그 사진을 열면 다시 만든다
{
const $=id=>document.getElementById(id);
// app: {settle(글=>…): 지금 연 사진의 AI 계산을 기다린다, has(이름): AI 결과가 디스크 캐시에 남아 있는지, store, parts, picks: 지난번에 고른 묶음, zero, order, same, clip(): 복사한 보정, take(보정값, 묶음 이름들), live(): 지금 연 사진 {key,name,P,plain: 처음 그대로인지}, apply(보정): 지금 연 사진에 붙이기, reset(보정값), edited(key,on), thumb(사진), auto(): 지금 연 사진 자동 보정, shots(): shots.js의 새 도구, starts(사진): RAW 기본 프리셋으로 시작하는 사진인지, say}
self.PhotojamSync=app=>{
  let list=[], from=[], last=null, turn=0, busy=false, hideT=0; const boxes=$('syncList'), box=k=>$('sync_'+k), on=()=>app.parts.map(p=>p[0]).filter(k=>box(k).checked), src=()=>from[+$('syncFrom').value];
  for(const [k,label] of app.parts){ const l=document.createElement('label'); l.className='check'; l.innerHTML=`<input id="sync_${k}" type="checkbox">`; l.append(label); boxes.append(l); }
  const has=(set,[k,,keys])=>k==='mask'?!!set.masks:keys.some(q=>q in set.v);
  function done(t,back=false){ clearTimeout(hideT); $('syncDoneText').textContent=t; $('syncBack').hidden=!back; $('syncDone').hidden=!t; if(t) hideT=setTimeout(()=>{ $('syncDone').hidden=true; },back?30000:7000); }
  // 가져올 보정이 바뀌면 고를 수 있는 항목도 바뀐다. 복사한 보정에는 복사할 때 고른 항목만 있다
  function pick(){ const s=src(), was=app.picks.get('sync'); for(const p of app.parts){ const b=box(p[0]), ok=!s.set||has(s.set,p); b.disabled=!ok; b.checked=ok&&(s.set?true:was?was.includes(p[0]):p[3]); } count(); }
  const targets=()=>list.filter(p=>p.key!==src().key);
  function count(){ const l=targets(), n=l.filter(p=>p.had).length; $('syncGo').textContent=l.length+'장에 붙여넣기'; $('syncGo').disabled=!l.length||busy; $('syncNote').textContent=!l.length?'보정을 가져올 사진만 골랐어요. 붙여넣을 사진을 더 골라 주세요.':n?'이미 보정한 '+n+'장은 고른 항목이 새 값으로 바뀌어요.':''; }

  // l: 붙여넣을 사진들, grid: 사진 목록에서 골랐는지
  async function open(l,grid){
    if(!l.length||busy||$('syncBox').open) return; const live=app.live(), clip=app.clip(), old=await Promise.all(l.map(p=>app.store.get('edit:'+p.key)));
    list=l.map((p,i)=>({...p,had:old[i]?.size===p.size}));
    const copied=clip&&{set:clip,label:'복사한 보정'+(clip.from?' ('+clip.from+')':'')}, now=live&&!live.plain&&{key:live.key,name:live.name,label:'지금 연 사진 ('+live.name+')'}, mine=list.filter(p=>p.had&&p.key!==live?.key).map(p=>({key:p.key,label:p.name}));
    // 방금 복사했으면 그것을, 목록에서 보정한 사진을 하나만 함께 골랐으면 그 사진을 먼저 권한다
    const first=copied&&clip.fresh?copied:grid&&mine.length===1&&!list.some(p=>p.key===now?.key)?mine[0]:now||copied||mine[0]; if(!first) return done('붙여넣을 보정이 없어요. 사진 하나를 먼저 보정하거나 보정 복사를 눌러 주세요.');
    from=[...new Set([first,copied,now,...mine])].filter(Boolean); $('syncFrom').replaceChildren(...from.map((s,i)=>new Option(s.label,i))); $('syncFrom').value=0; $('syncMsg').textContent=''; pick(); $('syncBox').showModal();
  }
  $('syncFrom').onchange=pick; $('syncNo').onclick=()=>$('syncBox').close();
  $('syncAll').onclick=()=>{ const l=app.parts.map(p=>box(p[0])).filter(b=>!b.disabled), v=!l.every(b=>b.checked); for(const b of l) b.checked=v; };
  $('syncForm').onsubmit=async e=>{ e.preventDefault(); const k=on(), s=src(), l=targets(); if(!l.length||busy) return; if(!k.length) return $('syncMsg').textContent='붙여넣을 항목을 하나 이상 골라 주세요.';
    if(!s.set) app.picks.put('sync',k);
    busy=true; $('syncGo').disabled=true;
    try{ let set; if(s.set) set=app.cut(s.set,k); else { const live=app.live(), v=live?.key===s.key?{p:live.P}:await app.store.get('edit:'+s.key); if(!v) throw new Error('no edit'); set=app.take({...v.p,...(v.find&&{masks:[...v.find,...v.p.masks]})},k); }
      $('syncBox').close(); await put(l,set); }
    catch(x){ console.error(x); $('syncBox').close(); done('보정을 붙여넣지 못했어요. 다시 해 주세요.'); } finally{ busy=false; } };

  // 우클릭 메뉴의 보정 동기화. 방금 복사한 보정이 있으면 항목은 이미 골랐으므로 바로 붙여넣고, 없으면 창을 연다. 복사한 사진은 뺀다
  async function quick(l,grid){ const c=app.clip(); if(!c?.fresh) return open(l,grid); if(busy||$('syncBox').open) return; const to=l.filter(p=>!c.key||p.key!==c.key); if(!to.length) return;
    busy=true; try{ await put(to,c,c.from); } catch(x){ console.error(x); done('보정을 붙여넣지 못했어요. 다시 해 주세요.'); } finally{ busy=false; } }

  // 오래 걸리는 AI 설정이 들어 있으면 지금 모두 계산할지, 사진을 열 때마다 할지 먼저 묻는다. 지금 연 사진은 어느 쪽이든 바로 계산한다
  async function put(l,set,from=''){ const fix=self.photoAI?.fix!==false, what=[fix&&set.v.ai>0&&'AI 노이즈 제거',fix&&set.v.ais>0&&'AI 선명',set.masks?.some(m=>m.parts.some(p=>p.kind==='ai'))&&'AI 마스크'].filter(Boolean), rest=l.filter(p=>p.key!==app.live()?.key);
    const when=what.length&&rest.length?await ask(what,l.length):'open'; if(when) await paste(l,set,from,when==='now'); }
  let answer=null; const say=v=>{ const f=answer; answer=null; if($('whenBox').open) $('whenBox').close(); f?.(v); };
  const ask=(what,n)=>new Promise(ok=>{ answer=ok; $('whenWhat').textContent='붙여넣을 보정에 '+what.join(', ')+' 설정이 들어 있어요.'; $('whenNowText').textContent='지금 '+n+'장 모두 한 번에'; $('whenBox').showModal(); });
  $('whenNow').onclick=()=>say('now'); $('whenOpen').onclick=()=>say('open'); $('whenNo').onclick=()=>say(null); $('whenBox').onclose=()=>say(null);

  async function paste(l,{v,masks},from,now){
    const me=++turn, did=[], draw=[], ai=!!masks?.some(m=>m.parts.some(p=>p.kind==='ai')); let bad=0; last=null; done(l.length+'장에 붙여넣는 중이에요');
    const live=app.live(), open=l.find(p=>p.key===live?.key);
    for(const p of l){ if(p===open) continue; const old=await app.store.get('edit:'+p.key), had=old?.size===p.size?old:null, was={...app.zero(),...had?.p}, q={...was,...structuredClone(v),pre:null}; let find=had?.find||null;
      if(masks){ find=ai?masks:null; q.masks=ai?[]:PhotojamMasks.copy(masks).map(m=>({...m,id:id(),parts:m.parts.map(p=>({...p,id:id()}))})); }
      const Z=app.zero(), fresh=had&&!had.fresh?null:[...new Set([...Array.isArray(had?.fresh)?had.fresh:Object.keys(Z).filter(k=>!app.same(was[k],Z[k])),...Object.keys(v),...masks?['masks']:[]])];
      q.log=app.order(was.log,q); const none=!find&&app.same(q,Z)&&!(fresh&&app.starts(p));
      if(none) await app.store.del('edit:'+p.key); else await app.store.put('edit:'+p.key,{p:q,size:p.size,img:null,was,find,rough:true,...(fresh&&{fresh})});
      did.push({p,old:had,q:none?null:q,find}); app.edited(p.key,!none); if(!none) draw.push({p,q}); }
    // 지금 열려 있는 사진은 화면에서 바로 바꾼다. 실행 취소도 그대로 된다
    if(open){ const old=await app.store.get('edit:'+open.key); if(await app.apply({v,masks})&&app.live()?.key===open.key) did.push({p:open,old,q:structuredClone(app.live().P)}); else bad++; }
    if(!did.length) return done('보정을 붙여넣지 못했어요.');
    last=did; const head=(from?'‘'+from+'’의 보정을 '+did.length+'장에 붙여넣었어요.':did.length+'장에 보정을 붙여넣었어요.')+(bad?' 지금 연 사진에는 붙여넣지 못했어요.':'');
    if(now&&draw.length){ const r=await early(did.filter(d=>d.p!==open&&d.q)); if(r.left.size) thumbs(draw.filter(d=>r.left.has(d.p.key)),me).catch(console.error); return done(head+' '+r.text,true); }
    done(head+(ai&&draw.length?' AI 마스크는 사진을 열 때 자리를 찾아 넣어요.':'')+((v.ai>0||v.ais>0)&&draw.length?' '+[v.ai>0&&'AI 노이즈 제거',v.ais>0&&'AI 선명'].filter(Boolean).join('와 ')+(v.ais>0?'은':'는')+' 사진마다 열거나 내보낼 때 계산해요.':''),true); thumbs(draw,me).catch(console.error);
  }
  const id=()=>Math.random().toString(36).slice(2,10);

  // 목록의 작은 그림에 보정을 입힌다. 사진을 열지 않으므로 대강의 모습이다
  async function small(E,p,q){ const b=await createImageBitmap(await app.thumb(p,800)); E.setImage(b); b.close(); const o=E.outSize(q), f=Math.min(1,800/Math.max(o.w,o.h)), w=Math.max(1,Math.round(o.w*f)), h=Math.max(1,Math.round(o.h*f)), c=document.createElement('canvas'); c.width=w; c.height=h;
    c.getContext('2d').putImageData(new ImageData(E.read(q,w,h),w,h),0,0); return new Promise(ok=>c.toBlob(ok,'image/jpeg',.85)); }
  async function thumbs(l,me){ if(!l.length) return; const E=new PhotoEngine(document.createElement('canvas'));
    try{ for(const {p,q} of l){ if(me!==turn) return; try{
        const img=await small(E,p,q), now=await app.store.get('edit:'+p.key);
        if(me!==turn||!img||!now?.rough||!app.same(now.p,q)) continue; await app.store.put('edit:'+p.key,{...now,img}); app.edited(p.key,true); }catch(e){ console.warn('작은 그림',e); } await new Promise(r=>setTimeout(r)); } }
    finally{ E.gl.getExtension('WEBGL_lose_context')?.loseContext(); } }

  // 다른 기기에서 보정해 그림이 아직 없는 사진의 작은 그림. 목록에 보일 때 한 장씩 만든다
  let desk=null, deskT=0, line=Promise.resolve();
  function sketch(p){ const r=line.then(async()=>{ const e=await app.store.get('edit:'+p.key); if(!e?.rough||e.img||e.size!==p.size) return e?.img; clearTimeout(deskT); desk??=new PhotoEngine(document.createElement('canvas'));
      try{ const img=await small(desk,p,e.p), now=await app.store.get('edit:'+p.key); if(img&&now?.rough&&!now.img&&app.same(now.p,e.p)) await app.store.put('edit:'+p.key,{...now,img},true); return img; }
      finally{ deskT=setTimeout(()=>{ desk?.gl.getExtension('WEBGL_lose_context')?.loseContext(); desk=null; },10000); } }); line=r.catch(()=>{}); return r.catch(e=>{ if(['network','timeout','auth','signed-out','cert'].includes(e.nas?.code)) throw e; console.warn('작은 그림',e); return null; }); }

  // 붙여넣은 AI 설정을 한 장씩 계산해 둔다. 멈추거나 열지 못한 사진은 붙여넣은 그대로 남아서, 그 사진을 열 때 계산한다. left: 그렇게 남은 사진들
  async function early(l){ const ctl=halt=new AbortController(), stop=ctl.signal, left=new Set(l.map(d=>d.p.key)), made=[], bad=[], t0=performance.now(); let shots=null, i=0; wait('AI 설정 계산','AI 설정을 계산한 정도');
    const tell=(name,t)=>{ stop.throwIfAborted(); const s=i?(performance.now()-t0)/1e3/i*(l.length-i):0; $('autoInfo').textContent=name+': '+t+(s>50?' (모두 끝나려면 약 '+Math.ceil(s/60)+'분)':''); };
    try{ await app.settle((t,p)=>tell('지금 연 사진',t+(p==null?'':Math.round(p*100)+'%')));
      for(;i<l.length;i++){ const d=l[i], {p}=d; $('autoBar').value=i/l.length;
        try{ const e=await app.store.get('edit:'+p.key), r=await (shots??=app.shots()).early(p,e,t=>tell('('+(i+1)+'/'+l.length+') '+p.name,t),stop); r.p.log=app.order(e.p.log,r.p);
          await app.store.put('edit:'+p.key,{p:r.p,size:p.size,img:r.img,was:r.was}); d.q=r.p; left.delete(p.key); made.push(...r.keys.map(k=>[k,p.key])); app.edited(p.key,true); }
        catch(x){ if(stop.aborted) break; if(!x.nas&&!x.say) console.error(x); bad.push(p); if(['auth','signed-out','cert','network','timeout'].includes(x.nas?.code)) break; }
        await new Promise(r=>setTimeout(r)); } }
    catch(x){ if(!stop.aborted) console.error(x); }
    finally{ ctl.abort(HALT); halt=null; shots?.close(); $('autoBox').close(); }
    const lost=new Set(); for(const [k,p] of made) if(!await app.has(k)) lost.add(p); const n=l.length-left.size;
    return {left,text:(n?'AI 설정은 '+(left.size?n+'장만':n+'장 모두')+' 계산해 두었어요.':'AI 설정은 계산하지 않았어요.')+(left.size?' 나머지 '+left.size+'장은 사진을 열 때 계산해요.':'')+(bad.length?' 계산하지 못한 사진: '+bad.slice(0,2).map(p=>p.name).join(', ')+(bad.length>2?' 외 '+(bad.length-2)+'장':'')+'.':'')+(lost.size?' 디스크 캐시가 모자라 '+lost.size+'장은 열 때 다시 계산해요. 설정에서 크기를 늘릴 수 있어요.':'')}; }

  // 자동 보정을 고른 여러 장에 한다. 사진마다 재서 저마다의 값을 넣고, 나머지 보정은 그대로 둔다. 되돌리기는 붙여넣기와 같이 쓴다
  const HALT={}; let halt=null; $('autoStop').onclick=()=>{ halt?.abort(HALT); $('autoStop').disabled=true; }; $('autoBox').oncancel=e=>{ e.preventDefault(); $('autoStop').click(); };
  const wait=(t,label)=>{ $('autoTitle').textContent=t; $('autoBar').setAttribute('aria-label',label); $('autoStop').disabled=false; $('autoBar').value=0; $('autoInfo').textContent=''; $('autoBox').showModal(); };
  async function auto(l){ if(!l.length||busy) return; busy=true; const ctl=halt=new AbortController(), stop=ctl.signal; turn++; last=null; done(''); const did=[], bad=[], soon=new Map(); let shots=null, i=0; wait('자동 보정','자동 보정한 정도');
    try{ for(;i<l.length;i++){ const p=l[i], say=t=>{ stop.throwIfAborted(); $('autoInfo').textContent='('+(i+1)+'/'+l.length+') '+p.name+': '+t; $('autoBar').value=i/l.length; };
        // 차례가 오기 전에 다음 사진까지 app.many()장을 함께 읽고 현상해 둔다. 재고 넣는 일은 한 장씩 차례대로 한다
        for(const n of l.slice(i,i+app.many())) if(!soon.has(n)&&app.live()?.key!==n.key) soon.set(n,(shots??=app.shots()).ready(n,stop)); const got=soon.get(p); soon.delete(p);
        try{ say('사진을 재는 중이에요'); const e=await app.store.get('edit:'+p.key), old=e?.size===p.size?e:null;
          if(app.live()?.key===p.key){ app.auto(); did.push({p,old,q:structuredClone(app.live().P)}); }
          else { const r=await (shots??=app.shots()).auto(p,old,say,got), was=r.was, q={...r.p,pre:null}, find=r.find; say('넣는 중이에요'); q.log=app.order(was.log,q); await app.store.put('edit:'+p.key,{p:q,size:p.size,img:r.img,was,find,rough:true}); did.push({p,old,q,find}); app.edited(p.key,true); } }
        catch(x){ if(x===HALT) break; if(!x.nas&&!x.say) console.error(x); bad.push(p); if(['auth','signed-out','cert','network','timeout'].includes(x.nas?.code)){ i++; break; } }
        await new Promise(r=>setTimeout(r)); } }
    finally{ ctl.abort(HALT); halt=null; busy=false; shots?.close(); $('autoBox').close(); }
    last=did.length?did:null; const left=l.length-did.length-bad.length; done([did.length?did.length+'장을 자동 보정했어요.':'',left?left+'장은 하지 않았어요.':'',bad.length?bad.length+'장은 열지 못했어요.':''].filter(Boolean).join(' '),did.length>0); }

  // 되돌리기. 붙여넣은 뒤에 따로 고친 사진은 건드리지 않는다
  $('syncBack').onclick=async()=>{ const l=last; if(!l||busy) return; last=null; busy=true; turn++; let n=0, kept=0;
    try{ for(const {p,old,q,find} of l){ const live=app.live(), here=live?.key===p.key, now=here?live.P:(await app.store.get('edit:'+p.key))?.p, core=x=>!x||app.same(x,app.zero())?null:{...x,...(find&&{masks:0,log:0})};
        if(!app.same(core(now),core(q))){ kept++; continue; }
        if(here) app.reset(old?.p); else if(old) await app.store.put('edit:'+p.key,old); else await app.store.del('edit:'+p.key); app.edited(p.key,!!old); n++; }
      done(n+'장을 전으로 되돌렸어요.'+(kept?' 그 뒤에 고친 '+kept+'장은 그대로 두었어요.':'')); } finally{ busy=false; } };
  $('syncHide').onclick=()=>done('');
  // 연 적이 없던 사진을 열면서 기본 프리셋을 얹었으면, 되돌릴 때 따로 고친 것으로 치지 않는다
  const opened=(key,q,find)=>{ const d=last?.find(d=>d.p.key===key); if(d){ d.q=structuredClone(q); d.find=find; } };
  return { open, quick, auto, opened, sketch, say:t=>done(t), close(){ if($('whenBox').open){ say(null); return true; } if(!$('syncBox').open) return false; $('syncBox').close(); return true; } };
};
}

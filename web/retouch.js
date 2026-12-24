// 지우개와 AI 노이즈 제거의 화면. 계산은 erase.js와 denoise.js, 사진과 보정값은 app.js가 준 함수로 다룬다
self.PhotoRetouch = ({E,get,edit,place,changed,say,store,phone,active,marked}) => {
  const $=id=>document.getElementById(id), body=document.body, stage=$('stage'), top=$('paint'), LIMIT=(phone?250:900)*1048576;
  let key='', sig='', opened=Promise.resolve(), ai='none', job=null, saving=null, auto=false, busy=null, stroke=null, hover=null, erasing=false, painted=[], here=false;
  // painted: 칠해 두고 아직 지우기를 누르지 않은 획, here: 지우기 탭을 보고 있는지
  // ai: none(계산 안 함), run(계산 중), ready(막대가 바로 들음)

  /* 지우개 */
  // 지우는 방식. 이미 지운 곳은 그때 고른 방식을 그대로 쓴다
  let gen=false; const KIND=['사진의 다른 곳을 옮겨 와 채워요. 빠르고 잡티에 좋아요.','AI가 배경을 새로 그려요. 큰 물체에 좋아요. 이 기기 안에서 계산하고, '+(phone?'1분 넘게':'수십 초')+' 걸릴 수 있어요.'];
  const kind=(on,keep)=>{ gen=on; for(const [k,v] of [['eraseCopy',!on],['eraseGen',on]]){ $(k).classList.toggle('on',v); $(k).setAttribute('aria-pressed',v); } $('eraseKindInfo').textContent=KIND[+on]; if(keep) store.put('eraseGen',on); };
  $('eraseCopy').onclick=()=>kind(false,true); $('eraseGen').onclick=()=>kind(true,true); kind(false); store.get('eraseGen').then(v=>{ if(v) kind(true); });
  const eraser=new PhotoErase(E,{small:phone,
    busy:e=>{ busy=e; $('eraseInfo').textContent=e?(e.ai?'AI가 새로 그리고 있어요.':'주변에 맞게 채우고 있어요.')+' 다른 곳을 이어서 칠해도 돼요.':''; lay(); },
    done:()=>{ keepFills(); changed(); },
    fail:(e,x)=>{ edit(P=>{ P.erase=P.erase.filter(i=>i.id!==e.id); }); say(/memory|alloc/i.test(x?.message)?'메모리가 부족해서 지우지 못했어요. 더 작게 칠해 보세요.':'지우지 못했어요. 다시 칠해 보세요.',5000); }});
  // 채운 조각은 다시 계산하지 않도록 기억해 둔다. 없어지면 획으로 다시 만든다
  function keepFills(){ const l=get().erase, m=l.filter(e=>eraser.fills.has(e.id)).map(e=>[e.id,eraser.fills.get(e.id)]); if(m.length) store.put('fix:'+key,{sig,m}); else store.del('fix:'+key); }
  const size=()=>+$('eraseSize').value;
  const at=e=>{ const r=stage.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top]; };
  const src=([x,y])=>{ const {box,dpr,crop}=place(); return E.toSrc(get(),(x*dpr-box.x)/box.w,(y*dpr-box.y)/box.h,crop); };
  const scr=(u,v)=>{ const {box,dpr,crop}=place(), [x,y]=E.fromSrc(get(),u,v,crop); return [(box.x+x*box.w)/dpr,(box.y+y*box.h)/dpr]; };
  function lay(){
    const w=stage.clientWidth, h=stage.clientHeight, d=Math.min(2,devicePixelRatio||1), x=top.getContext('2d'), wet=here?painted:[]; top.hidden=!erasing&&!busy&&!wet.length; if(top.hidden) return;
    if(top.width!==w*d||top.height!==h*d){ top.width=w*d; top.height=h*d; } x.setTransform(d,0,0,d,0,0); x.clearRect(0,0,w,h); x.lineCap=x.lineJoin='round';
    const line=(e,r)=>{ x.strokeStyle='#e8345a'; x.lineWidth=r*2; x.beginPath(); for(let i=0;i<e.p.length;i+=2){ const [a,b]=scr(e.p[i],e.p[i+1]); i?x.lineTo(a,b):x.moveTo(a,b); if(e.p.length===2) x.lineTo(a+.01,b); } x.stroke(); };
    x.globalAlpha=1; const wait=busy?get().erase.slice(get().erase.findIndex(e=>e.id===busy.id)):[];
    for(const e of [...wait.flatMap(e=>[e,...(e.more||[])]),...wet,...(stroke?[stroke]:[])]){ const [a,b]=scr(e.p[0],e.p[1]), q=1/Math.max(E.w,E.h), [c,f]=scr(e.p[0]+e.r/q/E.w,e.p[1]); line(e,Math.max(2,Math.hypot(c-a,f-b))); }
    x.globalCompositeOperation='destination-in'; x.fillStyle='#0007'; x.fillRect(0,0,w,h); x.globalCompositeOperation='source-over';
    if(erasing&&hover){ x.lineWidth=1.5; for(const [c,o] of [['#000a',1],['#fff',0]]){ x.strokeStyle=c; x.beginPath(); x.arc(...hover,size()/2+o,0,7); x.stroke(); } }
  }
  // 단추: 칠한 곳이 있어야 지우기를 누를 수 있다
  function tell(){ const n=get().erase.length; $('eraseGo').disabled=$('eraseOk').disabled=!painted.length; $('eraseUndo').disabled=$('eraseClear').disabled=!n&&!painted.length; marked(); }
  function go(){ if(!painted.length||stroke||!active()) return; const l=eraser.join(painted).map(e=>gen?{...e,ai:1}:e); painted=[]; edit(P=>{ P.erase=[...P.erase,...l]; }); }
  function back(){ if(!here||!painted.length||stroke) return false; painted.pop(); tell(); lay(); return true; }
  // 지우기 탭에 들어오고 나갈 때. 칠해 둔 것은 사진을 바꾸기 전까지 남는다
  function enter(on){ on=on&&active(); if(here&&!on&&painted.length&&active()) say('칠한 곳은 아직 지우지 않았어요. 지우기 탭에서 지우기를 눌러 주세요.',5000); if(on&&!here&&painted.length) say(''); here=on; erase(on); tell(); lay(); }
  function erase(on){ on=on&&active(); if(on===erasing) return; erasing=on; stroke=hover=null; body.classList.toggle('erasing',on); $('eraseBtn').classList.toggle('on',on); $('eraseBtn').setAttribute('aria-pressed',on); lay(); }
  // 사진 위의 포인터. true를 돌려주면 app.js가 사진을 옮기지 않는다
  const pointer={
    down(e,count){ if(!erasing||e.button>0) return false; if(count>1){ stroke=null; hover=null; lay(); return false; } // 두 손가락은 확대와 이동
      const a=at(e), p=src(a), q=src([a[0]+size()/2,a[1]]); if([...p,...q].some(isNaN)) return true;
      const r=Math.hypot((q[0]-p[0])*E.w,(q[1]-p[1])*E.h)/Math.max(E.w,E.h); hover=a; stroke={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),r:+r.toFixed(6),p:p.map(v=>+v.toFixed(5)),last:a}; lay(); return true; },
    move(e){ if(!erasing) return false; hover=at(e); if(stroke) for(const v of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){ const a=at(v), l=stroke.last; if(Math.hypot(a[0]-l[0],a[1]-l[1])<Math.max(2,size()*.12)) continue; const p=src(a); if(p.some(isNaN)) continue; stroke.p.push(...p.map(v=>+v.toFixed(5))); stroke.last=a; } lay(); return !!stroke; },
    up(e){ if(!stroke) return; const {id,r,p}=stroke; stroke=null; if(e.pointerType!=='mouse') hover=null;
      const R=r*Math.max(E.w,E.h); let hit=false; for(let i=0;i<p.length;i+=2) if(p[i]*E.w>-R&&p[i]*E.w<E.w+R&&p[i+1]*E.h>-R&&p[i+1]*E.h<E.h+R) hit=true; // 사진 밖만 칠했으면 버린다
      if(hit&&e.type!=='pointercancel'){ painted.push({id,r,p}); tell(); } lay(); },
  };
  $('view').addEventListener('pointerleave',()=>{ if(!stroke){ hover=null; lay(); } });
  $('eraseBtn').onclick=()=>erase(!erasing); $('eraseGo').onclick=$('eraseOk').onclick=go;
  $('eraseSize').oninput=()=>{ $('eraseSizeN').textContent=size(); if(erasing){ hover=[stage.clientWidth/2,stage.clientHeight/2]; lay(); } };
  $('eraseSize').onchange=()=>{ hover=null; lay(); };
  PhotoSlider($('eraseSize').parentElement,$('eraseSize'),()=>{ $('eraseSize').value=$('eraseSize').defaultValue; $('eraseSizeN').textContent=size(); hover=null; lay(); });
  $('eraseUndo').onclick=()=>back()||edit(P=>{ P.erase=P.erase.slice(0,-1); });
  $('eraseClear').onclick=()=>{ painted=[]; edit(P=>{ P.erase=[]; }); };

  /* AI 노이즈 제거 */
  const show=(t,p)=>{ $('aiInfo').textContent=t; $('aiBar').hidden=p==null; if(p!=null) $('aiBar').value=p; };
  const left=s=>s<50?'1분 안에 끝나요':'약 '+Math.round(s/60+.4)+'분 남았어요';
  const NOTE='사진을 이 기기 안에서 계산해요. 밖으로 보내지 않아요.';
  async function runAi(){
    if(job) return job.done; const c=new AbortController(), me=job={c}; ai='run'; note();
    me.done=(async()=>{
      show('준비하고 있어요',0); await opened; c.signal.throwIfAborted();
      const old=await store.get('ai:'+key); c.signal.throwIfAborted();
      let ok=false; if(old?.sig===sig) try{ show('지난번 결과를 불러오고 있어요',0); await PhotoDenoise.unpack(E,old.blob); ok=true; }catch(e){ if(e.name==='AbortError') throw e; console.warn(e); }
      c.signal.throwIfAborted();
      if(!ok){ let t0=0; await PhotoDenoise.run(E,(x,y,w,h)=>eraser.before('under',x,y,w,h),{tile:phone?256:512,signal:c.signal,progress:p=>{ const t=performance.now(); if(!t0){ t0=t; me.p0=p; } show('노이즈를 지우고 있어요. '+Math.round(p*100)+'%'+(p>me.p0?', '+left((t-t0)/1e3/(p-me.p0)*(1-p)):''),p); }}); }
      E.touchRes(); eraser.layAll(); if(eraser.on.length) E.touchRes(); ai='ready'; changed();
      if(!ok){ const s=saving=saveAi().catch(e=>console.warn('AI 노이즈 제거 결과를 기억하지 못했어요',e)).finally(()=>{ if(saving===s) saving=null; }); }
    })().catch(e=>{ if(job!==me) return; E.dropRes(); ai='none'; const off=()=>edit(P=>{ P.ai=0; }); 
      if(e.name!=='AbortError'){ console.error(e); off(); say(/memory|alloc/i.test(e.message)?'메모리가 부족해서 AI 노이즈 제거를 하지 못했어요.':'AI 노이즈 제거를 하지 못했어요. 다시 해 보세요.',6000); } else if(me.user) off(); })
    .finally(()=>{ if(job===me){ job=null; note(); } });
    return me.done;
  }
  async function saveAi(){ // 최근 것부터 정해 둔 용량까지만 남긴다
    const k=key, s=sig, tex=E.res, blob=await PhotoDenoise.pack(E,(x,y,w,h)=>{ if(E.res!==tex) throw new Error('사진이 바뀌었어요'); return eraser.before('res',x,y,w,h); });
    const all=((await store.get('aiList'))||[]).filter(i=>i.k!==k); all.unshift({k,n:blob.size}); let sum=0; const live=all.filter((i,j)=>(sum+=i.n)<=LIMIT||!j);
    for(const i of all) if(!live.includes(i)) store.del('ai:'+i.k); await store.put('ai:'+k,{sig:s,blob}); store.put('aiList',live);
  }
  function stopAi(user){ if(!job) return; job.user=user; const j=job; j.c.abort(); photoAI.stop(); if(!user){ job=null; ai='none'; } }
  function note(){ const on=ai==='run'; $('aiGo').checked=on||get().ai>0; $('aiStop').hidden=!on; if(!on) show(ai==='ready'&&get().ai>0?'막대로 세기를 바꿀 수 있어요.':NOTE); }
  $('aiGo').onchange=()=>{ if(!active()) $('aiGo').checked=false; else if(!$('aiGo').checked&&job) stopAi(true); else edit(P=>{ P.ai=$('aiGo').checked?50:0; }); };
  $('aiStop').onclick=()=>stopAi(true);

  // 다른 사진을 열면 엔진이 텍스처를 버리면서 부른다
  E.onFree=()=>{ stopAi(false); ai='none'; eraser.reset(); busy=null; auto=false; painted=[]; stroke=null; };
  note(); $('eraseSizeN').textContent=size();
  return {
    pointer, enter, lay, back,
    get saving(){ return saving; }, // 계산한 결과를 저장하는 동안만 약속이 있다
    get erasing(){ return erasing; },
    get painted(){ return painted.length; }, // 어느 탭에서든
    get canBack(){ return here&&painted.length>0; },
    // 사진을 연 뒤에 한 번. k: 사진마다 다른 이름, s: 같은 사진인지 확인할 값
    open(k,s){ key=k; sig=s+'|'+E.w+'x'+E.h; auto=true; const g=eraser.gen; opened=store.get('fix:'+k).then(r=>{ if(g===eraser.gen&&r?.sig===sig) for(const [i,f] of r.m) eraser.fills.set(i,f); }).catch(()=>{}); },
    // 보정값이 바뀔 때마다
    sync(){ const P=get(); tell();
      if(!auto) return; if(P.erase.length||eraser.on.length||eraser.loop) opened.then(()=>eraser.want(get().erase));
      if(P.ai>0&&ai==='none'&&!job) runAi(); else if(!P.ai&&ai==='run'&&!job.c.signal.aborted) stopAi(true); else note(); lay(); },
    before:on=>eraser.hide(on),
    // 저장하기 전에 남은 계산이 끝나기를 기다린다
    async settle(tell){ await opened; while(eraser.loop||job){ tell(job?'AI 노이즈 제거가 끝나기를 기다리고 있어요. ':'지운 곳을 채우고 있어요.',job?$('aiBar').value:null); await Promise.race([eraser.loop,job?.done,new Promise(r=>setTimeout(r,300))].filter(Boolean)); } },
    key(e){ if(here&&e.key==='Enter'&&(e.target===body||e.target.closest('#tabs'))&&painted.length){ go(); return true; } if(!erasing) return false;
      if(e.key==='['||e.key===']'){ const s=$('eraseSize'); s.value=size()*(e.key===']'?1.2:1/1.2); $('eraseSizeN').textContent=size(); lay(); return true; } return false; },
  };
};

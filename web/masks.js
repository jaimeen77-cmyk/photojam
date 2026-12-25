// 포토잼 마스크 화면: 마스크 목록, 붓질, 그라디언트 손잡이, 마스크마다 따로 주는 보정값.
// 마스크를 그리는 일은 engine.js의 MaskEngine이 한다. 좌표는 모두 원본 사진 기준 0~1이다.
{
const $=id=>document.getElementById(id), uid=()=>Math.random().toString(36).slice(2,10), clamp=(a,v,b)=>Math.max(a,Math.min(b,v)), r5=v=>+v.toFixed(5);
const KINDS={subject:'피사체',sky:'하늘',back:'배경',person:'인물',brush:'브러시',linear:'선형 그라디언트',radial:'방사형 그라디언트',color:'색상 범위',lum:'밝기 범위'};
const AI=['subject','sky','back','person'] /* PhotojamAiMask가 있을 때만 보인다 */, OPS={add:['+','더하기'],sub:['−','빼기'],int:['∩','교차']}, MAX=16;
const HINT={linear:'사진 위에서 끌어 주세요. 시작한 쪽이 가장 세고 끝으로 갈수록 약해져요.',radial:'사진 위에서 가운데부터 바깥으로 끌어 주세요.',color:'사진에서 고르고 싶은 색을 눌러 주세요.',brush:'사진 위에 칠해 주세요. 두 손가락으로 확대하고 옮길 수 있어요.'};
const ADJ=[['exp','노출',-4,4,.05],['con','대비'],['hi','밝은 영역'],['sh','어두운 영역'],['wh','흰색 계열'],['bl','검정 계열'],['temp','색온도'],['tint','색조'],['hue','색상'],['sat','채도'],['cla','부분 대비'],['shp','선명도'],['tex','텍스처'],['dhz','디헤이즈']];
// 고른 조각에 따라 나오는 조절 막대: [이름, 표시, 최소, 최대]
const TOOL={brush:[['size','크기',1,100],['fe','페더',0,100],['flow','흐름',1,100]],radial:[['fe','페더',0,100]],color:[['tol','범위',1,100]],lum:[['lo','어두운 쪽 끝',0,100],['hi','밝은 쪽 끝',0,100],['flo','어두운 쪽 부드럽게',0,100],['fhi','밝은 쪽 부드럽게',0,100]]};

const copy=l=>(l||[]).map(m=>({...m,adj:{...m.adj},parts:m.parts.map(p=>({...p,...(p.strokes&&{strokes:[...p.strokes]})}))}));

// app: {E, P, box, dpr, loaded, paint, commit, say, shot, aim: 사진 위에서 고르는 도구(edit-panel.js)}
self.PhotojamMasks=function(app){
  const stage=$('stage'), view=$('view'), svg=$('maskLayer'), body=document.body;
  let on=false, sel=null, part=null, pending=null, asking=null, see=true, live=null, erasing=false, space=false, busy=false, at=null, more=false;
  const tool={size:35,fe:50,flow:100,au:false,er:false};
  const list=()=>app.P().masks, mask=()=>list().find(m=>m.id===sel)||null, piece=()=>mask()?.parts.find(p=>p.id===part)||null;
  const radius=()=>.003+(tool.size/100)**2*.22;

  /* 화면 좌표와 원본 좌표 */
  const put=(u,v)=>{ const b=app.box(),d=app.dpr(),[x,y]=app.E().fromSrc(app.P(),u,v); return [(b.x+x*b.w)/d,(b.y+y*b.h)/d]; };
  const spot=e=>{ const b=app.box(),d=app.dpr(),r=stage.getBoundingClientRect(); return app.E().toSrc(app.P(),((e.clientX-r.left)*d-b.x)/b.w,((e.clientY-r.top)*d-b.y)/b.h); };
  const S=()=>app.E().masks.scale; // 원본 0~1을 긴 변이 1인 좌표로 바꾸는 배율
  const pxPer=(u,v)=>{ const a=put(u,v),b=put(u+.01/S()[0],v); return Math.hypot(a[0]-b[0],a[1]-b[1])*100; };
  // 방사형: 가운데에서 각도 t, 비율 k만큼 떨어진 자리
  const rim=(p,t,k=1)=>{ const s=S(),x=p.rx*k*Math.cos(t),y=p.ry*k*Math.sin(t),c=Math.cos(p.a),n=Math.sin(p.a); return [p.x+(c*x-n*y)/s[0],p.y+(n*x+c*y)/s[1]]; };

  /* 사진 위의 손잡이 */
  function lay(){
    svg.toggleAttribute('hidden',!on||!app.loaded()); if(!on||!app.loaded()) return;
    const p=piece(), pt=a=>a.map(v=>v.toFixed(1)).join(','), dot=(h,[x,y],c='')=>`<g data-h="${h}" class="${c}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22" class="hit"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/></g>`;
    let o='';
    for(const q of mask()?.parts||[]) if(q!==p&&(q.kind==='linear'||q.kind==='radial')) o+=dot('pick:'+q.id,q.kind==='linear'?put((q.x1+q.x2)/2,(q.y1+q.y2)/2):put(q.x,q.y),'other');
    if(p?.kind==='linear'){ const s=S(), dx=(p.x2-p.x1)*s[0], dy=(p.y2-p.y1)*s[1], l=Math.hypot(dx,dy)||1, nx=-dy/l/s[0], ny=dx/l/s[1], far=Math.max(svg.clientWidth,svg.clientHeight)*3;
      for(const [k,c] of [[0,''],[.5,'mid'],[1,'']]){ const x=p.x1+(p.x2-p.x1)*k, y=p.y1+(p.y2-p.y1)*k; // 렌즈 교정이나 원근이 있으면 휘거나 멀리 달아나므로 여러 점으로 잇는다
        const line=Array.from({length:31},(_,i)=>(i-15)/10).map(t=>put(x+nx*t,y+ny*t)).filter(a=>Math.hypot(...a)<far); if(line.length) o+=`<path class="${c}" d="M${line.map(pt).join('L')}"/>`; }
      o+=dot('a',put(p.x1,p.y1),'full')+dot('b',put(p.x2,p.y2))+dot('move',put((p.x1+p.x2)/2,(p.y1+p.y2)/2),'move'); }
    if(p?.kind==='radial'){ const ring=k=>'M'+Array.from({length:72},(_,i)=>pt(put(...rim(p,i*Math.PI/36,k)))).join('L')+'Z';
      o+=`<path d="${ring(1)}"/>`+(p.fe>0&&p.fe<100?`<path class="mid" d="${ring(1-p.fe/100)}"/>`:'');
      for(let i=0;i<4;i++) o+=dot('r'+i,put(...rim(p,i*Math.PI/2)));
      const c=put(p.x,p.y), e=put(...rim(p,-Math.PI/2)), l=Math.hypot(e[0]-c[0],e[1]-c[1])||1, t=[e[0]+(e[0]-c[0])/l*34,e[1]+(e[1]-c[1])/l*34];
      o+=`<path d="M${pt(e)}L${pt(t)}"/>`+dot('turn',t,'turn')+dot('move',c,'move'); }
    if(brushing()&&at){ const [u,v]=spot(at), r=radius()*pxPer(u,v), b=stage.getBoundingClientRect(), x=at.clientX-b.left, y=at.clientY-b.top; o+=`<circle class="ring" cx="${x}" cy="${y}" r="${r.toFixed(1)}"/><circle class="ring in" cx="${x}" cy="${y}" r="${(r*(1-tool.fe/100)).toFixed(1)}"/>`; if(tool.er||erasing) o+=`<path d="M${x-5},${y}h10"/>`; }
    svg.innerHTML=o; svg.classList.toggle('brush',brushing()); svg.classList.toggle('cross',!!pending||picking());
  }
  const brushing=()=>!pending&&piece()?.kind==='brush', picking=()=>pending?.kind==='color'||more&&piece()?.kind==='color';

  /* 만들기와 지우기 */
  function add(kind,extra,op,into){ // into: 조각을 넣을 마스크. 없으면 새 마스크를 만든다
    const p={id:uid(),kind,op:op||'add',inv:false,...extra}, P=app.P(); let m=list().find(m=>m.id===into);
    if(!m){ let n=1; while(list().some(m=>m.name==='마스크 '+n)) n++; m={id:uid(),name:'마스크 '+n,inv:false,off:false,amt:100,adj:{},parts:[]}; P.masks=[...P.masks,m]; }
    m.parts.push(p); sel=m.id; part=p.id; pending=asking=null; more=false; if(!Object.values(m.adj).some(Boolean)) see=true; return p; }
  async function choose(kind){
    const op=asking?.op||'add', into=asking?.into||null, extra=k=>k==='back'?{inv:true}:{};
    if(!into&&list().length>=MAX) return app.say('마스크는 '+MAX+'개까지 만들 수 있어요.',4000);
    if(kind==='brush'){ tool.er=false; add('brush',{strokes:[]},op,into); app.commit(); }
    else if(kind==='lum'){ add('lum',{lo:60,hi:100,flo:20,fhi:0},op,into); app.commit(); }
    else if(AI.includes(kind)){ if(busy) return; busy=true; render(); const shot=app.shot(); app.say(({subject:'피사체를',back:'배경을',sky:'하늘을',person:'인물을'})[kind]+' 찾고 있어요'); await new Promise(r=>setTimeout(r,60));
      try{ const data=await PhotojamAiMask.find(kind,app.E(),app.zero()); if(app.shot()!==shot) return; app.say('');
        if(!data) return app.say(({subject:'또렷한 피사체를',back:'또렷한 피사체를',sky:'하늘을',person:'사람을'})[kind]+' 찾지 못했어요. 브러시로 칠해 보세요.',6000);
        add('ai',{what:kind,data,...extra(kind)},op,list().some(m=>m.id===into)?into:null); app.commit(); }
      catch(e){ console.error(e); if(app.shot()===shot) app.say('자동으로 고르지 못했어요. 다시 해 보거나 브러시로 칠해 주세요.',6000); }
      finally{ busy=false; render(); } }
    else { pending={kind,op,into}; asking=null; render(); lay(); }
  }
  const drop=()=>{ const m=mask(), p=piece(); if(!m) return; if(p&&m.parts.length>1){ m.parts=m.parts.filter(q=>q!==p); if(m.parts[0]) m.parts[0].op='add'; part=m.parts.at(-1).id; } else { app.P().masks=list().filter(q=>q!==m); sel=part=null; } app.commit(); };

  /* 사진 위에서 끌기. 두 번째 손가락이 닿으면 하던 일을 멈추고 확대와 이동으로 넘긴다 */
  let first=null; const passed=new Set();
  const pass=e=>{ passed.add(e.pointerId); view.onpointerdown(e); };
  addEventListener('pointerup',e=>passed.delete(e.pointerId),true); addEventListener('pointercancel',e=>passed.delete(e.pointerId),true);
  svg.onpointerdown=e=>{ e.preventDefault(); at=e;
    if(first&&first.e.pointerId!==e.pointerId){ const f=first; first=null; live=at=null; f.undo(); app.sync(); pass(f.e); pass(e); return; }
    if(passed.size||e.button===1||space){ if(e.pointerType!=='mouse') at=null; return pass(e); }
    if(e.button) return;
    const h=e.target.closest?.('[data-h]')?.dataset.h, was=copy(list()), wasSel=[sel,part,pending], undo=()=>{ app.P().masks=was; [sel,part,pending]=wasSel; };
    const go=move=>{ first={e,undo}; live=e=>{ if(!isNaN(spot(e)[0])) move(e); }; svg.setPointerCapture(e.pointerId); };
    const [u,v]=spot(e), s=S(); if(isNaN(u)) return;
    if(h?.startsWith('pick:')&&!pending){ part=h.slice(5); render(); return lay(); }
    if(picking()){ const c=app.E().pick(clamp(0,u,1),clamp(0,v,1)); if(u<0||v<0||u>1||v>1) return;
      if(pending){ add('color',{tol:35,picks:[c]},pending.op,pending.into); } else { const p=piece(); p.picks=[...p.picks,c].slice(-8); } app.commit(); return; }
    if(pending?.kind==='linear'){ let p; return go(e=>{ const [x,y]=spot(e); if(!p&&Math.hypot((x-u)*s[0],(y-v)*s[1])<.01) return; p??=add('linear',{x1:r5(u),y1:r5(v)},pending.op,pending.into); [p.x2,p.y2]=snap(u,v,x,y,e.shiftKey); }); }
    if(pending?.kind==='radial'){ let p; return go(e=>{ const [x,y]=spot(e), dx=Math.abs(x-u)*s[0], dy=Math.abs(y-v)*s[1]; if(!p&&Math.hypot(dx,dy)<.01) return; p??=add('radial',{x:r5(u),y:r5(v),a:0,fe:50},pending.op,pending.into); p.rx=r5(Math.max(.01,dx)); p.ry=r5(Math.max(.01,dy)); if(e.shiftKey) p.rx=p.ry=Math.max(p.rx,p.ry); }); }
    const p=piece();
    if(p&&h&&!brushing()){ const o={...p};
      return go(e=>{ const [x,y]=spot(e), dx=x-u, dy=y-v;
        if(p.kind==='linear'){ if(h==='a') [p.x1,p.y1]=snap(o.x2,o.y2,o.x1+dx,o.y1+dy,e.shiftKey); else if(h==='b') [p.x2,p.y2]=snap(o.x1,o.y1,o.x2+dx,o.y2+dy,e.shiftKey); else { p.x1=r5(o.x1+dx); p.x2=r5(o.x2+dx); p.y1=r5(o.y1+dy); p.y2=r5(o.y2+dy); } }
        else if(h==='move'){ p.x=r5(o.x+dx); p.y=r5(o.y+dy); }
        else { const X=(x-o.x)*s[0], Y=(y-o.y)*s[1]; if(h==='turn'){ p.a=Math.atan2(Y,X)+Math.PI/2; if(e.shiftKey) p.a=Math.round(p.a/(Math.PI/12))*Math.PI/12; p.a=r5(p.a); }
          else { const c=Math.cos(o.a),n=Math.sin(o.a), q=+h[1]%2?Math.abs(-n*X+c*Y):Math.abs(c*X+n*Y); p[+h[1]%2?'ry':'rx']=r5(Math.max(.01,q)); if(e.shiftKey) p.rx=p.ry=r5(Math.max(.01,q)); } } }); }
    if(brushing()){ const w={id:uid(),r:r5(radius()),fe:tool.fe,flow:tool.flow,au:tool.au,er:tool.er||erasing,p:[r5(u),r5(v)]}; p.strokes=[...p.strokes,w]; app.paint();
      return go(e=>{ for(const q of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){ const [x,y]=spot(q), n=w.p.length; if(!isNaN(x)&&Math.hypot((x-w.p[n-2])*s[0],(y-w.p[n-1])*s[1])>=w.r*.12) w.p.push(r5(x),r5(y)); } }); }
    pass(e);
  };
  // Shift를 누르면 가로나 세로로 맞춘다
  const snap=(x0,y0,x,y,on)=>{ const s=S(); if(on){ if(Math.abs(x-x0)*s[0]>Math.abs(y-y0)*s[1]) y=y0; else x=x0; } return [r5(x),r5(y)]; };
  svg.onpointermove=e=>{ at=e; if(live&&first?.e.pointerId===e.pointerId){ live(e); app.paint(); } else if(brushing()) lay(); };
  svg.onpointerup=svg.onpointercancel=e=>{ if(first?.e.pointerId!==e.pointerId) return; const f=first; first=null; live=null; if(e.type==='pointercancel'){ f.undo(); app.sync(); } else app.commit(); if(e.pointerType!=='mouse') at=null; lay(); };
  svg.onpointerleave=e=>{ if(!first&&e.pointerType==='mouse'){ at=null; lay(); } };
  svg.ondblclick=e=>{ if(!pending&&!brushing()) view.ondblclick(e); };

  /* 조절 막대 */
  const row=(host,id,label,min,max,st,get,set,zero,done)=>{ const d=document.createElement('div'); d.className='s'; const phone=matchMedia('(pointer:coarse)').matches;
    d.innerHTML=`<label for="${id}">${label}</label><input id="${id}N" type="number" aria-label="${label} 값" min="${min}" max="${max}" step="${st}" inputmode="${phone&&min<0?'text':'decimal'}"><input id="${id}" type="range" min="${min}" max="${max}" step="${st}">`; host.append(d);
    const r=d.lastChild, n=r.previousSibling, show=()=>{ r.value=get(); n.value=+(+get()).toFixed(2); };
    r.oninput=()=>{ let v=+r.value; if(min<0&&Math.abs(v)<(max-min)*.008) v=0; set(v); n.value=v; app.paint(); }; r.onchange=()=>done(); n.onfocus=()=>n.select();
    n.onchange=()=>{ const v=parseFloat(n.value); set(clamp(min,isNaN(v)?zero:v,max)); show(); done(); }; PhotoSlider(d,r,()=>{ set(zero); show(); done(); }); return show; };
  const hide=()=>{ if(see){ see=false; $('maskSee').checked=false; app.paint(); } }; // 빨간 표시를 끈다
  // 고른 마스크의 보정값 하나를 정한다. 아무것도 하지 않는 값(zero)이면 지운다
  const give=(k,v,zero=0)=>{ const m=mask(); if(!m) return; if(v===zero) delete m.adj[k]; else m.adj[k]=v; hide(); };
  const shows=[row($('maskAdj'),'m_amt','마스크 세기',0,200,1,()=>mask()?.amt??100,v=>mask().amt=v,100,app.commit)];
  for(const [k,t,min=-100,max=100,st=1] of ADJ) shows.push(row($('maskAdj'),'m_'+k,t,min,max,st,()=>mask()?.adj[k]||0,v=>give(k,v),0,app.commit));
  shows.push(PhotojamMaskFx({host:$('maskAdj'),row,mask,give,hide,app}));
  const tools={};
  for(const [kind,l] of Object.entries(TOOL)){ const d=document.createElement('div'); $('maskTool').prepend(d); const br=kind==='brush';
    tools[kind]={d,shows:l.map(([k,t,min,max])=>row(d,'t_'+kind+'_'+k,t,min,max,1,()=>br?tool[k]:piece()?.kind===kind?piece()[k]:min,v=>{ if(br) tool[k]=v; else { const p=piece(); p[k]=v; if(k==='lo'&&p.hi<v) p.hi=v; if(k==='hi'&&p.lo>v) p.lo=v; } },{size:35,fe:50,flow:100,tol:35,lo:0,hi:100,flo:20,fhi:20}[k],br?lay:app.commit))}; }

  /* 목록 */
  const btn=(t,label,fn,c='')=>{ const b=document.createElement('button'); b.type='button'; b.textContent=t; b.title=label; b.setAttribute('aria-label',label); b.className=c; b.onclick=fn; return b; };
  const nameOf=p=>KINDS[p.kind==='ai'?p.what:p.kind];
  function render(){
    const host=$('maskList'), kinds=$('maskKinds'), m=mask(), p=piece(), some=list().length>0; $('maskNew').after(kinds); host.replaceChildren();
    for(const q of list()){ const d=document.createElement('div'), cur=q===m; d.className='mk'+(cur?' on':'')+(q.off?' off':'');
      const nm=btn(q.name,q.name+' 고르기',()=>{ pending=asking=null; more=false; if(sel!==q.id){ sel=q.id; part=q.parts.at(-1)?.id; see=!Object.values(q.adj).some(Boolean); } render(); app.paint(); },'nm'); nm.setAttribute('aria-pressed',cur);
      nm.ondblclick=()=>rename(q,nm);
      d.append(nm,btn(q.off?'켜기':'끄기',q.name+(q.off?' 켜기':' 잠시 끄기'),()=>{ q.off=!q.off; app.commit(); })); host.append(d);
      if(!cur) continue;
      q.parts.forEach((r,i)=>{ const e=document.createElement('div'); e.className='mp'+(r===p?' on':''); const [sym,label]=OPS[i?r.op:'add'];
        const op=btn(sym,i?label+'. 눌러서 바꾸기':label,()=>{ r.op={add:'sub',sub:'int',int:'add'}[r.op]; app.commit(); },'op'); op.disabled=!i;
        const n=btn(nameOf(r),nameOf(r)+' 고르기',()=>{ part=r.id; pending=null; more=false; render(); lay(); },'nm'); n.setAttribute('aria-pressed',r===p);
        const iv=btn('반전',nameOf(r)+' 반전',()=>{ r.inv=!r.inv; app.commit(); },r.inv?'flag':''); iv.setAttribute('aria-pressed',r.inv);
        e.append(op,n,iv,btn('×',nameOf(r)+' 지우기',()=>{ part=r.id; drop(); })); host.append(e); });
      const a=document.createElement('div'); a.className='row'; for(const k of ['add','sub','int']){ const b=btn(OPS[k][1],'이 마스크에 '+OPS[k][1],()=>{ pending=null; asking=asking?.op===k&&asking.into===q.id?null:{op:k,into:q.id}; render(); }); if(asking?.op===k) b.classList.add('flag'); a.append(b); }
      const c=document.createElement('div'); c.className='row'; const inv=btn('반전','마스크 전체 반전',()=>{ q.inv=!q.inv; app.commit(); },q.inv?'flag':''); inv.setAttribute('aria-pressed',q.inv);
      c.append(inv,btn('복제','마스크 복제',()=>{ if(list().length>=MAX) return app.say('마스크는 '+MAX+'개까지 만들 수 있어요.',4000); const [n]=copy([q]); n.id=uid(); n.name=q.name+' 복사'; n.parts.forEach(p=>p.id=uid()); app.P().masks=[...list(),n]; sel=n.id; part=n.parts.at(-1)?.id; app.commit(); }),btn('이름','마스크 이름 바꾸기',()=>rename(q,nm)),btn('삭제','마스크 삭제',()=>{ app.P().masks=list().filter(x=>x!==q); sel=part=null; app.commit(); }));
      host.append(a,c); if(asking?.into===q.id) host.append(kinds); } // 더하기, 빼기, 교차를 누르면 고르는 칸이 그 마스크의 단추 바로 아래에 나오고 새 마스크는 그 밑으로 내려간다
    const choosing=!pending&&(asking||!some);
    $('maskNew').hidden=!some||!!choosing&&!asking?.into; $('maskNew').textContent=pending?'취소':'새 마스크';
    $('maskKinds').hidden=!choosing; $('maskKindsTitle').textContent=asking?.into?'무엇을 '+({add:'더할까요?',sub:'뺄까요?',int:'교차할까요?'})[asking.op]:'어디를 고를까요?'; for(const b of $('maskKinds').querySelectorAll('button')) b.disabled=busy||!app.loaded();
    if(pending&&!some) $('maskNew').hidden=false;
    const hint=pending?HINT[pending.kind]:brushing()&&!p.strokes.length?HINT.brush:more?'더 넣을 색을 사진에서 눌러 주세요.':''; $('maskHint').textContent=hint;
    $('maskEdit').hidden=!m||!!pending; if(!m) return;
    for(const [k,t] of Object.entries(tools)){ t.d.hidden=p?.kind!==k; if(!t.d.hidden) t.shows.forEach(f=>f()); }
    $('brushMode').hidden=p?.kind!=='brush'; $('brushAdd').classList.toggle('flag',!tool.er); $('brushEr').classList.toggle('flag',tool.er); $('brushAdd').setAttribute('aria-pressed',!tool.er); $('brushEr').setAttribute('aria-pressed',tool.er); $('brushAutoRow').hidden=p?.kind!=='brush'; $('brushAuto').checked=tool.au;
    $('pickMore').hidden=p?.kind!=='color'; $('pickMore').classList.toggle('flag',more); $('maskSee').checked=see; shows.forEach(f=>f());
  }
  function rename(m,b){ const i=document.createElement('input'); i.value=m.name; i.maxLength=30; i.setAttribute('aria-label','마스크 이름'); i.className='nm'; b.replaceWith(i); i.focus(); i.select(); let done=false;
    const end=ok=>{ if(done) return; done=true; const v=i.value.trim(); if(ok&&v) m.name=v; app.commit(); }; i.onblur=()=>end(true); i.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') end(true); else if(e.key==='Escape') end(false); }; }
  for(const [k,t] of Object.entries(KINDS)) if(!AI.includes(k)||self.PhotojamAiMask) $('maskKinds').lastElementChild.append(btn(t.replace(' 그라디언트',''),t+' 마스크',()=>choose(k)));
  $('maskNew').onclick=()=>{ if(pending) pending=null; else asking=asking&&!asking.into?null:{op:'add',into:null}; render(); lay(); };
  $('brushAdd').onclick=()=>{ tool.er=false; render(); }; $('brushEr').onclick=()=>{ tool.er=true; render(); }; $('brushAuto').onchange=e=>{ tool.au=e.target.checked; };
  $('pickMore').onclick=()=>{ more=!more; render(); lay(); };
  $('maskSee').onchange=e=>{ see=e.target.checked; app.paint(); };
  $('maskReset').onclick=()=>{ const m=mask(); m.adj={}; m.amt=100; app.commit(); };
  $('maskDone').onclick=()=>app.leave();
  for(const k of ['maskList','maskNew','maskKinds','maskTool']) $(k).addEventListener('click',()=>app.aim()?.stop(),true); // 다른 마스크나 도구를 고르면 색 고르기를 끝낸다

  addEventListener('keydown',e=>{ if(!on||document.querySelector('dialog[open]')||e.target.type==='number'||e.target.type==='text') return; const k=e.key; if(k==='Escape'&&app.aim()?.on) return; // 색 고르기를 끄는 일은 app.js가 한다
    if(k==='Alt'){ erasing=true; if(brushing()) e.preventDefault(); lay(); } else if(e.ctrlKey||e.metaKey) return;
    else if(k===' '&&e.target.tagName!=='BUTTON'&&e.target.type!=='checkbox'){ space=true; e.preventDefault(); } else if(e.code==='KeyO') $('maskSee').click();
    else if(k==='['||k===']'){ tool.size=clamp(1,tool.size+(k==='['?-4:4),100); render(); lay(); } else if(k==='Delete'||k==='Backspace') drop();
    else if(k==='Escape'){ e.preventDefault(); if(pending||asking||more){ pending=asking=null; more=false; render(); lay(); } else app.leave(); } });
  addEventListener('keyup',e=>{ if(e.key==='Alt'){ erasing=false; lay(); } if(e.key===' ') space=false; }); addEventListener('blur',()=>{ erasing=space=false; });

  return {
    get on(){ return on; },
    // 글쇠로 새 마스크 만들기. 아직 칠하지 않은 브러시가 있으면 그것을 쓴다
    start(kind){ if(!app.loaded()||kind==='brush'&&brushing()&&!piece().strokes.length) return; asking=null; choose(kind); },
    show(v){ if(on===v) return; on=v; pending=asking=null; more=false; at=null; body.classList.toggle('masking',v); if(v&&!mask()&&list().length){ sel=list()[0].id; part=list()[0].parts.at(-1)?.id; see=!Object.values(list()[0].adj).some(Boolean); } render(); app.paint(); },
    sync(){ const m=mask(); if(!m) sel=part=null; else if(!piece()) part=m.parts.at(-1)?.id||null; if(on) render(); },
    reset(){ sel=part=pending=asking=null; more=false; first=live=null; if(on&&list().length){ sel=list()[0].id; see=false; } },
    overlay:()=>on&&see&&sel?list().findIndex(m=>m.id===sel):-1, lay,
  };
};
PhotojamMasks.copy=copy;
}

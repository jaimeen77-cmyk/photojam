// 인물수정 탭. 얼굴과 피부는 person-find.js가 찾고, 피부를 보정하는 일은 engine.js의 SkinEngine과 셰이더가 한다.
// P.person: null이거나 {v:{항목:값}, body:0이면 몸 피부는 빼기, fix:{얼굴 번호:[옮긴 거리 x, y, 배율, 각도]}}. 찾은 얼굴은 사진마다 다시 계산하므로 저장하지 않는다
self.PhotoPerson = ({E,get,zero,place,loaded,shot,say,paint,commit,changed}) => {
  const $=id=>document.getElementById(id), stage=$('stage'), svg=$('faceLayer'), {EYES,LIPS,moved,sum}=PhotojamPerson;
  const LIST=[['sm','부드럽게'],['tx','질감',-100],['po','모공 줄이기'],['bl','잡티 제거'],['fr','주근깨·기미'],['ev','톤 고르게'],['sh','번들거림 줄이기'],['br','피부 밝기',-100],['gl','미간 주름'],['dk','다크서클']];
  const FACE=['gl','dk']; // 얼굴을 찾아야 쓸 수 있는 항목
  const SETS=[['자연스럽게',{sm:25,po:20,bl:45,ev:20,sh:20,dk:25}],['화사하게',{sm:35,po:30,bl:55,fr:20,ev:35,sh:20,br:25,dk:40}],['프로필 사진',{sm:45,po:40,bl:80,fr:40,ev:40,sh:45,br:10,gl:40,dk:50}],['초기화',null]];
  const kept=new Map(); // 최근 사진들에서 찾은 결과
  let on=false, key='', found=null, job=null, failed=false, fitting=false, laid='', drag=null;
  const val=k=>get().person?.v?.[k]||0, fixes=()=>get().person?.fix||{};
  // 아무것도 하지 않은 값은 null로 둔다. 그래야 보정하지 않은 사진으로 친다
  function set(o){ const p={v:{},...get().person,...o}, v=Object.fromEntries(Object.entries(p.v).filter(e=>e[1])), n={v}; if(p.body===0) n.body=0; if(p.fix&&Object.keys(p.fix).length) n.fix=p.fix; get().person=Object.keys(v).length||n.body===0||n.fix?n:null; }

  /* 찾기 */
  function find(again){
    if(job) return job; if(!loaded()) return Promise.resolve(); if(again){ kept.delete(key); found=null; } failed=false;
    const me=shot(), k=key, mine=()=>me===shot()&&k===key;
    const run=job=(async()=>{ await new Promise(r=>setTimeout(r,30)); if(!mine()) return;
      const r=await PhotojamPerson.find(E,zero(),get().rot); if(!mine()) return; kept.set(k,r); while(kept.size>6) kept.delete(kept.keys().next().value); use(r); })()
      .catch(e=>{ if(mine()){ console.error(e); failed=true; } }).finally(()=>{ if(job===run) job=null; if(mine()) show(); });
    show(); return run;
  }
  function use(r){ found=r; laid=''; apply(); show(); changed(); }
  // 찾은 자리를 그래픽 카드에 올린다. 손으로 맞춘 자리가 바뀌면 다시 올린다
  function apply(){ if(!found) return; const s=JSON.stringify(fixes()); if(s===laid) return; laid=s; E.skin.set(PhotojamPerson.plane(found,fixes())); }

  /* 화면 */
  const rows=LIST.map(([k,label,min=0])=>{ const d=document.createElement('div'), id='p_'+k; d.className='s';
    d.innerHTML=`<label for="${id}">${label}</label><input id="${id}N" type="number" aria-label="${label} 값" min="${min}" max="100" step="1" inputmode="${min<0&&matchMedia('(pointer:coarse)').matches?'text':'decimal'}"><input id="${id}" type="range" min="${min}" max="100" step="1">`; $('personSliders').append(d);
    const r=$(id), n=$(id+'N'), put=v=>set({v:{...get().person?.v,[k]:v}});
    r.oninput=()=>{ let v=+r.value; if(min<0&&Math.abs(v)<2) v=0; put(v); n.value=v; paint(); }; r.onchange=()=>commit();
    n.onchange=()=>{ put(Math.max(min,Math.min(100,Math.round(parseFloat(n.value)||0)))); commit(); }; n.onfocus=()=>n.select();
    PhotoSlider(d,r,()=>{ if(r.disabled) return; put(0); commit(); }); return {k,r,n}; });
  const sets=SETS.map(([t,v])=>{ const b=document.createElement('button'); b.type='button'; b.textContent=t; b.onclick=()=>{ if(v) set({v:{...v}}); else get().person=null; commit(); }; $('personSets').append(b); return {b,v}; });
  function show(){
    const n=found?.faces.length||0, any=!!(n||found?.body), p=get().person, same=v=>JSON.stringify(LIST.map(([k])=>v[k]||0))===JSON.stringify(LIST.map(([k])=>val(k)));
    $('personInfo').textContent=job?'얼굴을 찾고 있어요.':failed?'얼굴을 찾지 못했어요. 얼굴 다시 찾기를 눌러 주세요.':!found?'':n?'얼굴 '+(n>1?n+'개를':'하나를')+' 찾았어요.':found.body?'얼굴은 찾지 못했지만 몸 피부는 찾았어요.':'사람을 찾지 못했어요. 사진이 누워 있으면 자르기에서 똑바로 돌린 뒤 다시 찾아 주세요.';
    for(const {k,r,n:i} of rows){ r.value=i.value=val(k); r.disabled=i.disabled=!any||FACE.includes(k)&&!n; }
    for(const {b,v} of sets){ const is=!!v&&same(v); b.disabled=v?!any:!p; b.classList.toggle('on',is); if(v) b.setAttribute('aria-pressed',is); }
    $('personBody').checked=p?.body!==0; $('personBody').disabled=!found?.body||!n; $('personFind').disabled=!!job||!loaded(); if(!n) fitting=false;
    $('personFit').disabled=!n; $('personFit').classList.toggle('flag',fitting); $('personFit').setAttribute('aria-pressed',fitting); $('personFitHint').hidden=!fitting; $('personFitOff').disabled=!Object.keys(fixes()).length; lay();
  }
  $('personBody').onchange=e=>{ set({body:e.target.checked?1:0}); commit(); };
  $('personFind').onclick=()=>{ if(p0()) commit(); find(true); }; const p0=()=>{ if(!get().person?.fix) return false; set({fix:null}); return true; };
  $('personFit').onclick=()=>{ fitting=!fitting; show(); }; $('personFitOff').onclick=()=>{ if(p0()) commit(); };

  /* 사진 위에서 얼굴 자리 맞추기 */
  const scr=(u,v)=>{ const {box,dpr}=place(), [x,y]=E.fromSrc(get(),u,v); return [(box.x+x*box.w)/dpr,(box.y+y*box.h)/dpr]; };
  const src=e=>{ const {box,dpr}=place(), r=stage.getBoundingClientRect(); return E.toSrc(get(),((e.clientX-r.left)*dpr-box.x)/box.w,((e.clientY-r.top)*dpr-box.y)/box.h); };
  const mid=p=>sum(p,[10,152,234,454]);
  // 얼굴 둘레의 타원 위의 점. t: 얼굴이 선 방향에서 잰 각도, k: 배율
  const rim=(p,t,k=1)=>{ const [cx,cy]=mid(p), dx=(p[454*2]-p[234*2])*E.w/2, dy=(p[454*2+1]-p[234*2+1])*E.h/2, ux=(p[152*2]-p[20])*E.w/2, uy=(p[152*2+1]-p[21])*E.h/2, c=Math.cos(t)*k*1.08, s=Math.sin(t)*k*1.08; return [cx+(dx*c+ux*s)/E.w,cy+(dy*c+uy*s)/E.h]; };
  function lay(){
    const see=on&&fitting&&!!found&&loaded(); svg.toggleAttribute('hidden',!see); if(!see) return; const path=l=>'M'+l.map(([u,v])=>scr(u,v).map(n=>n.toFixed(1)).join(' ')).join('L')+'Z';
    const dot=(h,[x,y])=>`<g data-h="${h}" class="${h.split(':')[0]}"><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/></g>`;
    svg.innerHTML=found.faces.map((f,i)=>{ const p=moved(f,fixes()[i],E.w,E.h), pt=n=>[p[n*2],p[n*2+1]];
      return `<path class="rim" d="${path(Array.from({length:48},(_,j)=>rim(p,j*Math.PI/24)))}"/>`+[...EYES,LIPS].map(l=>`<path d="${path(l.map(pt))}"/>`).join('')+dot('move:'+i,scr(...mid(p)))+dot('turn:'+i,scr(...rim(p,-Math.PI/4,1.12))); }).join('');
  }
  svg.onpointerdown=e=>{ const h=e.target.closest('[data-h]')?.dataset.h; if(!h||e.button>0||drag) return; e.preventDefault(); const [kind,i]=h.split(':'), was=get().person, f=[...(fixes()[i]||[0,0,1,0])], s=src(e); if(s.some(isNaN)) return;
    const c=mid(moved(found.faces[i],f,E.w,E.h)), at=q=>[(q[0]-c[0])*E.w,(q[1]-c[1])*E.h], a=at(s); svg.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,was,move:v=>{ const q=src(v); if(q.some(isNaN)) return; const b=at(q); let n;
      if(kind==='move') n=[f[0]+q[0]-s[0],f[1]+q[1]-s[1],f[2],f[3]]; else n=[f[0],f[1],Math.max(.3,Math.min(3,f[2]*Math.hypot(...b)/Math.max(1,Math.hypot(...a)))),f[3]+Math.atan2(b[1],b[0])-Math.atan2(a[1],a[0])];
      set({fix:{...fixes(),[i]:n.map(x=>+x.toFixed(5))}}); lay(); }}; };
  svg.onpointermove=e=>{ if(drag?.id===e.pointerId) drag.move(e); };
  svg.onpointerup=svg.onpointercancel=e=>{ if(drag?.id!==e.pointerId) return; const d=drag; drag=null; if(e.type==='pointercancel'){ get().person=d.was; show(); } else commit(); };

  show();
  return {
    lay,
    // 적용한 보정 목록에 보일 줄 [이름, 표시, 값]과, 그 줄만 없애기
    rows:P=>[...LIST.filter(([k])=>P.person?.v?.[k]).map(([k,t])=>[k,t,P.person.v[k]]),...(P.person?.body===0?[['body','몸 피부 빼기']]:[]),...(P.person?.fix?[['fix','얼굴 위치 맞추기']]:[])],
    drop(k){ set(k==='body'?{body:1}:k==='fix'?{fix:null}:{v:{...get().person?.v,[k]:0}}); },
    // 사진을 연 뒤에 한 번. k: 사진마다 다른 이름
    open(k){ key=k+'|'+E.w+'x'+E.h; found=job=null; failed=fitting=false; laid=''; drag=null; const r=kept.get(key); if(r){ kept.delete(key); kept.set(key,r); use(r); } show(); },
    show(v){ on=v; if(v&&loaded()&&!found&&!failed) find(); lay(); },
    // 보정값이 바뀔 때마다. 저장해 둔 보정값이 있는 사진은 탭을 열지 않아도 얼굴을 찾는다
    sync(){ if(get().person&&!found&&!failed) find(); apply(); show(); },
    // 저장하기 전에 찾기가 끝나기를 기다린다
    async settle(tell){ while(job){ tell('얼굴을 찾고 있어요.'); await job; } if(get().person&&failed) say('얼굴을 찾지 못해서 인물수정은 빠졌어요.',6000); },
  };
};

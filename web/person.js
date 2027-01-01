// 인물수정 탭. 얼굴과 피부는 person-find.js가 찾고, 피부를 보정하는 일은 engine.js의 SkinEngine과 셰이더가 한다.
// P.person: null이거나 {v:{항목:값}, s:{k:고른 스타일, n:강도}, c:{l,c,s,w,h: 입술, 볼, 섀도, 옷, 머리의 색}, hl:[머리선의 점마다 옮긴 거리], body:0이면 몸 피부는 빼기, fix:{얼굴 번호:[옮긴 거리 x, y, 배율, 각도]}}. 찾은 얼굴은 보정값에 넣지 않고 디스크 캐시에 따로 둔다('face:'). 없으면 다시 찾는다
self.PhotoPerson = ({E,get,zero,store,place,loaded,shot,say,paint,commit,changed}) => {
  const $=id=>document.getElementById(id), stage=$('stage'), svg=$('faceLayer'), {EYES,LIPS,moved,sum}=PhotojamPerson;
  // [제목, [[항목, 이름, 가장 작은 값(없으면 0)], …]]. 눈 모양은 뒤에 R, L을 붙여 눈마다 담는다(R: 사진 속 사람의 오른쪽 눈)
  const GROUPS=[
    ['texture','피부 결',[['sm','부드럽게'],['tx','질감',-100],['po','모공 줄이기'],['sl','매끄럽게'],['go','광택']]],
    ['tone','잡티와 톤',[['bl','잡티 제거'],['mo','점 제거'],['fr','주근깨·기미'],['ev','톤 고르게'],['bd','수염 자국'],['sh','번들거림 줄이기'],['br','피부 밝기',-100],['mt','몸을 얼굴 톤에 맞추기']]],
    ['wrinkle','주름',[['fo','이마 주름'],['gl','미간 주름']]],
    ['eye','눈',[['wh','흰자 맑게'],['ir','눈동자 선명하게'],['dk','다크서클'],['bg','눈밑 지방'],['bw','눈썹 또렷하게']]],
    ['shape','눈 모양',[['ez','눈 크기',-100],['ex','좌우로 벌리기',-100],['ey','위아래로 벌리기',-100],['el','눈 가로 길이',-100],['ea','눈꼬리 각도',-100],['eg','눈 간격',-100]]],
    ['mouth','입',[['te','치아 미백']]],
    ['hair','머리카락',[['gr','흰머리 줄이기'],['gc','흰머리 덮기'],['gn','흰머리 범위',-100],['hc','머리 색 바꾸기'],['hl','머리선 채우기']]],
    ['body','몸 피부',[['bb','몸 피부 밝기',-100],['bs','몸 피부 부드럽게'],['bm','몸 점 제거']]],
    ['makeup','화장',[['ml','입술'],['mg','입술 광택'],['mc','볼'],['ms','아이섀도'],['mi','아이라인'],['mb','눈썹 화장'],['mk','윤곽 음영'],['mh','하이라이트']]],
    ['figure','몸매',[['wd','몸 폭',-100],['ws','허리 굵기',-100],['ar','팔 굵기',-100],['lg','다리 굵기',-100],['hp','골반·엉덩이',-100]]],
    ['ratio','비율',[['sw','어깨 너비',-100],['tr','승모근 낮추기'],['nk','목 길이',-100],['ll','다리 길이'],['hd','머리 크기',-100]]],
    ['chest','가슴',[['ch','가슴',-100],['cu','가슴 올림',-100]]],
    ['cloth','의상',[['cw','옷 주름 펴기'],['cc','옷 색 바꾸기']]]];
  const LIST=GROUPS.flatMap(g=>g[2]), SHAPE=GROUPS[4][2].map(l=>l[0]), MAKEUP=GROUPS[8][2].map(l=>l[0]), POSE=GROUPS.slice(9,12).flatMap(g=>g[2].map(l=>l[0])), BASIC=['sm','tx','po','bl','fr','ev','sh','br','gl','dk']; // BASIC: 자리 그림 한 장으로 되는 피부 항목
  const QUICK=[...BASIC,'wh','ir','bw','te']; // 빠른 설정이 바꾸는 항목
  const FACE=['gl','fo','bd','mt',...GROUPS[3][2].map(l=>l[0]),...SHAPE,'te','hl',...MAKEUP]; // 얼굴을 찾아야 쓸 수 있는 항목
  const MORE=k=>!BASIC.includes(k)&&!POSE.includes(k)&&!SHAPE.includes(k.slice(0,2)); // 자리 그림이 더 필요한 항목
  const COLORS=[['l','입술 색',['#c0566a','#d98a7e','#e8707a','#e8604c','#c8324a','#b0122c','#8a1f3a']],['c','볼 색',['#f08c8c','#f5a080','#f29ab0','#e88a78','#c89ac0','#d09070']],['s','섀도 색',['#b98470','#d8a48c','#d09aa0','#c89058','#8a5c48','#7a5a70','#4a4248']]];
  const DYES=[['w','옷 색',['#3a5a8c','#b03a48','#2f6b52','#d8c8b0','#6a4a80','#e0a040','#2a2a2e']],['h','머리 색',['#5a3a28','#2a201c','#8a5a34','#b98a50','#8a3a30','#6a4a5a','#9a9490']]], POWER={l:'ml',c:'mc',s:'ms',w:'cc',h:'hc'}; // POWER: 색의 세기를 담은 항목
  // 화장 룩: [이름, 값, 색]
  const L=(ml,mg,mc,ms,mi,mb,mk,mh)=>({ml,mg,mc,ms,mi,mb,mk,mh}), C=(l,c,s)=>({l,c,s});
  const LOOKS=[['없음',L(0,0,0,0,0,0,0,0),null],['데일리 MLBB',L(50,10,25,30,25,20,10,15),C('#c0707a','#e89a90','#b98470')],['청순 틴트',L(45,35,35,15,10,10,0,20),C('#e8707a','#f29ab0','#d8a48c')],
    ['물광 누드',L(40,70,20,20,10,10,10,55),C('#d98a7e','#f0a898','#d8a48c')],['피치 프레시',L(50,30,45,35,10,10,0,20),C('#f0836a','#f5a080','#e8a888')],['코랄 생기',L(60,20,45,25,20,15,0,15),C('#e8604c','#f08a70','#d89878')],
    ['로즈 글로우',L(55,45,45,35,20,15,10,45),C('#cc5068','#ee8a98','#c88a90')],['핑크 데이트',L(55,35,50,35,25,10,0,25),C('#e0508a','#f58ab0','#e0a0b8')],['쿨톤 모브',L(55,10,30,45,30,20,15,15),C('#a85a80','#c89ac0','#9a7898')],
    ['웨딩 로즈',L(55,25,40,40,40,25,20,45),C('#c85a70','#f09aa0','#caa090')],['레드 포인트',L(80,20,15,20,45,25,15,20),C('#c0142c','#e89088','#c8a08c')],['골드 파티',L(60,40,30,60,55,30,25,60),C('#b84a48','#e89a80','#c89048')],
    ['가을 브라운',L(65,5,30,60,40,30,30,10),C('#9a4a38','#d09070','#8a5c40')],['버건디 무드',L(80,10,25,50,45,30,30,15),C('#6e1430','#c07880','#7a4048')],['스모키',L(35,0,10,85,75,35,40,15),C('#b07870','#d8a090','#4a4248')],
    ['그루밍',L(12,0,0,0,0,50,30,5),C('#b87870','#e0a090','#b98470')]];
  // 스타일 [이름표, 이름, 강도 100의 값]. 100은 고친 티가 나지 않을 만큼만. 강도(0~200)를 바꾸면 안의 항목이 함께 바뀐다
  const SETS=[['soft','자연스럽게',{sm:15,po:12,bl:25,ev:12,dk:15,wh:10,te:10}],['glow','화사하게',{sm:22,po:20,bl:35,ev:20,sh:16,br:12,dk:22,wh:16,ir:14,te:16}],['pro','프로필 사진',{sm:18,tx:4,po:18,bl:40,ev:16,sh:20,dk:20,wh:14,ir:16,bw:8,te:14}]];
  const kept=new Map(); // 최근 사진들에서 찾은 결과
  let id='', tag='', seeking=false; // id, tag: 디스크 캐시에 둔 이름과 이름표, seeking: 기억해 둔 것이 없어서 정말로 찾는 중
  let on=false, key='', found=null, can=new Set(), job=null, failed=false, fitting=false, laid='', drag=null, side='', bare=false, lining=false; // lining: 머리선을 맞추는 중, side: 눈 모양을 바꿀 눈('', R, L), bare: 화장을 끄고 보는 중
  const raw=k=>get().person?.v?.[k]||0, both=k=>side?[k+side]:[k+'R',k+'L'], keys=k=>SHAPE.includes(k)?both(k):[k];
  const val=k=>{ const l=keys(k).map(raw); return l.every(v=>v===l[0])?l[0]:Math.round((l[0]+l[1])/2); }, to=(k,v)=>set({v:{...get().person?.v,...Object.fromEntries(keys(k).map(q=>[q,v]))}});
  const fixes=()=>get().person?.fix||{};
  // 스타일. 한 번에 하나만 걸린다. 강도를 기억하기 전에 고른 사진은 값이 똑같으면 그 스타일로 친다
  const styleV=k=>SETS.find(l=>l[0]===k)[2], part100=(v,n)=>n?Math.max(1,Math.round(v*n/100)):0, inStyle=(v,s)=>Object.entries(styleV(s.k)).filter(([q,x])=>v?.[q]===part100(x,s.n)).map(e=>e[0]); // inStyle: 고른 뒤에 손으로 고치지 않은 항목
  const styleOf=p=>{ if(!p) return null; if(p.s) return p.s; const l=SETS.find(([,,v])=>QUICK.every(q=>(p.v?.[q]||0)===(v[q]||0))); return l?{k:l[0],n:100}:null; };
  // was: 막대를 끌기 전의 값. 손으로 고친 항목은 강도를 바꿔도 그대로 두고, 다른 스타일로 바꾸면 앞 스타일의 값은 없앤다
  function style(k,n,was=get().person){
    const cur=styleOf(was), v={...was?.v}, on=cur?.k===k; get().person=was; if(!on&&!n) return;
    const l=on?inStyle(v,cur):Object.keys(styleV(k)); if(!on) for(const q of QUICK) delete v[q]; for(const q of l) v[q]=part100(styleV(k)[q],n); set({v,s:n?{k,n}:null}); }
  // 아무것도 하지 않은 값은 null로 둔다. 그래야 보정하지 않은 사진으로 친다
  function set(o){ const p={v:{},s:styleOf(get().person),...get().person,...o}, v=Object.fromEntries(Object.entries(p.v).filter(e=>e[1])), n={v}; if(p.s&&inStyle(v,p.s).length) n.s=p.s; if(p.c&&Object.values(POWER).some(k=>v[k])) n.c=p.c; if(p.hl&&v.hl) n.hl=p.hl; if(p.body===0) n.body=0; if(p.fix&&Object.keys(p.fix).length) n.fix=p.fix; get().person=Object.keys(v).length||n.body===0||n.fix?n:null; }

  /* 찾기 */
  function find(again){
    if(job) return job; if(!loaded()) return Promise.resolve(); if(again){ kept.delete(key); found=null; } failed=false;
    const me=shot(), k=key, at='face:'+id, sig=tag, mine=()=>me===shot()&&k===key;
    const run=job=(async()=>{ await new Promise(r=>setTimeout(r,30)); if(!mine()) return;
      let r=again?null:await store.get(at).then(o=>PhotojamPerson.unpack(o,sig,get().rot)).catch(e=>{ console.warn(e); return null; }); if(!mine()) return;
      if(!r){ seeking=true; show(); r=await PhotojamPerson.find(E,zero(),get().rot); if(!mine()) return; const found=r; store.hold(at,(async()=>{ const v=await PhotojamPerson.pack(found,sig); await store.put(at,v); await store.kept(at,v.blob.size); })()).catch(e=>console.warn('찾은 얼굴을 기억하지 못했어요',e)); }
      kept.set(k,r); while(kept.size>6) kept.delete(kept.keys().next().value); use(r); })()
      .catch(e=>{ if(mine()){ console.error(e); failed=true; } }).finally(()=>{ if(job===run){ job=null; seeking=false; } if(mine()) show(); });
    show(); return run;
  }
  function use(r){ found=r; laid=''; apply(); show(); changed(); }
  // 찾은 자리를 그래픽 카드에 올린다. 손으로 맞춘 자리가 바뀌면 다시 올린다
  function apply(full){ if(!found) return; const f=JSON.stringify(fixes()), more=full===true||Object.keys(get().person?.v||{}).some(MORE)||laid.startsWith(f+true), hl=val('hl')>0?get().person.hl||[]:null, s=f+more+JSON.stringify(hl); if(s===laid) return; laid=s; E.skin.set(PhotojamPerson.plane(found,fixes(),more,hl)); can=new Set(POSE.filter(k=>E.skin.can(k))); }

  /* 화면 */
  const make=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text) e.textContent=text; if(tag==='button') e.type='button'; return e; };
  const rows=[], heads=GROUPS.map(([id,title,list],i)=>{ const s=make('section','acc'), h=make('h2'), fold=make('button','fold'), reset=make('button','reset','초기화'), body=make('div','body'); s.dataset.s='p-'+id; body.id='pbody_'+id;
    fold.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'; fold.append(title); fold.setAttribute('aria-controls',body.id); const open=v=>{ body.hidden=!v; fold.setAttribute('aria-expanded',v); }; open(!i); fold.onclick=()=>open(body.hidden);
    reset.setAttribute('aria-label',title+' 초기화'); reset.onclick=()=>{ clear(list.map(l=>l[0])); if(id==='hair') set({hl:null}); commit(); }; h.append(fold,reset); s.append(h,body); $('personSliders').append(s);
    for(const [k,label,min=0] of list){ const d=make('div','s'), id='p_'+k;
      d.innerHTML=`<label for="${id}">${label}</label><input id="${id}N" type="number" aria-label="${label} 값" min="${min}" max="100" step="1" inputmode="${min<0&&matchMedia('(pointer:coarse)').matches?'text':'decimal'}"><input id="${id}" type="range" min="${min}" max="100" step="1">`; body.append(d);
      const r=$(id), n=$(id+'N'), live=()=>{ apply(); paint(); };
      r.oninput=()=>{ let v=+r.value; if(min<0&&Math.abs(v)<2) v=0; to(k,v); n.value=v; live(); }; r.onchange=()=>commit();
      n.onchange=()=>{ to(k,Math.max(min,Math.min(100,Math.round(parseFloat(n.value)||0)))); commit(); }; n.onfocus=()=>n.select();
      PhotoSlider(d,r,()=>{ if(r.disabled) return; to(k,0); commit(); }); rows.push({k,r,n}); }
    return {s,body,open,list:list.map(l=>l[0])}; });
  const part=id=>heads[GROUPS.findIndex(g=>g[0]===id)].body, all=k=>SHAPE.includes(k)?[k+'R',k+'L']:[k];
  function clear(l){ const v={...get().person?.v}; for(const k of l) for(const q of all(k)) delete v[q]; set({v}); }
  part('body').prepend($('personBody').closest('label'));
  // 눈 모양을 바꿀 눈. 왼쪽, 오른쪽은 화면에서 보이는 쪽이라서 좌우로 뒤집은 사진에서는 바뀐다
  const eyes=[['','두 눈 함께'],['R','왼쪽 눈'],['L','오른쪽 눈']].map(([e,t],i)=>{ const b=make('button','',t); b.id='personEye'+i; b.onclick=()=>{ side=e&&(get().flip?(e==='R'?'L':'R'):e); show(); }; return b; }); { const d=make('div','trio'); d.append(...eyes); part('shape').prepend(d); }
  // 화장: 룩, 색, 끄고 보기
  // 룩의 예시는 지금 연 사진의 얼굴에 그 화장을 입힌 그림이다. 얼굴을 찾기 전에는 룩의 색만 보인다
  const sameLook=(v,c)=>MAKEUP.every(k=>raw(k)===v[k])&&(!c||COLORS.every(([k])=>(get().person?.c||{})[k]===c[k]));
  const looks=LOOKS.map(([t,v,c])=>{ const b=make('button'); const pic=make('canvas'), dots=make('i'); pic.hidden=true; for(const q of c?[c.l,c.c,c.s]:[]){ const d=make('b'); d.style.background=q; dots.append(d); } b.append(pic,dots,make('span','',t)); b.onclick=()=>{ set({v:{...get().person?.v,...v},c:{...get().person?.c,...c}}); commit(); }; return {b,v,c,pic,dots}; });
  const inks=[...COLORS,...DYES].map(([k,t,l])=>{ const d=make('div','inks'), put=v=>set({c:{...get().person?.c,[k]:v}}), own=make('input'); d.setAttribute('role','group'); d.setAttribute('aria-label',t); own.type='color'; own.title=own.ariaLabel=t+' 직접 고르기';
    const on=()=>{ if(!raw(POWER[k])) to(POWER[k],k==='w'||k==='h'?70:50); }, bs=l.map((v,i)=>{ const b=make('button'); b.style.setProperty('--c',v); b.setAttribute('aria-label',t+' '+(i+1)); b.onclick=()=>{ on(); put(v); commit(); }; d.append(b); return {b,v}; });
    own.oninput=()=>{ on(); put(own.value); apply(); paint(); }; own.onchange=()=>commit(); d.append(own); $('p_'+POWER[k]).closest('.s').after(d); return {k,own,bs,first:l[0]}; });
  // 머리선: 사진 위의 점을 끌어 채울 곳의 아래쪽 선을 맞춘다
  const lineBtn=make('button','','채울 선 조절'), lineOff=make('button','','선 되돌리기'), lineRow=make('div','duo'); lineBtn.id='personLine'; lineOff.id='personLineOff'; lineRow.append(lineBtn,lineOff); $('p_hl').closest('.s').after(lineRow);
  lineBtn.onclick=()=>{ lining=!lining; if(lining){ fitting=false; if(!raw('hl')){ to('hl',80); commit(); } } show(); }; lineOff.onclick=()=>{ set({hl:null}); commit(); };
  const noBody=make('p','hint'); part('figure').prepend(noBody);
  part('chest').append(make('p','hint','사람과 그 둘레만 바뀌어요. 배경에 곧은 선이 있으면 휘어 보일 수 있으니 결과를 확인해 주세요.'));
  const peek=make('button','wide','화장 끄고 보기'); peek.id='personBare'; peek.onclick=()=>{ bare=E.skin.bare=!bare; show(); paint(); };
  { const g=make('div'); g.id='personLooks'; g.append(...looks.map(l=>l.b)); part('makeup').prepend(g,peek); new IntersectionObserver(l=>{ seen=l.at(-1).isIntersecting; pics(); }).observe(g); }
  const sets=SETS.map(([k,t])=>{ const d=make('div','s'), id='personSet_'+k; let was; // was: 끌기 전의 값
    d.innerHTML=`<label for="${id}">${t}</label><input id="${id}N" type="number" aria-label="${t} 강도 값 (%)" min="0" max="200" step="1" inputmode="numeric"><input id="${id}" type="range" min="0" max="200" step="1">`; $('personSets').append(d);
    const r=$(id), n=$(id+'N'), full=()=>{ if(r.disabled) return; style(k,100); commit(); };
    r.oninput=()=>{ if(was===undefined) was=get().person; if(Math.abs(r.value-100)<3&&(r.matches(':active')||d.classList.contains('drag'))) r.value=100; style(k,+r.value,was); apply(); show(); paint(); }; r.onchange=()=>{ was=undefined; commit(); };
    n.onchange=()=>{ style(k,Math.max(0,Math.min(200,Math.round(parseFloat(n.value)||0)))); commit(); }; n.onfocus=()=>n.select();
    PhotoSlider(d,r,full); d.addEventListener('click',e=>{ if(e.target!==r&&e.target!==n&&styleOf(get().person)?.k!==k) full(); }); return {k,d,r,n,label:d.querySelector('label')}; });
  const setsOff=make('button','','초기화'); setsOff.id='personReset'; setsOff.onclick=()=>{ get().person=null; commit(); }; $('personSets').append(setsOff);
  // 바뀐 항목. 누르면 그 항목만 원래대로 돌린다
  const changedRows=P=>{ const v=P.person?.v||{}, out=[]; for(const [k,t] of LIST){ if(!SHAPE.includes(k)){ if(v[k]) out.push([k,t,v[k]]); continue; } const r=v[k+'R']||0, l=v[k+'L']||0, f=P.flip; if(r===l){ if(r) out.push([k,t,r]); } else { if(r) out.push([k+'R',t+(f?'(오른쪽)':'(왼쪽)'),r]); if(l) out.push([k+'L',t+(f?'(왼쪽)':'(오른쪽)'),l]); } } return out; };
  const chips=make('div'); chips.id='personChanged'; $('personSets').after(chips);
  // 룩의 예시 그리기. 보일 때만, 화장이 아닌 보정값이 바뀌었을 때만 몇 개씩 나눠 그린다
  let seen=false, wait, turn=0, drawn='';
  const picKey=()=>{ const P=get(), p=P.person||{}, v=Object.fromEntries(Object.entries(p.v||{}).filter(([k])=>!MAKEUP.includes(k))); return key+JSON.stringify({...P,erase:P.erase?.length,person:{...p,v,c:[p.c?.w,p.c?.h]}}); };
  function picBox(P){ // 가장 큰 얼굴과 그 둘레. 보이는 사진(자르기 전)에서의 자리
    let best=null; found.faces.forEach((f,i)=>{ const q=moved(f,fixes()[i],E.w,E.h), F=PhotojamPerson.width(q,E.w,E.h); if(!best||F>best.F) best={q,F}; });
    const o=E.outSize(P,true), l=[10,152,234,454].map(i=>E.fromSrc(P,best.q[i*2],best.q[i*2+1],{x:0,y:0,w:1,h:1})), x=l.map(q=>q[0]*o.w), y=l.map(q=>q[1]*o.h); if([...x,...y].some(n=>!isFinite(n))) return null;
    const [x0,x1,y0,y1]=[Math.min(...x),Math.max(...x),Math.min(...y),Math.max(...y)], s=Math.min(Math.max(x1-x0,y1-y0)*1.08,o.w,o.h), at=(c,n)=>Math.max(0,Math.min(n-s,c-s/2)); return {x:at((x0+x1)/2,o.w)/o.w,y:at((y0+y1)/2,o.h)/o.h,w:s/o.w,h:s/o.h}; }
  function pics(){ const has=!!found?.faces.length&&loaded(); if(!has||!drawn.startsWith(key)){ turn++; drawn=''; for(const l of looks){ l.pic.hidden=true; l.dots.hidden=false; } }
    clearTimeout(wait); if(has&&seen&&on) wait=setTimeout(()=>{ if(drag||!found?.faces.length||!loaded()||!seen) return; const k=picKey(); if(k===drawn) return; drawn=k; const me=++turn, l=[...looks];
      const next=()=>{ if(me!==turn||!found||!loaded()) return; apply(true); const P=get(), crop=picBox(P); if(!crop) return; const was=E.skin.bare; E.skin.bare=false;
        try{ for(const {v,c,pic,dots} of l.splice(0,2)){ const n=pic.width=pic.height=144; pic.getContext('2d').putImageData(new ImageData(E.read({...P,crop,vig:0,grain:0,person:{...P.person,v:{...P.person?.v,...v},c:{...P.person?.c,...c}}},n,n),n,n),0,0); pic.hidden=false; dots.hidden=true; } } finally{ E.skin.bare=was; }
        if(l.length) requestAnimationFrame(next); }; next(); },300); }
  function show(){
    const n=found?.faces.length||0, any=!!(n||found?.body), p=get().person, cur=styleOf(p), off=k=>POSE.includes(k)?!found||!can.has(k):!any||FACE.includes(k)&&!n;
    $('personInfo').textContent=job?seeking?'얼굴을 찾고 있어요.':'':failed?'얼굴을 찾지 못했어요. 얼굴 다시 찾기를 눌러 주세요.':!found?'':n?'얼굴 '+(n>1?n+'개를':'하나를')+' 찾았어요.':found.body?'얼굴은 찾지 못했지만 몸 피부는 찾았어요.':'사람을 찾지 못했어요. 사진이 누워 있으면 자르기에서 똑바로 돌린 뒤 다시 찾아 주세요.';
    for(const {k,r,n:i} of rows){ r.value=i.value=val(k); r.disabled=i.disabled=off(k); }
    for(const {k,d,r,n:i,label} of sets){ const other=!!cur&&cur.k!==k; r.value=i.value=cur?.k===k?cur.n:0; r.disabled=i.disabled=!any; d.classList.toggle('off',other); d.classList.toggle('on',cur?.k===k); label.title=r.title=other?'누르면 이 스타일로 바꿔요':'두 번 누르면 강도 100'; } setsOff.disabled=!p;
    const unseen=POSE.filter(k=>!can.has(k)); noBody.hidden=!found||!unseen.length; if(!noBody.hidden) noBody.textContent=!found.poses?.length||!can.size?'몸의 위치를 찾지 못한 사진이에요. 어깨가 보이는 사진에서 쓸 수 있어요.':'이 사진에 보이지 않는 곳은 바꿀 수 없어요: '+unseen.map(k=>LIST.find(l=>l[0]===k)[1]).join(', ')+'.'; if(!n) lining=false; lineBtn.disabled=off('hl'); lineOff.disabled=!p?.hl; lineBtn.classList.toggle('on',lining); lineBtn.setAttribute('aria-pressed',lining); heads.forEach(({s,list})=>s.classList.toggle('changed',list.some(k=>all(k).some(raw))));
    eyes.forEach((b,i)=>{ const is=(!side?0:(side==='R')!==!!get().flip?1:2)===i; b.classList.toggle('on',is); b.setAttribute('aria-pressed',is); b.disabled=off('ez'); });
    for(const {b,v,c} of looks){ const is=sameLook(v,c); b.classList.toggle('on',is); b.setAttribute('aria-pressed',is); b.disabled=off('ml'); }
    for(const {k,own,bs,first} of inks){ const v=p?.c?.[k]||first; own.value=v; own.disabled=off(POWER[k]); for(const q of bs){ q.b.classList.toggle('on',q.v===v); q.b.setAttribute('aria-pressed',q.v===v); q.b.disabled=off(POWER[k]); } }
    peek.disabled=!bare&&!MAKEUP.some(raw); peek.classList.toggle('on',bare); peek.setAttribute('aria-pressed',bare); peek.textContent=bare?'화장 다시 켜기':'화장 끄고 보기';
    const list=changedRows(get()); chips.hidden=!list.length; chips.replaceChildren(...list.length?[make('b','','바뀐 항목 '+list.length)]:[],...list.map(([k,t,v])=>{ const b=make('button','',t+' '+v); b.title='누르면 이 항목만 초기화'; b.setAttribute('aria-label',b.textContent+', 초기화'); b.onclick=()=>{ drop(k); commit(); }; return b; }));
    $('personBody').checked=p?.body!==0; $('personBody').disabled=!found?.body||!n; $('personFind').disabled=!!job||!loaded(); if(!n) fitting=false;
    $('personFit').disabled=!n; $('personFit').classList.toggle('flag',fitting); $('personFit').setAttribute('aria-pressed',fitting); $('personFitHint').hidden=!fitting; $('personFitOff').disabled=!Object.keys(fixes()).length; lay(); pics();
  }
  $('personBody').onchange=e=>{ set({body:e.target.checked?1:0}); commit(); };
  $('personFind').onclick=()=>{ if(p0()) commit(); find(true); }; const p0=()=>{ if(!get().person?.fix) return false; set({fix:null}); return true; };
  $('personFit').onclick=()=>{ fitting=!fitting; lining=false; show(); }; $('personFitOff').onclick=()=>{ if(p0()) commit(); };

  /* 사진 위에서 얼굴 자리 맞추기 */
  const scr=(u,v)=>{ const {box,dpr}=place(), [x,y]=E.fromSrc(get(),u,v); return [(box.x+x*box.w)/dpr,(box.y+y*box.h)/dpr]; };
  const src=e=>{ const {box,dpr}=place(), r=stage.getBoundingClientRect(); return E.toSrc(get(),((e.clientX-r.left)*dpr-box.x)/box.w,((e.clientY-r.top)*dpr-box.y)/box.h); };
  const mid=p=>sum(p,[10,152,234,454]);
  // 얼굴 둘레의 타원 위의 점. t: 얼굴이 선 방향에서 잰 각도, k: 배율
  const rim=(p,t,k=1)=>{ const [cx,cy]=mid(p), dx=(p[454*2]-p[234*2])*E.w/2, dy=(p[454*2+1]-p[234*2+1])*E.h/2, ux=(p[152*2]-p[20])*E.w/2, uy=(p[152*2+1]-p[21])*E.h/2, c=Math.cos(t)*k*1.08, s=Math.sin(t)*k*1.08; return [cx+(dx*c+ux*s)/E.w,cy+(dy*c+uy*s)/E.h]; };
  const top=()=>{ const p=moved(found.faces[0],fixes()[0],E.w,E.h); return {p,F:PhotojamPerson.width(p,E.w,E.h)}; }, lineAt=()=>{ const {p,F}=top(); return PhotojamPerson.hairline(p,F,E.w,E.h,get().person?.hl); };
  function lay(){
    const see=on&&(fitting||lining)&&!!found&&loaded(); svg.toggleAttribute('hidden',!see); if(!see) return; const path=l=>'M'+l.map(([u,v])=>scr(u,v).map(n=>n.toFixed(1)).join(' ')).join('L')+'Z';
    const dot=(h,[x,y])=>`<g data-h="${h}" class="${h.split(':')[0]}"><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="22"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/></g>`;
    if(lining){ const l=lineAt(); svg.innerHTML=`<path fill="none" d="${path(PhotojamPerson.smooth(l)).slice(0,-1)}"/>`+l.map((q,i)=>dot('line:'+i,scr(...q))).join(''); return; }
    svg.innerHTML=found.faces.map((f,i)=>{ const p=moved(f,fixes()[i],E.w,E.h), pt=n=>[p[n*2],p[n*2+1]];
      return `<path class="rim" d="${path(Array.from({length:48},(_,j)=>rim(p,j*Math.PI/24)))}"/>`+[...EYES,LIPS].map(l=>`<path d="${path(l.map(pt))}"/>`).join('')+dot('move:'+i,scr(...mid(p)))+dot('turn:'+i,scr(...rim(p,-Math.PI/4,1.12))); }).join('');
  }
  svg.onpointerdown=e=>{ const h=e.target.closest('[data-h]')?.dataset.h; if(!h||e.button>0||drag) return; e.preventDefault(); const [kind,i]=h.split(':'); if(kind==='line') return pull(e,+i); const was=get().person, f=[...(fixes()[i]||[0,0,1,0])], s=src(e); if(s.some(isNaN)) return;
    const c=mid(moved(found.faces[i],f,E.w,E.h)), at=q=>[(q[0]-c[0])*E.w,(q[1]-c[1])*E.h], a=at(s); svg.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,was,move:v=>{ const q=src(v); if(q.some(isNaN)) return; const b=at(q); let n;
      if(kind==='move') n=[f[0]+q[0]-s[0],f[1]+q[1]-s[1],f[2],f[3]]; else n=[f[0],f[1],Math.max(.3,Math.min(3,f[2]*Math.hypot(...b)/Math.max(1,Math.hypot(...a)))),f[3]+Math.atan2(b[1],b[0])-Math.atan2(a[1],a[0])];
      set({fix:{...fixes(),[i]:n.map(x=>+x.toFixed(5))}}); lay(); }}; };
  function pull(e,i){ const was=get().person, s=src(e), {p,F}=top(), [ux,uy]=PhotojamPerson.upOf(p,E.w,E.h), old=Array.from({length:5},(_,k)=>was?.hl?.[k]||[0,0]); if(s.some(isNaN)) return; svg.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,was,move:v=>{ const q=src(v); if(q.some(isNaN)) return; const x=(q[0]-s[0])*E.w/F, y=(q[1]-s[1])*E.h/F, c=n=>+Math.max(-.6,Math.min(.6,n)).toFixed(4); set({hl:old.map(([a,b],k)=>k===i?[c(a-x*uy+y*ux),c(b+x*ux+y*uy)]:[a,b])}); lay(); }}; }
  svg.onpointermove=e=>{ if(drag?.id===e.pointerId) drag.move(e); };
  svg.onpointerup=svg.onpointercancel=e=>{ if(drag?.id!==e.pointerId) return; const d=drag; drag=null; if(e.type==='pointercancel'){ get().person=d.was; show(); } else commit(); };

  function drop(k){ if(k==='body') set({body:1}); else if(k==='fix') set({fix:null}); else clear([k]); }

  show();
  return {
    lay,
    // 적용한 보정 목록에 보일 줄 [이름, 표시, 값]과, 그 줄만 없애기
    rows:P=>[...changedRows(P),...(P.person?.body===0?[['body','몸 피부 빼기']]:[]),...(P.person?.fix?[['fix','얼굴 위치 맞추기']]:[])],
    drop,
    // 사진을 연 뒤에 한 번. k: 사진마다 다른 이름, at: 디스크 캐시에 둘 이름, sig: 같은 사진인지 확인할 이름표
    open(k,at,sig){ key=k+'|'+E.w+'x'+E.h; id=at; tag=sig; seeking=false; found=job=null; failed=fitting=false; bare=E.skin.bare=lining=false; laid=''; drag=null; const r=kept.get(key); if(r){ kept.delete(key); kept.set(key,r); use(r); } show(); },
    show(v){ on=v; if(v&&loaded()&&!found&&!failed) find(); lay(); pics(); },
    // 보정값이 바뀔 때마다. 저장해 둔 보정값이 있는 사진은 탭을 열지 않아도 얼굴을 찾는다
    sync(){ if(get().person&&!found&&!failed) find(); apply(); show(); },
    // 저장하기 전에 찾기가 끝나기를 기다린다
    async settle(tell){ while(job){ tell(seeking?'얼굴을 찾고 있어요.':'준비하는 중이에요'); await Promise.race([job,new Promise(r=>setTimeout(r,300))]); } if(get().person&&failed) say('얼굴을 찾지 못해서 인물수정은 빠졌어요.',6000); },
  };
};

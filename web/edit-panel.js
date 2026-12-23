// 보정 탭: 접었다 펴는 항목, 딸린 막대, 색상환, 색상 혼합의 보기, 포인트 색상, 흰색 균형, 사진 위에서 고르는 도구.
{
const $=id=>document.getElementById(id), clamp=(a,b,v)=>Math.max(a,Math.min(b,v));
const make=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; if(tag==='button') e.type='button'; return e; };

// 사진 위에서 한 곳을 고르거나 끄는 도구. 한 번에 하나만 켜진다.
// start(단추, {hint, once, down(x,y), move(x,y,dy), up()}): x, y는 보이는 사진 안의 0~1, dy는 위로 끈 거리(px)
const Aim=({stage,place,active,say})=>{
  const layer=make('div'); layer.id='aim'; layer.hidden=true; stage.append(layer); let cur=null, grab=null;
  const spot=e=>{ const {box,dpr}=place(), r=stage.getBoundingClientRect(); return [((e.clientX-r.left)*dpr-box.x)/box.w,((e.clientY-r.top)*dpr-box.y)/box.h]; };
  function stop(){ if(!cur) return; const c=cur; cur=grab=null; c.btn.classList.remove('on'); c.btn.setAttribute('aria-pressed',false); layer.hidden=true; if(document.getElementById('msg').textContent===c.hint) say(''); }
  layer.onpointerdown=e=>{ e.preventDefault(); if(grab||e.button>0) return; const [x,y]=spot(e); if(!cur.free&&(x<0||y<0||x>1||y>1)) return; layer.setPointerCapture(e.pointerId); grab={id:e.pointerId,y:e.clientY}; cur.down(x,y); };
  layer.onpointermove=e=>{ if(grab?.id===e.pointerId) cur.move?.(...spot(e),grab.y-e.clientY); };
  layer.onpointerup=layer.onpointercancel=e=>{ if(grab?.id!==e.pointerId) return; grab=null; const c=cur; c.up?.(); if(c.once) stop(); };
  return { stop, get on(){ return !!cur; }, start(btn,o){ const again=cur?.btn===btn; stop(); if(again||!active()) return; cur={btn,...o}; btn.classList.add('on'); btn.setAttribute('aria-pressed',true); layer.hidden=false; say(o.hint,6000); } };
};

// 색상 혼합의 여덟 색. 마스크(mask-fx.js)와 함께 쓴다
const NAMES=['빨강','주황','노랑','녹색','바다색','파랑','자주','자홍'], INK=['#d8483f','#e08a35','#dcc63c','#55ad4e','#43b5b0','#3f74d6','#8a55cf','#d24fb0'], KIND={hue:'색조',sa:'채도',lu:'광도'}, near=(i,d)=>INK[(i+d+8)%8];
const TRACK={hue:i=>`linear-gradient(90deg,${near(i,-1)},${INK[i]},${near(i,1)})`,sa:i=>`linear-gradient(90deg,#777,${INK[i]})`,lu:i=>`linear-gradient(90deg,#1c1c1e,${INK[i]},#f2f2f2)`};
// 색(0~1 RGB)을 이웃한 두 색에 나눈다: [[색 번호, 비율], …]. 색이 거의 없으면 null. 셰이더의 mixer와 같은 자리(HUE)에서 나눈다
const HUE=[0,.5,1,2,3,4,4.5,5,6], share=c=>{ const a=Math.max(...c), b=Math.min(...c), d=a-b; if(d<.03) return null;
  const h=a===c[0]?((c[1]-c[2])/d+6)%6:a===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4, i=HUE.findIndex((v,j)=>h>=v&&h<HUE[j+1]), t=(h-HUE[i])/(HUE[i+1]-HUE[i]); return [[i,1-t],[(i+1)%8,t]]; };
// 색을 고를 때 쓰는 보정값: 색상 혼합 뒤에 오는 것들을 끈다
const before=P=>{ const Q={...P,...PhotoEngine.FXOFF,pts:null,bw:0,vig:0,grain:0}; for(let i=0;i<4;i++) Q['g'+i+'s']=Q['g'+i+'l']=0; return Q; };

// app: {E, P, paint, commit, say, place, loaded, stage, curve: 톤 커브 화면, subs: {막대: [딸린 막대들]}, changed(항목), zero}
self.PhotoEditPanel=app=>{
  const pane=document.querySelector('[data-p=edit]'), secs=[...pane.querySelectorAll('.acc')], syncs=[], aim=Aim({stage:app.stage,place:app.place,active:app.loaded,say:app.say}), narrow=matchMedia('(max-width:699px)');

  /* 접었다 펴기. 처음에는 모두 닫혀 있고, 여러 개를 함께 펼 수 있다 */
  const fold=(b,body,on)=>{ b.setAttribute('aria-expanded',on); body.hidden=!on; };
  for(const s of secs){ const b=s.querySelector('.fold'), body=s.querySelector('.body'); body.id='body_'+s.dataset.s; b.setAttribute('aria-controls',body.id); fold(b,body,false);
    b.onclick=()=>{ const on=body.hidden; fold(b,body,on); if(!on) aim.stop(); else s.scrollIntoView({block:narrow.matches?'start':'nearest'}); app.opened(s.dataset.s); }; }
  // 막대에 딸린 막대들은 값 옆의 세모로 편다
  for(const [k,l] of Object.entries(app.subs)){ const row=$(k).closest('.s'), box=make('div','sub'), b=make('button','more'), name=row.querySelector('label').textContent; for(const c of l) box.append($(c).closest('.s')); const after=row.nextElementSibling?.classList.contains('pick')?row.nextElementSibling:row; after.after(box);
    box.id='sub_'+k; b.setAttribute('aria-controls',box.id); b.setAttribute('aria-label',name+' 세부 조절'); b.title='세부 조절'; row.append(b); row.classList.add('has-more'); b.onclick=()=>fold(b,box,box.hidden); fold(b,box,k==='shp'||k==='vig');
    syncs.push(P=>box.classList.toggle('dim',!P[k])); }

  /* 기본: 흑백, 흰색 균형 */
  $('bw').onclick=()=>{ app.P().bw=+!app.P().bw; app.commit(); };
  let auto=''; const wbKey=P=>P.temp+','+P.tint;
  $('wb').onchange=()=>{ if(!app.loaded()) return; const P=app.P(), v=$('wb').value; if(v==='orig') P.temp=P.tint=0; else if(v==='auto'){ Object.assign(P,PhotoAutoWB(app.E(),P)); auto=wbKey(P); } app.commit(); };
  const plain=P=>({...P,...PhotoEngine.EXTRA,...PhotoEngine.FXOFF,exp:0,con:0,hi:0,sh:0,wh:0,bl:0,vib:0,sat:0,cla:0,vig:0,grain:0,masks:[],cam:''}), lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  $('wbPick').onclick=()=>aim.start($('wbPick'),{once:true,hint:'사진에서 흰색이나 회색이어야 할 곳을 눌러 주세요.',down(x,y){ const P=app.P(), [r,g,b]=app.E().probe({...plain(P),temp:0,tint:0},x,y); if(Math.min(r,g,b)<.02||Math.max(r,g,b)>.99) return app.say('너무 어둡거나 하얗게 날아간 곳이에요. 다른 곳을 눌러 주세요.',4000);
    const R=lin(r),G=lin(g),B=lin(b); P.temp=Math.round(clamp(-100,100,Math.log2(B/R)/1.1*100)); P.tint=Math.round(clamp(-100,100,Math.log2(G/Math.sqrt(R*B))/.4*100)); app.commit(); }});
  syncs.push(P=>{ $('bw').classList.toggle('on',!!P.bw); $('bw').setAttribute('aria-pressed',!!P.bw); $('wb').value=!P.temp&&!P.tint?'orig':wbKey(P)===auto?'auto':'custom'; });

  /* 곡선: 사진에서 바로 끌기. 누른 곳의 밝기에 해당하는 자리를 위아래로 옮긴다 */
  { let mv; $('curveAim').onclick=()=>aim.start($('curveAim'),{hint:'사진에서 밝기를 바꿀 곳을 누른 채 위아래로 끌어 주세요.',down(x,y){ const P=app.P(), Q={...P,...PhotoEngine.FXOFF,pts:null,curve:null,cvs:0,cvd:0,cvl:0,cvh:0,vig:0,grain:0,bw:0}; for(let i=0;i<4;i++) Q['g'+i+'s']=Q['g'+i+'l']=0; const [r,g,b]=app.E().probe(Q,x,y); mv=app.curve.grab({m:r*.2126+g*.7152+b*.0722,p:r*.2126+g*.7152+b*.0722,r,g,b}); }, move(x,y,dy){ mv(dy/200); app.paint(); }, up(){ app.commit(); }}); }

  /* 색상 혼합: 색마다 보기와 색조, 채도, 광도마다 보기 */
  const mix=pane.querySelector('[data-s=mix]'), chips=[...mix.querySelectorAll('.chips button')];
  let color=0; NAMES.forEach((_,i)=>{ for(const k in TRACK) $(k+i).style.setProperty('--trk',TRACK[k](i)); });
  const mixView=()=>{ const m=$('mixBy').value; chips[0].parentElement.hidden=m!=='c'; chips.forEach((c,i)=>{ c.classList.toggle('on',i===color); c.setAttribute('aria-pressed',i===color); });
    for(let i=0;i<8;i++) for(const k in KIND){ const d=$(k+i).closest('.s'); d.hidden=m==='c'?i!==color:k!==m; d.querySelector('label').textContent=m==='c'?KIND[k]:NAMES[i]; } };
  chips.forEach((c,i)=>c.onclick=()=>{ color=i; mixView(); }); $('mixBy').onchange=mixView; mixView();
  { let w; $('mixAim').onclick=()=>aim.start($('mixAim'),{hint:'사진에서 바꿀 색을 누른 채 위아래로 끌어 주세요. '+KIND[$('mixBy').value==='c'?'sa':$('mixBy').value]+'가 바뀌어요.',down(x,y){ const P=app.P(), s=share(app.E().probe(before(P),x,y)); w=null; if(!s) return app.say('색이 거의 없는 곳이에요. 색이 있는 곳을 눌러 주세요.',3000);
      const kind=$('mixBy').value==='c'?'sa':$('mixBy').value; w=s.filter(q=>q[1]>.15).map(([i,t])=>[kind+i,t,P[kind+i]]); color=s[+(s[1][1]>.5)][0]; mixView(); },
    move(x,y,dy){ if(!w) return; for(const [k,t,v] of w) app.P()[k]=Math.round(clamp(-100,100,v+dy*.6*Math.min(1,t*1.5))); app.live(); }, up(){ if(w) app.commit(); }}); }

  /* 포인트 색상 */
  let pick=0, see=false; const pts=()=>app.P().pts, pt=()=>pts()[pick], PT=[['h','색조 조절',-100,0],['s','채도 변경',-100,0],['l','휘도 변경',-100,0],['v','분산',-100,0],['r','범위',0,50]], rows=[];
  for(const [k,label,min,def] of PT){ const d=make('div','s'+(k==='r'?' gap':'')), id='pt_'+k; d.innerHTML=`<label for="${id}">${label}</label><input id="${id}N" type="number" aria-label="${label} 값" min="${min}" max="100" step="1"><input id="${id}" type="range" min="${min}" max="100" step="1">`; $('ptRows').append(d);
    const r=$(id), n=$(id+'N'), set=v=>{ app.P().pts=pts().map((q,i)=>i===pick?{...q,[k]:v}:q); }, zero=()=>{ if(pt()){ set(def); app.commit(); } };
    r.oninput=()=>{ if(!pt()) return; let v=+r.value; if(k!=='r'&&Math.abs(v)<2) v=0; set(v); n.value=v; app.paint(); }; r.onchange=()=>app.commit(); n.onfocus=()=>n.select(); n.onchange=()=>{ if(pt()){ set(clamp(min,100,parseFloat(n.value)||0)); app.commit(); } }; PhotoSlider(d,r,zero);
    rows.push(()=>{ r.disabled=n.disabled=!pt(); r.value=n.value=pt()?pt()[k]:def; }); }
  $('ptPick').onclick=()=>aim.start($('ptPick'),{once:true,hint:'사진에서 바꾸고 싶은 색을 눌러 주세요.',down(x,y){ if(pts().length>=PhotoEngine.POINTS) return app.say('색은 '+PhotoEngine.POINTS+'개까지 고를 수 있어요.',4000); const c=app.E().probe(before(app.P()),x,y); app.P().pts=[...pts(),{c:PhotoEngine.okLab(c),rgb:c.map(v=>Math.round(v*255)),h:0,s:0,l:0,v:0,r:50}]; pick=pts().length-1; app.commit(); }});
  $('ptDrop').onclick=()=>{ app.P().pts=pts().filter((_,i)=>i!==pick); app.commit(); };
  $('ptSee').onchange=()=>{ see=$('ptSee').checked; app.paint(); };
  syncs.push(()=>{ pick=Math.max(0,Math.min(pick,pts().length-1)); $('ptList').replaceChildren(...pts().map((p,i)=>{ const b=make('button',i===pick?'on':''); b.style.background=`rgb(${p.rgb.join()})`; b.setAttribute('aria-label','고른 색 '+(i+1)); b.setAttribute('aria-pressed',i===pick); b.onclick=()=>{ pick=i; sync(); app.paint(); }; return b; })); $('ptList').classList.toggle('none',!pts().length); $('ptSee').disabled=!pts().length; $('ptDrop').hidden=!pts().length; for(const f of rows) f(); });

  /* 색 보정: 색상환. 가운데에서 멀수록 진하고, 방향이 색조다 */
  const grade=pane.querySelector('[data-s=grade]'), ZONES=['어두운 영역','중간 톤','밝은 영역','전체'], gChips=[...grade.querySelectorAll('.chips button')], wheels=[]; let zone=-1;
  for(const i of [1,0,2,3]){ const w=make('div','wheel'), disc=make('div','disc'), dot=make('i'), l=make('input'); w.dataset.z=i; l.type='range'; l.min=-100; l.max=100; l.setAttribute('aria-label',ZONES[i]+' 휘도'); l.title='밝기. 두 번 누르면 초기화'; disc.title='끌어서 색을 고르고, 두 번 누르면 초기화'; disc.append(dot); w.append(make('b','',ZONES[i]),disc,l); $('wheels').append(w); let id=null;
    const put=e=>{ const b=disc.getBoundingClientRect(), x=(e.clientX-b.left-b.width/2)/(b.width/2), y=(e.clientY-b.top-b.height/2)/(b.height/2), P=app.P(); P[`g${i}h`]=Math.round((Math.atan2(-y,x)*180/Math.PI+360)%360); P[`g${i}s`]=Math.round(Math.min(1,Math.hypot(x,y))*100); app.live(); };
    disc.onpointerdown=e=>{ if(id!==null||e.button>0) return; e.preventDefault(); id=e.pointerId; disc.setPointerCapture(id); put(e); }; disc.onpointermove=e=>{ if(e.pointerId===id) put(e); }; disc.onpointerup=disc.onpointercancel=e=>{ if(e.pointerId===id){ id=null; app.commit(); } };
    disc.ondblclick=()=>{ app.P()[`g${i}h`]=app.P()[`g${i}s`]=0; app.commit(); }; l.oninput=()=>{ let v=+l.value; if(Math.abs(v)<3) v=0; app.P()[`g${i}l`]=v; app.live(); }; l.onchange=()=>app.commit(); l.ondblclick=()=>{ app.P()[`g${i}l`]=0; app.commit(); };
    wheels.push(w); syncs.push(P=>{ const a=P[`g${i}h`]*Math.PI/180, r=P[`g${i}s`]/2; dot.style.left=50+Math.cos(a)*r+'%'; dot.style.top=50-Math.sin(a)*r+'%'; l.value=P[`g${i}l`]; }); }
  const gradeView=()=>{ $('wheels').className=zone<0?'three':'one'; for(const w of wheels) w.hidden=zone<0?w.dataset.z==='3':+w.dataset.z!==zone; gChips.forEach((c,i)=>{ const on=i-1===zone; c.classList.toggle('on',on); c.setAttribute('aria-pressed',on); });
    for(let i=0;i<4;i++) for(const k of 'hsl') $('g'+i+k).closest('.s').hidden=i!==zone; };
  gChips.forEach((c,i)=>c.onclick=()=>{ zone=i-1; gradeView(); }); gradeView();

  /* 효과: 해의 자리 */
  $('sub_sra').prepend($('sunPick'));
  $('sunPick').onclick=()=>aim.start($('sunPick'),{free:true,hint:'해가 있을 곳을 누르거나 끌어 주세요. 다 되면 단추를 한 번 더 눌러 주세요.',down(x,y){ this.move(x,y); },move(x,y){ const s=app.E().toSrc(app.P(),clamp(-.3,1.3,x),clamp(-.3,1.3,y)); if(s.some(isNaN)) return; app.P().sun=s.map(v=>+v.toFixed(4)); if(!app.P().sra) app.P().sra=50; app.live(); },up(){ app.commit(); }});
  syncs.push(P=>{ const none=P.ml>0&&app.loaded()&&!app.E().lights().stars.length; $('mlInfo').textContent=none?'이 사진에서 작고 밝은 불빛을 찾지 못했어요. 야경이나 전구가 있는 사진에 써 보세요.':''; });

  /* 바뀐 값이 있는 항목에 점을 찍고 초기화 단추를 보인다 */
  function sync(){ const P=app.P(); for(const f of syncs) f(P); for(const s of secs) s.classList.toggle('changed',app.changed(s.dataset.s)); }
  return { sync, aim, isOpen:s=>!$('body_'+s).hidden, get ptShow(){ return see&&$('ptSee').offsetParent&&pts().length?pick:-1; } };
};
Object.assign(self.PhotoEditPanel,{NAMES,INK,KIND,TRACK,share,before});
}

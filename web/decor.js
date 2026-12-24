// 내보내기 창의 모드: 없음, 프레임, 잡지 표지. 미리보기와 설정을 맡고, 내보낼 때 만든 사진에 입힌다. 그리는 일은 frame.js와 cover.js가 한다
//   const decor=PhotojamDecor({picture,facts,changed,size,phone}); decor.photos(사진들 또는 null); decor.need(크기); await decor.apply(캔버스,사진,크기,글=>…)
//   picture(사진,크기): 미리보기에 쓸 작은 캔버스(null이면 지금 연 사진). full이 있으면 원본으로 만들 때의 긴 변, facts(사진): {m: 촬영 정보, day: 날짜}, changed(): 설정이 바뀜, size(): 고른 이미지 크기
self.PhotojamDecor=({picture,facts,changed,size,phone})=>{
const $=id=>document.getElementById(id), FR=PhotojamFrame, CO=PhotojamCover, MOST=phone?36e6:150e6, VIEW=phone?1100:1500, key=p=>p?.key||'';
let o={mode:'none',frame:{...FR.BASE},cover:{...CO.BASE}};
try{ const s=JSON.parse(localStorage.getItem('photojam-decor')); if(s) o={mode:['frame','cover'].includes(s.mode)?s.mode:'none',frame:{...o.frame,...s.frame},cover:{...o.cover,...s.cover}}; }catch{}
const keep=()=>{ try{ localStorage.setItem('photojam-decor',JSON.stringify(o)); }catch{} };
let list=[null], at=0, now=null, turn=0, job=Promise.resolve(), open=false; // now: 미리보기에 놓인 사진 {p, c, small, info, who, last}
const spots=new Map(), people=new Map(); // 사진마다 옮겨 둔 자리와 찾은 사람. 창을 여는 동안만 기억한다
const el=(t,p={},...kids)=>{ const e=Object.assign(document.createElement(t),p); e.append(...kids); return e; };
const free=()=>{ if(now){ now.c.width=now.small.width=0; now=null; } };
// 사람을 찾는다. 이 기기에서 하지 못하면 사람 없이 만든다
function who(p,c){ const k=key(p); if(!people.has(k)) people.set(k,CO.person(c).catch(e=>{ console.warn('사람을 찾지 못함',e); return null; })); return people.get(k); }
const paintOne=(c,v,opt,info,p,w,size)=>v==='frame'?FR.draw(c,opt,info.m,{size,most:MOST}):CO.draw(c,opt,info,{spot:spots.get(key(p)),person:w,size,most:MOST});

/* 미리보기 */
let soon=0, tiles=0; const draw=()=>{ if(!soon) soon=requestAnimationFrame(()=>{ soon=0; paint(); }); };
function paint(){ if(!now||o.mode==='none') return; const r=paintOne(now.c,o.mode,o[o.mode],now.info,now.p,now.who,VIEW), v=$('decorPic'); now.last=r; v.width=r.w; v.height=r.h; v.getContext('2d').drawImage(r.c,0,0); r.c.width=0;
  // 출력 크기. 연 사진처럼 원본 크기를 알 때만 적는다
  let W=0, H=0; if(now.c.full){ const f=now.c.full/Math.max(now.c.width,now.c.height)/r.k; W=r.w*f; H=r.h*f; const k=Math.min(1,size()?size()/Math.max(W,H):1,Math.sqrt(MOST/(W*H))); W=Math.round(W*k); H=Math.round(H*k); }
  $('decorSize').textContent=[list.length>1?at+1+' / '+list.length+'장':'',W?'출력 크기 '+W+' × '+H+' px':''].filter(Boolean).join('  ·  '); const f=FR.parts(o.frame,now.info.m); $('decorNote').textContent=o.mode==='frame'&&o.frame.kind!=='edge'&&!f.cam&&!f.lens&&!f.set&&!f.day&&[...'cam lens mm f sec iso day'.split(' ')].some(k=>o.frame[k])?'이 사진에는 촬영 정보가 적혀 있지 않아요.':'';
  if(o.mode==='cover'){ const z=spots.get(key(now.p))?.z||1; const s=$('d-zoom'); if(s&&document.activeElement!==s) s.value=z*100; if(s) s.nextSibling.textContent=Math.round(z*100)+'%'; $('d-auto').disabled=!spots.has(key(now.p)); }
  clearTimeout(tiles); tiles=setTimeout(paintTiles,tiles?350:0); }
function paintTiles(){ if(!now||o.mode==='none') return; const {mode}=o; for(const b of $('decorSet').querySelectorAll('.tiles button')){ const s=(mode==='frame'?FR:CO).STYLES.find(s=>s.id===b.value), r=paintOne(now.small,mode,mode==='frame'?{...o.frame,...s.v}:{...o.cover,style:s.id},now.info,now.p,now.who,260), c=b.firstChild; c.width=r.w; c.height=r.h; c.getContext('2d').drawImage(r.c,0,0); r.c.width=0; } }
function load(){ if(o.mode==='none'||!open) return; const p=list[at], me=++turn; $('decorPrev').hidden=$('decorNext').hidden=list.length<2; $('decorPrev').disabled=!at; $('decorNext').disabled=at>=list.length-1; $('decorMsg').textContent='미리보기를 만드는 중이에요';
  job=job.then(async()=>{ if(me!==turn) return; try{ await PhotojamLettering.load(); const [c,info]=await Promise.all([picture(p,VIEW),facts(p).catch(e=>{ console.warn(e); return {m:{},day:''}; })]); if(me!==turn){ c.width=0; return; }
      const f=Math.min(1,320/Math.min(c.width,c.height)), s=el('canvas',{width:Math.round(c.width*f),height:Math.round(c.height*f)}), x=s.getContext('2d'); x.imageSmoothingQuality='high'; x.drawImage(c,0,0,s.width,s.height); free(); now={p,c,small:s,info,who:null}; $('decorMsg').textContent=''; paint(); find(); }
    catch(e){ console.error(e); if(me===turn){ free(); $('decorPic').width=$('decorPic').width; $('decorMsg').textContent='미리보기를 만들지 못했어요.'+(e.nas||e.say?' '+e.message:''); } } }); }
function find(){ const n=now; if(!n||o.mode!=='cover'||n.who||n.asked) return; n.asked=true; $('decorNote').textContent='사람을 찾는 중이에요'; job=job.then(()=>now===n?who(n.p,n.c):null).then(w=>{ if(now!==n) return; n.who=w; $('decorNote').textContent=''; draw(); }); }
$('decorPrev').onclick=()=>{ at--; load(); }; $('decorNext').onclick=()=>{ at++; load(); };

/* 설정. 칸을 누르거나 쓰면 o에 넣고 다시 그린다 */
function set(k,v,rebuild){ o[o.mode][k]=v; after(rebuild); }
function after(rebuild){ keep(); changed(); if(rebuild) build(); draw(); }
const label=(t,...k)=>el('div',{className:'dRow'},el('p',{textContent:t}),...k);
const seg=(t,k,l,pick)=>{ const g=el('div',{className:'seg'}); g.setAttribute('role','group'); g.setAttribute('aria-label',t); for(const [v,n] of l){ const b=el('button',{type:'button',textContent:n,value:String(v)}); b.dataset.k=k; b.setAttribute('aria-pressed',o[o.mode][k]===v); b.onclick=()=>pick?pick(v):set(k,v,true); g.append(b); } return label(t,g); };
const slide=(t,k,min,max,step)=>{ const i=el('input',{type:'range',id:'d-'+k,min,max,step}), n=el('span'); i.value=o[o.mode][k]; const show=()=>n.textContent=(+i.value).toFixed(step<1?1:0)+'%'; show(); i.setAttribute('aria-label',t); i.oninput=()=>{ show(); set(k,+i.value); }; return el('label',{className:'dSlide'},el('b',{textContent:t}),i,n); };
const check=(t,k)=>{ const i=el('input',{type:'checkbox',id:'d-'+k,checked:o[o.mode][k]}); i.onchange=()=>set(k,i.checked,true); return el('label',{className:'check'},i,el('span',{textContent:t})); };
const write=(t,k,hint='',max=60)=>{ const i=el('input',{type:'text',id:'d-'+k,value:o[o.mode][k],placeholder:hint,maxLength:max,autocomplete:'off',spellcheck:false}); i.setAttribute('aria-label',t); i.oninput=()=>set(k,i.value); i.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); if(!e.isComposing) i.blur(); } }; return t?label(t,i):i; };
const styles=(L,cls)=>{ const g=el('div',{className:'tiles '+cls}); for(const s of L){ const b=el('button',{type:'button',value:s.id},el('canvas'),el('span',{textContent:s.name})); b.setAttribute('aria-pressed',o[o.mode].style===s.id); b.onclick=()=>{ Object.assign(o[o.mode],s.v||{style:s.id}); after(true); }; g.append(b); } return el('div',{className:'dRow'},el('p',{textContent:'스타일을 누르면 바로 적용돼요.'}),g); };
const hint=t=>el('p',{className:'hint',textContent:t});
function build(){ const box=$('decorSet'), F=o.frame, C=o.cover, old=box.querySelector('.tiles'); for(const b of $('decorMode').children) b.setAttribute('aria-pressed',b.value===o.mode); $('saveBox').classList.toggle('decor',o.mode!=='none'); $('decorView').hidden=box.hidden=o.mode==='none'; $('decorView').dataset.mode=o.mode;
  const top=box.scrollTop, side=$('saveSide').scrollTop, focus=document.activeElement, was=focus&&box.contains(focus)?[focus.id,focus.dataset.k,focus.value]:null;
  if(o.mode==='none') return box.replaceChildren();
  // 스타일 그림은 다시 그릴 때까지 앞의 것을 둔다
  const mine=o.mode==='frame'?'fr':'co', st=styles((o.mode==='frame'?FR:CO).STYLES,mine); if(old?.classList.contains(mine)) for(const b of st.querySelectorAll('button')){ const c=old.querySelector(`[value="${b.value}"] canvas`); if(c) b.replaceChild(c,b.firstChild); }
  if(o.mode==='frame'){ const edge=F.kind==='edge', any=F.day;
    box.replaceChildren(st,seg('모양','kind',[['bar','정보 바'],['gallery','갤러리'],['instant','인스턴트'],['edge','테두리만']],v=>{ const s=FR.STYLES.find(s=>s.v.kind===v).v; Object.assign(F,{kind:v,margin:s.margin,band:s.band}); after(true); }),
      seg('비율. 사진은 자르지 않고 여백으로 맞춰요.','ratio',[['own','원래'],['1:1','1:1'],['4:5','4:5'],['9:16','9:16']]),
      seg('글자 자리','align',[['auto','자동'],['left','왼쪽'],['center','가운데'],['right','오른쪽']]),...(edge?[]:[seg('정보 자리','top',[[false,'사진 아래'],[true,'사진 위']])]),
      label('두께',slide('여백','margin',0,20,.5),...(edge?[]:[slide('정보 칸','band',5,25,.5)]),slide('글자 크기','text',50,180,5)),
      seg('여백 색','back',[['white','흰색'],['cream','크림'],['black','검정'],['gray','진회색'],['photo','사진 색']]),
      seg('글꼴','font',[['sans','고딕'],['serif','명조'],['narrow','좁은 고딕']]),seg('글자 색','ink',[['auto','자동'],['black','검정'],['white','흰색'],['gray','회색'],['gold','금색']]),
      ...(edge?[]:[label('넣을 정보',el('div',{className:'checks'},check('카메라','cam'),check('렌즈','lens'),check('초점거리','mm'),check('조리개','f'),check('셔터','sec'),check('ISO','iso'),check('날짜','day')))]),
      ...(!edge&&any?[seg('날짜 형식','dayAs',[['dot','2026.12.24'],['long','December 24, 2026'],['month','2026.12'],['year','2026']])]:[]),
      write('제목','title','비우면 넣지 않아요'),write('서명','sign','비우면 넣지 않아요')); }
  else { const w=CO.STYLES.find(s=>s.id===C.style)?.words||[], g=k=>C.fill&&w[k]||'비우면 넣지 않아요', z=el('input',{type:'range',id:'d-zoom',min:100,max:400,step:1,value:(spots.get(key(now?.p))?.z||1)*100}), auto=el('button',{type:'button',id:'d-auto',textContent:'자동 위치로'}); z.setAttribute('aria-label','확대');
    z.oninput=()=>move(0,0,z.value/100); auto.onclick=()=>{ spots.delete(key(now?.p)); z.value=100; changed(); draw(); };
    box.replaceChildren(st,seg('비율','ratio',[['4:5','4:5'],['3:4','3:4']]),label('사진 위치. 미리보기를 끌어 옮기고 '+(phone?'두 손가락으로':'휠로')+' 확대해요.',el('label',{className:'dSlide'},el('b',{textContent:'확대'}),z,el('span')),auto),
      write('제호','mast','',24),hint('실제 잡지 이름은 쓰지 마세요. 다른 회사의 상표예요.'),check('사람 머리를 제호 앞으로','head'),check('호수와 날짜 넣기','issue'),...(C.issue?[write('','when','비우면 촬영 월 (예: MAY 2026)',30)]:[]),check('비워 둔 칸은 기본 문구로 채우기','fill'),
      write('큰 제목','title',g(0)),write('부제','sub',g(1),80),write('작은 제목 1','s1',g(2)),write('작은 제목 2','s2',g(3))); }
  box.scrollTop=top; $('saveSide').scrollTop=side; if(was) (was[0]?$(was[0]):[...box.querySelectorAll('button')].find(b=>b.dataset.k===was[1]&&b.value===was[2]))?.focus({preventScroll:true}); if(!phone) box.querySelector('.tiles [aria-pressed=true]')?.scrollIntoView?.({block:'nearest'}); }
for(const b of $('decorMode').children) b.onclick=()=>{ if(o.mode===b.value) return; o.mode=b.value; keep(); changed(); build(); tiles=0; if(now){ paint(); find(); } else load(); };

/* 표지에서 사진 옮기기: 끌기, 휠, 두 손가락 */
function move(dx,dy,z){ const q=now?.last?.crop; if(!q||o.mode!=='cover') return; const k=key(now.p), s=spots.get(k), W=now.c.width, H=now.c.height, z0=s?.z||1; z=Math.max(1,Math.min(4,z||z0)); const w=q.w*z0/z, h=q.h*z0/z, mid=(v,half)=>Math.max(half,Math.min(1-half,v)); spots.set(k,{z,x:mid((q.x+q.w/2-dx)/W,w/2/W),y:mid((q.y+q.h/2-dy)/H,h/2/H)}); changed(); paint(); }
const pic=$('decorPic'), fingers=new Map(); let wide=0; const scale=()=>{ const q=now.last, a=CO.STYLES.find(s=>s.id===o.cover.style)?.area; return q.crop.w/(pic.getBoundingClientRect().width*(a?a[2]:1)); }, gap=()=>{ const [a,b]=[...fingers.values()]; return Math.hypot(a[0]-b[0],a[1]-b[1]); };
pic.onpointerdown=e=>{ if(o.mode!=='cover'||!now||e.button) return; fingers.set(e.pointerId,[e.clientX,e.clientY]); try{ pic.setPointerCapture(e.pointerId); }catch{} if(fingers.size===2) wide=gap(); };
pic.onpointermove=e=>{ const f=fingers.get(e.pointerId); if(!f||!now?.last) return; const dx=e.clientX-f[0], dy=e.clientY-f[1]; fingers.set(e.pointerId,[e.clientX,e.clientY]); if(fingers.size===2){ const g=gap(), z=(spots.get(key(now.p))?.z||1)*g/(wide||g); wide=g; move(0,0,z); } else if(fingers.size===1&&(dx||dy)) move(dx*scale(),dy*scale()); };
pic.onpointerup=pic.onpointercancel=e=>fingers.delete(e.pointerId);
pic.addEventListener('wheel',e=>{ if(o.mode!=='cover'||!now) return; e.preventDefault(); move(0,0,(spots.get(key(now.p))?.z||1)*Math.exp(-e.deltaY*(e.deltaMode?.05:.0015))); },{passive:false});
build();
return {
  get on(){ return o.mode!=='none'; },
  // 창을 열거나 내보낼 사진이 바뀔 때. fresh: 창을 새로 열었다
  photos(l,fresh){ if(fresh){ spots.clear(); people.clear(); free(); open=true; build(); } const p=now?.p; list=l?.length?l:[null]; at=Math.max(0,now?list.findIndex(x=>key(x)===key(p)):0); if(l&&!l.length){ turn++; free(); $('decorPic').width=1; $('decorMsg').textContent=''; return; } if(now&&key(list[at])===key(p)){ $('decorPrev').hidden=$('decorNext').hidden=list.length<2; $('decorPrev').disabled=!at; $('decorNext').disabled=at>=list.length-1; return draw(); } load(); },
  redraw:draw,
  close(){ open=false; turn++; free(); people.clear(); },
  lock(v){ $('decorSet').inert=$('decorMode').inert=$('decorView').inert=v; },
  idle:()=>job, // 미리보기를 만들고 있으면 끝날 때까지
  // 이 크기로 내보내려면 사진을 얼마나 크게 만들어 두어야 하는지. 표지는 잘라 쓰므로 넉넉히 만든다
  need:(size,p)=>!size||o.mode==='none'?size:o.mode==='frame'?size:Math.ceil(size*2.2*(spots.get(key(p))?.z||1)),
  // 다 만든 사진에 입힌 새 캔버스를 돌려주고 앞의 것은 비운다
  async apply(c,p,size,tell=()=>{}){ if(o.mode==='none') return {canvas:c,cut:false}; const v=o.mode, opt={...o[v]}; tell(v==='frame'?'프레임을 입히는 중이에요':'표지를 만드는 중이에요'); const [info]=await Promise.all([facts(p).catch(e=>{ console.warn(e); return {m:{},day:''}; }),PhotojamLettering.load()]); const w=v==='cover'?await who(p,c):null, r=paintOne(c,v,opt,info,p,w,size); c.width=c.height=0; return {canvas:r.c,cut:!size&&r.k<.999}; },
};
};

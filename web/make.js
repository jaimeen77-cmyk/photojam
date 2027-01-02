// 만들기: 고른 사진 여러 장으로 새 파일(GIF, 영상…)을 만드는 창. 고르기, 순서, 미리보기, 진행률, 멈춤, 저장을 맡고, 만드는 일은 종류마다 따로 등록한다
//   make.add({ id, name, min, hint,          // min: 필요한 사진 수, hint: 종류 단추 아래의 한 줄 설명
//     settings(host, changed),               // 설정 줄을 host에 한 번 그린다. 바뀌면 changed()를 부른다. 줄은 PhotojamMake.choice와 range로 만들 수 있다
//     preview(list, {canvas,live,say,frame}),// 미리보기를 canvas에 그린다. live()가 거짓이면 그만둔다. say(글): 미리보기 아래의 한 줄. 까닭을 아는 오류는 say:true를 붙여 던진다
//     sample:{svg,text},                     // 없어도 된다. 미리보기가 나오기 전과 만들 수 없을 때 보일 예시 그림과 설명
//     make(list, {progress(글,0~1),live,frame}) → {blob,name,note,poster} }) // name: 확장자까지, note: 끝난 뒤 덧붙일 말, poster: 목록에 보일 그림(영상만)
//   head(사진): 파일의 앞부분(64KB), read(사진): 원본 파일. preview와 make에 함께 넘긴다
//   frame(사진, 긴 변 픽셀 또는 0=원본): 보정한 모습의 캔버스(shots.js). 다 쓰면 width=height=0으로 비운다
//     close()                                // 창이 닫힐 때. 미리보기에 쓴 그림을 비운다
//   멈춤을 누르면 live()가 거짓이 되고, 그 뒤에 던진 오류나 돌려준 값은 버린다
{
const $=id=>document.getElementById(id), el=(tag,cls,text)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(text) e.textContent=text; if(tag==='button') e.type='button'; return e; };
self.PhotojamMake=({shots,thumb,save,elsewhere,play,folder,head,read})=>{ // save(결과,첫 사진): 원본과 같은 폴더에 넣고 새 이름을 돌려준다, elsewhere: 그러지 못할 때 {name,save(결과)}, folder(사진): 폴더 이름
const kinds=new Map(), box=$('makeBox'); let list=[], day=null, now=null, turn=0, work=0, shown=false, tool=null, cur=null, kept=null, drag=null, wake=null, doneT=0; const urls=new Map();
const busy=()=>work>0;
const base=p=>p.name.replace(/\.[^.]+$/,'');
const byName=(a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}), ORDER={old:(a,b)=>{ const x=day(a), y=day(b); return x<y?-1:x>y?1:byName(a,b); },new:(a,b)=>ORDER.old(b,a),name:byName};

function draw(){ // 단추와 글
  const k=now, short=list.length<k.min; for(const b of $('makeKinds').children){ b.classList.toggle('on',b.dataset.k===k.id); b.setAttribute('aria-pressed',b.dataset.k===k.id); }
  $('makeHint').textContent=short?'사진이 '+k.min+'장 넘게 필요해요.':k.hint||''; $('makeGo').disabled=busy()||short; $('makeGo').textContent=k.name+' 만들기'; $('makeCount').textContent=list.length+'장';
  for(const e of ['makeKinds','makeSide','makeOrder']) $(e).inert=busy(); $('makeRun').hidden=!busy(); $('makeNo').textContent=busy()?'멈춤':'닫기'; $('makeWhere').hidden=busy(); $('makeElse').hidden=!kept||busy(); }
// 순서 띠. 누르면 고르고, 단추로 앞뒤로 옮기거나 뺀다. 마우스로는 끌어서 옮긴다
function strip(){ $('makeList').replaceChildren(...list.map((p,i)=>{ const b=el('button',p===cur?'on':''), s=el('small','',i+1); b.title=p.name; b.setAttribute('aria-label',(i+1)+'번째 '+p.name); b.setAttribute('aria-pressed',p===cur); const u=urls.get(p.key); if(u){ const m=el('img'); m.src=u; m.alt=''; m.draggable=false; b.append(m); } b.append(s);
    b.onclick=()=>{ cur=cur===p?null:p; strip(); }; b.onpointerdown=e=>{ if(e.pointerType==='mouse'&&!e.button) drag={p,x:e.clientX,on:false}; }; return b; }));
  const i=list.indexOf(cur); $('makePrev').disabled=i<1; $('makeNext').disabled=i<0||i===list.length-1; $('makeDrop').disabled=i<0||list.length<3; }
addEventListener('pointermove',e=>{ if(!drag||!drag.on&&Math.abs(e.clientX-drag.x)<6) return; drag.on=true; const l=[...$('makeList').children], to=l.findIndex(b=>{ const r=b.getBoundingClientRect(); return e.clientX<r.right; }), at=list.indexOf(drag.p), j=to<0?list.length-1:to; if(j!==at){ list.splice(at,1); list.splice(j,0,drag.p); drag.moved=true; cur=drag.p; strip(); } });
addEventListener('pointerup',()=>{ const d=drag; drag=null; if(d?.moved) reordered(); });
const changed=()=>{ kept=null; $('makeMsg').textContent=''; strip(); draw(); look(); }, reordered=()=>{ $('makeSort').value=''; changed(); }; // 사진이나 순서가 바뀌면 저장하지 못한 앞의 결과는 버린다
const shift=d=>{ const i=list.indexOf(cur); if(i<0||!list[i+d]) return; list.splice(i,1); list.splice(i+d,0,cur); reordered(); $('makeList').children[i+d].scrollIntoView({block:'nearest',inline:'nearest'}); };
$('makePrev').onclick=()=>shift(-1); $('makeNext').onclick=()=>shift(1); $('makeDrop').onclick=()=>{ const i=list.indexOf(cur), was=$('makeSort').value; list.splice(i,1); cur=list[Math.min(i,list.length-1)]; reordered(); $('makeSort').value=was; };
$('makeSort').onchange=()=>{ const f=ORDER[$('makeSort').value]; if(f){ list.sort(f); changed(); } };

// 그림이 없는 동안에는 까만 화면 대신 안내를 보인다. 예시가 없는 종류(GIF, 영상)는 바로 그려지므로 실패했을 때만 보인다
function card(title,why='',bad=false){ $('makeCard').hidden=!title; if(!title) return; const s=now.sample; $('makeCardTitle').textContent=title; $('makeWhy').textContent=why; $('makeCard').classList.toggle('bad',bad); $('makeSample').innerHTML=s?.svg||''; $('makeSampleSay').textContent=s?(bad?'이런 사진이 필요해요: ':'예시: ')+s.text:''; }
const failed=why=>{ shown=false; $('makeSay').textContent=''; card('이 사진들로는 미리보기를 만들 수 없어요',why,true); };
let lookT=0; // 막대를 끄는 동안 미리보기를 너무 자주 다시 만들지 않는다
function look(wait=0){ clearTimeout(lookT); const me=++turn, live=()=>me===turn&&box.open&&!busy(); $('makeSay').textContent=''; if(list.length<now.min) return card(''); card(!shown&&now.sample?'미리보기를 준비하고 있어요':'');
  lookT=setTimeout(()=>Promise.resolve(now.preview([...list],{canvas:$('makeView'),live,head,read,say:t=>{ if(live()) $($('makeCard').hidden?'makeSay':'makeWhy').textContent=t; },show:()=>{ shown=true; card(''); },frame:(p,n,like)=>shots().frame(p,n,undefined,like)})).catch(e=>{ if(!live()) return; if(!e.say&&!e.nas) console.error(e); failed(e.say||e.nas?e.message:why(e)||'미리보기를 만들지 못했어요. 창을 닫고 다시 해 보세요.'); }),wait); }
function choose(k){ now=k; kept=null; shown=false; $('makeMsg').textContent=''; try{ localStorage.setItem('photojam-make',k.id); }catch{} const c=$('makeView'); c.width=300; c.height=200; for(const h of $('makeSet').children) h.hidden=h.dataset.k!==k.id; draw(); look(); }

async function open(l,when,kind){ // kind: 처음에 고를 종류. 없으면 마지막에 쓴 종류
  if(box.open||!l.length||!kinds.size) return; day=when; list=[...l].sort(ORDER.old); cur=null; kept=null; $('makeSort').value='old'; $('makeDir').textContent=folder(l[0]); let id=''; try{ id=localStorage.getItem('photojam-make'); }catch{}
  note(''); box.showModal(); strip(); choose(kinds.get(kind)||kinds.get(id)||[...kinds.values()][0]);
  for(const p of l){ if(!box.open) return; if(urls.has(p.key)) continue; try{ const b=await thumb(p); if(!box.open) return; urls.set(p.key,URL.createObjectURL(b)); strip(); }catch{} } }
shots=(make=>()=>tool??=make())(shots);
box.onclose=()=>{ turn++; work=0; kept=null; for(const k of kinds.values()) k.close?.(); tool?.close(); tool=null; for(const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); const c=$('makeView'); c.width=c.height=0; };
box.oncancel=e=>{ if(busy()) e.preventDefault(); }; // 만드는 동안에는 Esc로 닫히지 않는다. 멈춤을 누른다
const stop=()=>{ work=0; runs++; wake?.release?.().catch(()=>{}); wake=null; tool?.close(); tool=null; }; let runs=0;
$('makeNo').onclick=()=>{ if(!busy()) return box.close(); stop(); $('makeMsg').textContent='멈췄어요. 만든 파일은 없어요.'; draw(); look(); };
$('makeForm').onsubmit=e=>{ e.preventDefault(); if(!$('makeGo').disabled) go(); };
const why=e=>e.nas||e.say?e.message:/memory|alloc|canvas|too-large/i.test(e.message)?'메모리가 부족해요. 크기를 줄이거나 사진 수를 줄여서 다시 해 주세요.':'';

// 막대를 놓자마자 만들기를 누르면 기다리던 미리보기가 뒤늦게 시작해 만드는 일을 멈추게 하므로, 그 미리보기는 취소한다
async function go(){ const k=now, l=[...list], me=++runs, live=()=>me===runs&&box.open; work=1; turn++; clearTimeout(lookT); kept=null; $('makeMsg').textContent=''; const say=(t,q)=>{ if(!live()) return; $('makeDo').textContent=t; if(q!=null) $('makeBar').value=q; }; say('준비하는 중이에요',0); draw();
  navigator.wakeLock?.request('screen').then(w=>{ if(live()&&busy()) wake=w; else w.release(); },()=>{}); // 휴대폰 화면이 꺼지면 계산이 멈춘다
  let r=null; try{ r=await k.make(l,{progress:say,live,head,read,frame:(p,n,like)=>shots().frame(p,n,t=>say(p.name+': '+t),like)}); if(!live()) return;
    if(!r?.blob) throw new Error('blob'); say('원본이 있는 폴더에 저장하는 중이에요',1); const n=await save(r,l[0]); if(!live()) return note(n+' 파일을 저장했어요.'); finish(); note(n+' 파일을 '+folder(l[0])+' 폴더에 만들었어요.'+(r.note?' '+r.note:''),r); }
  catch(e){ if(!live()) return; if(!e.nas&&!e.say) console.error(e); stop(); if(r?.blob){ kept=r; $('makeElse').textContent=elsewhere.name; }
    $('makeMsg').textContent=r?.blob?(e.say?e.message:'원본이 있는 폴더에 저장하지 못했어요. '+(e.nas?e.message:'쓰기 권한과 남은 공간을 확인해 주세요.'))+' 만든 파일은 아래 단추로 받을 수 있어요.':why(e)||'만들지 못했어요. 다시 해 보세요.'; draw(); } }
const finish=()=>{ stop(); box.close(); };
$('makeElse').onclick=async()=>{ const r=kept; if(!r) return; $('makeElse').disabled=true; try{ const t=await elsewhere.save(r); box.close(); note(t,r); }catch(e){ console.error(e); $('makeMsg').textContent='저장하지 못했어요. 남은 공간을 확인하고 다시 눌러 주세요.'; } finally{ $('makeElse').disabled=false; } };
// 끝난 뒤 화면 위에 잠깐 뜨는 알림
function note(t,r){ clearTimeout(doneT); $('makeDoneText').textContent=t; $('makeDone').hidden=!t; $('makeSee').hidden=!r||!/^(video|image\/gif)/.test(r.blob.type); $('makeSee').onclick=()=>{ note(''); play(r.blob,r.name); }; if(t) doneT=setTimeout(()=>note(''),15000); }
$('makeHide').onclick=()=>note('');

return { open,
  add(k){ kinds.set(k.id,k); const b=el('button','',k.name), h=el('div'); b.dataset.k=h.dataset.k=k.id; b.onclick=()=>choose(k); h.hidden=true; $('makeKinds').append(b); $('makeSet').append(h); k.settings?.(h,()=>{ if(now===k){ kept=null; $('makeMsg').textContent=''; draw(); look(120); } }); },
  close(){ if(!box.open) return false; if(busy()) $('makeNo').click(); else box.close(); return true; } }; };
let ids=0;
// 설정 줄: 이름과 고르는 칸. opts: [값, 글]들
self.PhotojamMake.choice=(host,label,opts,value,set)=>{ const d=el('div','mk-row'), l=el('label','',label), s=el('select'); l.htmlFor=s.id='mk'+ ++ids; for(const [v,t] of opts) s.append(new Option(t,v)); s.value=value; if(s.selectedIndex<0) s.selectedIndex=0; s.onchange=()=>set(s.value); d.append(l,s); host.append(d); return s; };
// 설정 줄: 막대. text(값): 옆에 보일 글
self.PhotojamMake.range=(host,label,{min,max,step=1,value,zero=value,text=String},set)=>{ const d=el('div','s mk-s'), l=el('label','',label), o=el('output'), r=el('input'); r.type='range'; Object.assign(r,{min,max,step}); r.value=value; l.htmlFor=r.id='mk'+ ++ids; const show=()=>{ o.textContent=text(+r.value); }; r.oninput=()=>{ show(); set(+r.value); }; d.append(l,o,r); host.append(d); show(); PhotoSlider(d,r,()=>{ r.value=zero; r.oninput(); }); return r; };
self.PhotojamMake.check=(host,label,value,set)=>{ const l=el('label','check'), c=el('input'); c.type='checkbox'; c.checked=value; c.onchange=()=>set(c.checked); l.append(c,label); host.append(l); return c; };
}

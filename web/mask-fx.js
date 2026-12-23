// 마스크마다 따로 주는 색상 혼합(포인트 색상까지), 신비로운 효과, 글로우의 화면. 그리는 일은 engine.js의 MFXGLSL이 한다.
// 값은 마스크의 adj에 사진 전체용과 같은 이름으로 둔다. pts는 고른 색들의 목록이고, 바꿀 때마다 새 목록을 만든다.
{
const GLOW=['소프트 포커스','글로우','오톤','소프트 오톤'], PT=[['h','색조 조절',-100,0],['s','채도 변경',-100,0],['l','휘도 변경',-100,0],['v','분산',-100,0],['r','범위',0,50]];
const ARROW='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>', DROPPER='<svg viewBox="0 0 24 24"><path d="m13 7 4 4M11.500 8.500l-7 7V19.500h4l7-7M14.500 5.500a2.400 2.400 0 0 1 4 4L15.500 12.500l-4-4z"/></svg>', AIM='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.500"/><path d="M12 3.500v4M12 16.500v4M3.500 12h4M16.500 12h4"/></svg>';
const make=(tag,cls,html='')=>{ const e=document.createElement(tag); e.className=cls; e.innerHTML=html; if(tag==='button') e.type='button'; return e; };
const clamp=(a,b,v)=>Math.max(a,Math.min(b,v));

// host: 막대를 붙일 곳, row: 막대 만들기(masks.js), mask(): 고른 마스크, give(이름, 값, 기본값): 고른 마스크에 값 주기. hide(): 빨간 표시 끄기. 화면을 값에 맞추는 함수를 돌려준다
self.PhotojamMaskFx=({host,row,mask,give,hide,app})=>{
  const {NAMES,INK,KIND,TRACK,share,before}=PhotoEditPanel, MFX=PhotoEngine.MFX, shows=[], adj=()=>mask()?.adj||{};
  // 접었다 펴는 항목. keys: 이 항목의 값들
  const sec=(id,title,keys)=>{ const s=make('section','acc',`<h2><button type="button" class="fold" aria-expanded="false" aria-controls="body_${id}">${ARROW}${title}</button><button type="button" class="reset">초기화</button></h2><div class="body" id="body_${id}" hidden></div>`), b=s.querySelector('.fold'), body=s.lastChild; s.dataset.s=id; host.append(s);
    b.onclick=()=>{ body.hidden=!body.hidden; b.setAttribute('aria-expanded',!body.hidden); if(body.hidden) app.aim()?.stop(); };
    s.querySelector('.reset').onclick=()=>{ for(const k of keys) give(k,0); app.commit(); }; shows.push(()=>s.classList.toggle('changed',keys.some(k=>k in adj()))); return body; };
  const bar=(to,k,label,min=-100,def=0)=>{ shows.push(row(to,'m_'+k,label,min,100,1,()=>adj()[k]??def,v=>give(k,v,def),def,app.commit)); return to.lastChild; };

  /* 색상 혼합: 색을 고르면 그 색의 색조, 채도, 광도가 나온다 */
  const mix=sec('m_mix','색상 혼합',[...MFX.mix,'pts']), line=make('div','line','<span class="hint">바꿀 색</span>'), aim=make('button','tool',AIM), chips=make('div','chips'); let color=0;
  aim.id='m_mixAim'; aim.title='사진에서 끌어서 채도 조절'; aim.setAttribute('aria-label',aim.title); aim.setAttribute('aria-pressed',false); line.append(aim); mix.append(line,chips);
  const bars=NAMES.map((t,i)=>{ const b=make('button',''); b.title=t; b.setAttribute('aria-label',t); b.style.setProperty('--c',INK[i]); b.onclick=()=>{ color=i; view(); }; chips.append(b);
    return Object.keys(KIND).map(k=>{ const d=bar(mix,k+i,KIND[k]); d.lastChild.style.setProperty('--trk',TRACK[k](i)); d.lastChild.setAttribute('aria-label',t+' '+KIND[k]); return d; }); });
  const view=()=>{ [...chips.children].forEach((b,i)=>{ b.classList.toggle('on',i===color); b.setAttribute('aria-pressed',i===color); b.classList.toggle('dot',Object.keys(KIND).some(k=>adj()[k+i])); bars[i].forEach(d=>d.hidden=i!==color); }); }; shows.push(view);
  let w; aim.onclick=()=>{ hide(); app.aim()?.start(aim,{hint:'마스크로 고른 곳에서 바꿀 색을 누른 채 위아래로 끌어 주세요. 채도가 바뀌어요.',down(x,y){ w=null; if(!mask()) return; const s=share(app.E().probe(before(app.P()),x,y)); if(!s) return app.say('색이 거의 없는 곳이에요. 색이 있는 곳을 눌러 주세요.',3000);
      w=s.filter(q=>q[1]>.15).map(([i,t])=>['sa'+i,t,adj()['sa'+i]||0]); color=s[+(s[1][1]>.5)][0]; view(); },
    move(x,y,dy){ if(!w||!mask()) return; for(const [k,t,v] of w) give(k,Math.round(clamp(-100,100,v+dy*.6*Math.min(1,t*1.5)))); show(); app.paint(); }, up(){ if(w) app.commit(); }}); };

  /* 포인트 색상 */
  const box=make('div','box','<h3>포인트 색상</h3>'), pickBtn=make('button','plain',DROPPER+'사진에서 색상 선택'), list=make('div','ptList'), drop=make('button','plain','고른 색 지우기'); let pick=0;
  const pts=()=>adj().pts||[], pt=()=>pts()[pick], set=l=>{ if(l.length) give('pts',l); else give('pts',0); }; pickBtn.id='m_ptPick'; list.id='m_ptList'; drop.id='m_ptDrop'; pickBtn.setAttribute('aria-pressed',false); mix.append(box); box.append(pickBtn,list,drop);
  pickBtn.onclick=()=>{ hide(); app.aim()?.start(pickBtn,{once:true,hint:'마스크로 고른 곳에서 바꾸고 싶은 색을 눌러 주세요.',down(x,y){ if(!mask()) return; if(pts().length>=PhotoEngine.POINTS) return app.say('색은 '+PhotoEngine.POINTS+'개까지 고를 수 있어요.',4000);
    const m=mask(), P=app.P(), c=app.E().probe({...before(P),pts:P.pts,masks:P.masks.map(q=>q===m?{...q,adj:{...q.adj,pts:null}}:q)},x,y); set([...pts(),{c:PhotoEngine.okLab(c),rgb:c.map(v=>Math.round(v*255)),h:0,s:0,l:0,v:0,r:50}]); pick=pts().length-1; app.commit(); }}); };
  drop.onclick=()=>{ set(pts().filter((_,i)=>i!==pick)); app.commit(); };
  const rows=PT.map(([k,label,min,def])=>{ const f=row(box,'m_pt_'+k,label,min,100,1,()=>pt()?.[k]??def,v=>set(pts().map((q,i)=>i===pick?{...q,[k]:v}:q)),def,app.commit); return [box.lastChild,f]; });
  shows.push(()=>{ pick=clamp(0,Math.max(0,pts().length-1),pick); drop.hidden=list.hidden=!pts().length; for(const [d,f] of rows){ d.hidden=!pts().length; f(); }
    list.replaceChildren(...pts().map((p,i)=>{ const b=make('button',i===pick?'on':''); b.style.background=`rgb(${p.rgb.join()})`; b.setAttribute('aria-label','고른 색 '+(i+1)); b.setAttribute('aria-pressed',i===pick); b.onclick=()=>{ pick=i; show(); }; return b; })); });

  /* 신비로운 효과와 글로우 */
  const my=sec('m_mystic','신비로운 효과',MFX.my); bar(my,'my','세기',0); bar(my,'mys','어두운 곳'); bar(my,'myw','따뜻함');
  const glow=sec('m_glow','글로우',MFX.lga), kind=make('div','s pick',`<label for="m_lgt">종류</label><select id="m_lgt">${GLOW.map((t,i)=>`<option value="${i}">${t}</option>`).join('')}</select>`), sel=kind.lastChild; glow.append(kind);
  sel.onchange=()=>{ give('lgt',+sel.value); if(!adj().lga) give('lga',50); app.commit(); }; shows.push(()=>sel.value=adj().lgt||0); // 종류를 고르면 바로 보이게 한다
  bar(glow,'lga','세기',0); bar(glow,'lgs','부드럽게',0,50); bar(glow,'lgb','밝기'); bar(glow,'lgc','대비'); bar(glow,'lgw','따뜻함');
  const show=()=>shows.forEach(f=>f()); return show;
};
}

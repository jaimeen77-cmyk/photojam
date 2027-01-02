// 설정: 값은 이 기기에만 기억한다. 다른 파일은 PhotojamSettings.값으로 읽고, 화면은 app.js가 PhotojamSettingsBox로 붙인다
{
const KEY='photojam-settings'+(self.photojamNS||''), GAP={fast:100,mid:300,slow:700}, phone=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
const DEF={disk:phone?1:5,raw:'',raws:{},seen:{},pace:'mid',gpu:'auto',meta:'keep',relay:'on'}; // relay: 시놀로지로 보정값과 별점 이어 쓰기(on, off), meta: 내보낸 사진의 촬영 정보(keep, drop), disk: GB, raw: RAW 기본 프리셋의 id(''는 포토잼 기본), raws: 카메라 → 프리셋(없으면 raw), seen: 열어 본 카메라 → 이름
let now={...DEF}; try{ const s=JSON.parse(localStorage.getItem(KEY))||{}; for(const k in DEF) if(typeof s[k]===typeof DEF[k]&&s[k]!==null) now[k]=s[k]; }catch{}
const GB=v=>Math.max(1,Math.min(50,Math.round(+v))); now.disk=GB(now.disk)||DEF.disk; if(!(now.pace in GAP)) now.pace=DEF.pace; if(!['high','low','auto'].includes(now.gpu)) now.gpu=DEF.gpu; if(now.meta!=='drop') now.meta='keep'; if(now.relay!=='off') now.relay='on';
const set=o=>{ now={...now,...o}; try{ localStorage.setItem(KEY,JSON.stringify(now)); }catch{} };
const started=now.gpu; let last=0;
self.PhotojamSettings={
  get disk(){ return now.disk; }, get pace(){ return now.pace; }, get gpu(){ return now.gpu; }, get meta(){ return now.meta; }, get relay(){ return now.relay; }, set,
  // 화면과 AI 계산에 쓸 그래픽 프로세서. 앱을 켤 때 정한 것을 끝까지 쓴다. 자동은 윈도우나 브라우저가 고르게 둔다
  power:started==='low'?'low-power':'high-performance',
  // RAW를 처음 열 때 쓸 프리셋의 id. ''는 포토잼 기본
  raw(camera){ const k=PhotoProfile.key(camera||''); return k&&k in now.raws?now.raws[k]:now.raw; },
  get anyRaw(){ return !!now.raw||Object.values(now.raws).some(Boolean); },
  saw(camera){ const k=PhotoProfile.key(camera); if(k&&!now.seen[k]) set({seen:{...now.seen,[k]:camera}}); },
  // 화살표를 누르고 있을 때 이번에 넘길지. 한 번씩 누를 때는 늘 넘긴다
  pass(e){ if(e.repeat&&e.timeStamp-last<GAP[now.pace]) return false; last=e.timeStamp; return true; },
};
self.PhotojamSettingsBox=({disk,presets,cameras,gl,pc,nas,changed,relay})=>{ // presets: presets.js, changed(): RAW 기본 프리셋을 바꿨을 때, relay: 이어 쓰기(relay.js), cameras(): 목록의 RAW를 찍은 카메라들, nas: 시놀로지 칸(nas.js)
  const $=id=>document.getElementById(id), box=$('setBox'), size=n=>n>=1e9?(n/2**30).toFixed(1)+'GB':Math.round(n/2**20)+'MB'; let turn=0;
  const used=async()=>{ const u=await disk.used(); $('diskUsed').textContent=u.bytes?'지금 '+size(u.bytes)+' 쓰고 있어요 ('+[u.raws&&'RAW '+u.raws+'장',u.ais&&'AI 결과 '+u.ais+'개'].filter(Boolean).join(', ')+').':'지금은 비어 있어요.'; $('diskClear').disabled=!u.bytes; };
  const opt=(t,v)=>new Option(t,v), pick=o=>{ set(o); changed(); };
  function segs(id,k,then){ const l=[...$(id).querySelectorAll('button')], draw=()=>{ for(const b of l) b.setAttribute('aria-pressed',b.dataset.v===now[k]); }; for(const b of l) b.onclick=()=>{ set({[k]:b.dataset.v}); draw(); then?.(); }; return draw; }
  const pass=segs('setRelay','relay',()=>{ relay?.again(); tell(); }), pace=segs('setPace','pace'), meta=segs('setMeta','meta'), gpu=segs('setGpu','gpu',()=>{ pc?.gpu(now.gpu).catch(console.error); again(); });
  // 이어 쓰기가 되고 있는지. 연결이 끊긴 동안 한 것은 기기에 남아 있다가 다시 연결되면 올라간다
  const tell=()=>{ const s=relay?.state, t=s?.trouble; $('relaySay').textContent=!s||now.relay==='off'?'':t===407||t===105||t===1100?'쓸 권한이 없는 폴더가 있어요. 그 폴더의 보정과 별점은 이 기기에만 남아요.':t?'시놀로지에 연결되지 않아 아직 올리지 못했어요. 연결되면 이어서 올려요.':s.waiting?'올리는 중이에요.':s.last?'모두 시놀로지에 저장했어요.':''; };
  const again=()=>{ $('gpuAgain').hidden=now.gpu===started; };
  const d=$('setDisk'), n=$('setDiskN'), put=v=>{ if(v!==''&&GB(v)) set({disk:GB(v)}); d.value=n.value=now.disk; disk.fit().then(used).catch(console.error); };
  d.oninput=()=>{ n.value=d.value; }; d.onchange=()=>put(d.value); n.onchange=()=>put(n.value); n.onfocus=()=>n.select(); PhotoSlider(d.closest('.s'),d,()=>put(DEF.disk));
  $('diskClear').onclick=()=>{ $('diskClear').disabled=true; $('diskUsed').textContent='비우고 있어요.'; disk.clear().then(used).catch(console.error); };
  // 고를 수 있는 프리셋을 묶음별로 넣는다. 고른 것을 지웠으면 그렇게 적는다
  function fill(s,list,first,v){ const by=new Map(); for(const p of list){ if(!by.has(p.group)) by.set(p.group,[]); by.get(p.group).push(p); }
    s.replaceChildren(...first,...[...by].map(([g,l])=>{ const o=document.createElement('optgroup'); o.label=g; o.append(...l.map(p=>opt(p.name,p.id))); return o; })); if(![...s.options].some(o=>o.value===v)) s.append(opt('지운 프리셋 (없음)',v)); s.value=v; }
  $('setAll').onchange=()=>pick({raw:$('setAll').value}); $('setXmp').onclick=()=>$('setXmpFile').click(); if(/Android/i.test(navigator.userAgent)) $('setXmpFile').accept='*/*';
  // 하나만 불러왔고 아직 정한 것이 없으면 바로 고른다
  $('setXmpFile').onchange=async e=>{ const l=[...e.target.files]; e.target.value=''; if(!l.length) return; const {got,text}=await presets.load(l), one=got.length===1&&!now.raw; if(one) pick({raw:got[0].id}); await rows(); $('setXmpSay').textContent=text+(one?' ‘'+got[0].name+'’을(를) 모든 카메라의 기본으로 골랐어요.':got.length?' 위에서 골라 주세요.':''); };
  async function rows(){ const me=++turn, list=await presets.all(); if(me!==turn) return; fill($('setAll'),list,[opt('포토잼 기본','')],now.raw);
    const names=new Map(); for(const c of [...Object.values(now.seen),...cameras()]){ const k=PhotoProfile.key(c); if(k&&![...names.keys()].some(n=>n.endsWith(k))) names.set(k,c); } // 회사 이름만 빠진 것은 같은 카메라다
    const out=[...names].sort((a,b)=>a[1].localeCompare(b[1])).map(([k,c])=>{ const row=document.createElement('div'), t=document.createElement('label'), s=document.createElement('select'); row.className='line'; t.textContent=c; t.htmlFor=s.id='setCam_'+k; fill(s,list,[opt('위와 같게','*'),opt('포토잼 기본','')],now.raws[k]??'*');
      s.onchange=()=>{ const raws={...now.raws}; if(s.value==='*') delete raws[k]; else raws[k]=s.value; pick({raws}); }; row.append(t,s); return row; });
    $('setCams').replaceChildren(...out); $('setCamsNone').hidden=out.length>0; }
  // 지금 쓰는 그래픽 프로세서의 이름. 윈도우에서는 "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x2786) Direct3D11 …)"처럼 나온다
  const card=()=>{ const g=gl(), x=g?.getExtension('WEBGL_debug_renderer_info'), s=x?String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)):''; return /^ANGLE \(/.test(s)?(s.slice(7).split(', ')[1]||s).replace(/ \(0x.*| Direct3D.*| OpenGL.*/,''):s; };
  function open(){ if(document.querySelector('dialog[open]')) return; d.value=n.value=now.disk; $('setXmpSay').textContent=''; pace(); meta(); gpu(); again(); $('gpuNow').textContent=card()?'지금 쓰는 장치: '+card():''; $('diskUsed').textContent=''; pass(); tell(); box.showModal(); used().catch(console.error); rows().catch(console.error); nas?.settings().catch(console.error); }
  for(const b of document.querySelectorAll('.setOpen')) b.onclick=open; $('setClose').onclick=()=>box.close(); $('gpuAgain').onclick=()=>pc?pc.restart().catch(console.error):location.reload();
  pc?.gpu(now.gpu).catch(console.error); // 앱의 설정 파일과 어긋나 있으면 맞춘다
  return { open, relay:tell, close(){ if(!box.open) return false; box.close(); return true; } };
};
}

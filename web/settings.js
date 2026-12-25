// 설정: 값은 이 기기에만 기억한다. 다른 파일은 PhotojamSettings.값으로 읽고, 화면은 app.js가 PhotojamSettingsBox로 붙인다
{
const KEY='photojam-settings'+(self.photojamNS||''), GAP={fast:100,mid:300,slow:700}, phone=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
const DEF={disk:phone?1:5,all:'',cams:{},seen:{},pace:'mid',gpu:'auto',meta:'keep'}; // meta: 내보낸 사진의 촬영 정보(keep, drop), disk: GB, all: RAW 기본 프로필, cams: 카메라 → 프로필(없으면 all), seen: 열어 본 카메라 → 이름
let now={...DEF}; try{ const s=JSON.parse(localStorage.getItem(KEY))||{}; for(const k in DEF) if(typeof s[k]===typeof DEF[k]&&s[k]!==null) now[k]=s[k]; }catch{}
const GB=v=>Math.max(1,Math.min(50,Math.round(+v))); now.disk=GB(now.disk)||DEF.disk; if(!(now.pace in GAP)) now.pace=DEF.pace; if(!['high','low','auto'].includes(now.gpu)) now.gpu=DEF.gpu; if(now.meta!=='drop') now.meta='keep';
const set=o=>{ now={...now,...o}; try{ localStorage.setItem(KEY,JSON.stringify(now)); }catch{} };
// 기종마다 이름만 다른 프로필. 앞은 설정에서 고르는 이름이다
const SAME={'Camera Standard':['Camera ST'],'Camera Portrait':['Camera PT'],'Camera Vivid':['Camera VV'],'Camera Landscape':['Camera Scenery'],'Camera Neutral':['Camera NT','Camera Natural'],'Adobe Standard':[]};
const started=now.gpu; let last=0;
self.PhotojamSettings={
  get disk(){ return now.disk; }, get pace(){ return now.pace; }, get gpu(){ return now.gpu; }, get meta(){ return now.meta; }, set,
  // 화면과 AI 계산에 쓸 그래픽 프로세서. 앱을 켤 때 정한 것을 끝까지 쓴다. 자동은 윈도우나 브라우저가 고르게 둔다
  power:started==='low'?'low-power':'high-performance',
  // RAW를 처음 열 때 쓸 프로필의 이름. list: 그 카메라의 프로필들. 그 카메라에 없으면 ''(포토잼 기본)
  profile(camera,list){ const k=PhotoProfile.key(camera), own=k in now.cams, n=own?now.cams[k]:now.all; if(!n) return ''; for(const x of [n,...(own?[]:SAME[n]||[])]){ const p=PhotoProfile.find(list,x); if(p) return p.name; } return ''; },
  saw(camera){ const k=PhotoProfile.key(camera); if(k&&!now.seen[k]) set({seen:{...now.seen,[k]:camera}}); },
  // 화살표를 누르고 있을 때 이번에 넘길지. 한 번씩 누를 때는 늘 넘긴다
  pass(e){ if(e.repeat&&e.timeStamp-last<GAP[now.pace]) return false; last=e.timeStamp; return true; },
};
self.PhotojamSettingsBox=({disk,profiles,cameras,gl,pc})=>{ // profiles(카메라): 그 카메라의 프로필들, cameras(): 목록의 RAW를 찍은 카메라들
  const $=id=>document.getElementById(id), box=$('setBox'), size=n=>n>=1e9?(n/2**30).toFixed(1)+'GB':Math.round(n/2**20)+'MB'; let turn=0;
  const used=async()=>{ const u=await disk.used(); $('diskUsed').textContent=u.bytes?'지금 '+size(u.bytes)+' 쓰고 있어요 ('+[u.raws&&'RAW '+u.raws+'장',u.ais&&'AI 결과 '+u.ais+'개'].filter(Boolean).join(', ')+').':'지금은 비어 있어요.'; $('diskClear').disabled=!u.bytes; };
  const label=PhotoProfile.label, opt=(t,v)=>new Option(t,v);
  function segs(id,k,then){ const l=[...$(id).querySelectorAll('button')], draw=()=>{ for(const b of l) b.setAttribute('aria-pressed',b.dataset.v===now[k]); }; for(const b of l) b.onclick=()=>{ set({[k]:b.dataset.v}); draw(); then?.(); }; return draw; }
  const pace=segs('setPace','pace'), meta=segs('setMeta','meta'), gpu=segs('setGpu','gpu',()=>{ pc?.gpu(now.gpu).catch(console.error); again(); });
  const again=()=>{ $('gpuAgain').hidden=now.gpu===started; };
  const d=$('setDisk'), n=$('setDiskN'), put=v=>{ if(v!==''&&GB(v)) set({disk:GB(v)}); d.value=n.value=now.disk; disk.fit().then(used).catch(console.error); };
  d.oninput=()=>{ n.value=d.value; }; d.onchange=()=>put(d.value); n.onchange=()=>put(n.value); n.onfocus=()=>n.select(); PhotoSlider(d.closest('.s'),d,()=>put(DEF.disk));
  $('diskClear').onclick=()=>{ $('diskClear').disabled=true; $('diskUsed').textContent='비우고 있어요.'; disk.clear().then(used).catch(console.error); };
  $('setAll').append(opt('포토잼 기본',''),...Object.keys(SAME).map(k=>opt(label(k),k))); $('setAll').onchange=()=>set({all:$('setAll').value}); 
  async function rows(){ const me=++turn, names=new Map(); for(const c of [...Object.values(now.seen),...cameras()]){ const k=PhotoProfile.key(c); if(k&&![...names.keys()].some(n=>n.endsWith(k))) names.set(k,c); } // 회사 이름만 빠진 것은 같은 카메라다
    const out=[]; for(const [k,c] of [...names].sort((a,b)=>a[1].localeCompare(b[1]))){ const l=await profiles(c); if(me!==turn) return; const pair=p=>p.name.replace(/ v\d+$/,''), best=l.filter(p=>!l.some(q=>pair(q)===pair(p)&&q.name>p.name)), mine=now.cams[k];
      const row=document.createElement('div'), t=document.createElement('label'), s=document.createElement('select'); row.className='line'; t.textContent=c; t.htmlFor=s.id='setCam_'+k; s.append(opt('위와 같게','*'),opt('포토잼 기본',''),...best.map(p=>opt(label(p.name),p.name)));
      if(mine&&!best.some(p=>p.name===mine)) s.append(opt(label(mine)+' (없음)',mine)); s.value=mine??'*'; s.onchange=()=>{ const cams={...now.cams}; if(s.value==='*') delete cams[k]; else cams[k]=s.value; set({cams}); }; row.append(t,s);
      if(!l.length){ const p=document.createElement('p'); p.className='hint'; p.textContent=pc?'이 PC의 라이트룸에서 이 카메라의 프로필을 찾지 못했어요.':'프로필 탭에서 이 카메라의 프로필 파일(.dcp)을 추가해 주세요.'; row.append(p); } out.push(row); }
    $('setCams').replaceChildren(...out); $('setCamsNone').hidden=out.length>0; }
  // 지금 쓰는 그래픽 프로세서의 이름. 윈도우에서는 "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x2786) Direct3D11 …)"처럼 나온다
  const card=()=>{ const g=gl(), x=g?.getExtension('WEBGL_debug_renderer_info'), s=x?String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)):''; return /^ANGLE \(/.test(s)?(s.slice(7).split(', ')[1]||s).replace(/ \(0x.*| Direct3D.*| OpenGL.*/,''):s; };
  function open(){ if(document.querySelector('dialog[open]')) return; d.value=n.value=now.disk; $('setAll').value=now.all; pace(); meta(); gpu(); again(); $('gpuNow').textContent=card()?'지금 쓰는 장치: '+card():''; $('diskUsed').textContent=''; box.showModal(); used().catch(console.error); rows().catch(console.error); }
  for(const b of document.querySelectorAll('.setOpen')) b.onclick=open; $('setClose').onclick=()=>box.close(); $('gpuAgain').onclick=()=>pc?pc.restart().catch(console.error):location.reload();
  pc?.gpu(now.gpu).catch(console.error); // 앱의 설정 파일과 어긋나 있으면 맞춘다
  return { open, close(){ if(!box.open) return false; box.close(); return true; } };
};
}

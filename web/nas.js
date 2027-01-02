// 시놀로지 화면: 연결 설정, 사진 고르기, 저장 폴더 고르기. 통신은 각 앱(desktop/synology.js, nas-android.js)이 맡는다
self.PhotojamNas=(nas,openPhoto)=>{
const $=id=>document.getElementById(id), box=$('nasBox');
const RAW=/\.(dng|cr2|cr3|crw|nef|nrw|arw|sr2|srf|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const SPACES={mine:'개인 공간',team:'공유 공간',album:'앨범',files:'모든 폴더'};
const AUTH={400:'계정 이름이나 비밀번호가 맞지 않아요.',401:'사용이 중지된 계정이에요.',402:'이 계정에는 접속 권한이 없어요. DSM에서 계정의 응용 프로그램 권한을 확인해 주세요.',403:'2단계 인증 코드를 넣어 주세요.',404:'2단계 인증 코드가 맞지 않아요. 새 코드로 다시 해 주세요.',
  406:'이 계정은 2단계 인증을 먼저 설정해야 해요. DSM에 로그인해서 설정해 주세요.',407:'로그인 실패가 많아 시놀로지가 이 기기의 접속을 차단했어요. DSM의 제어판 > 보안에서 차단을 풀어 주세요.',408:'비밀번호가 만료됐어요. DSM에서 바꿔 주세요.',409:'비밀번호가 만료됐어요. DSM에서 바꿔 주세요.',410:'DSM에 로그인해서 비밀번호를 먼저 바꿔 주세요.',411:'계정이 잠겼어요. 잠시 뒤에 다시 하거나 DSM에서 풀어 주세요.'};
const TEXT={address:'주소를 확인해 주세요. 예: 192.168.0.10',quickconnect:'QuickConnect 주소로는 아직 연결할 수 없어요. 시놀로지의 IP 주소나 DDNS 주소를 넣어 주세요.',network:'시놀로지를 찾지 못했어요. 주소와 포트가 맞는지, 같은 네트워크(휴대폰은 집 Wi-Fi)에 있는지 확인해 주세요.',timeout:'시놀로지가 응답하지 않아요. 전원과 네트워크를 확인해 주세요.',
  'not-https':'이 포트는 https 연결을 받지 않아요. 포트 번호를 확인해 주세요. https는 보통 5001이에요.','use-https':'시놀로지가 https 연결만 받아요. 주소에서 http://를 빼고 다시 해 주세요.',redirect:'다른 주소로 넘어가는 곳이에요. DSM에 접속할 때 쓰는 주소와 포트를 넣어 주세요.','not-synology':'이 주소에서 시놀로지 DSM을 찾지 못했어요. DSM에 접속할 때 쓰는 주소와 포트를 넣어 주세요.',
  'no-photos':'시놀로지에 Synology Photos가 설치되어 있지 않아요.','no-filestation':'이 계정으로는 File Station을 쓸 수 없어요.',cert:'시놀로지의 인증서를 확인해야 해요. 시놀로지 단추를 눌러 다시 연결해 주세요.','signed-out':'시놀로지에 다시 로그인해 주세요.',105:'이 폴더에 대한 권한이 없어요.',160:'이 계정에는 Synology Photos 권한이 없어요.',407:'이 폴더에 쓸 권한이 없어요.',408:'폴더나 파일을 찾지 못했어요. 이름이 바뀌었거나 지워졌을 수 있어요.',414:'같은 이름이 이미 있어요.',415:'시놀로지의 사용 할당량이 가득 찼어요.',416:'시놀로지의 저장 공간이 부족해요.',418:'쓸 수 없는 이름이에요.',419:'쓸 수 없는 이름이에요.',642:'폴더를 찾지 못했어요.',803:'이 폴더를 볼 권한이 없어요.',1100:'폴더를 만들지 못했어요. 같은 이름이 있는지, 쓰기 권한이 있는지 확인해 주세요.',900:'지우지 못했어요. 이 파일을 지울 권한이 있는지 확인해 주세요.',1000:'옮기지 못했어요.',1001:'옮기지 못했어요. 두 폴더에 쓸 권한이 있는지 확인해 주세요.',1002:'옮길 폴더에 쓸 수 없어요.',1200:'이름을 바꾸지 못했어요. 권한이 있는지 확인해 주세요.',2000:'이미 끊긴 링크예요.',2001:'시놀로지에 공유 링크가 너무 많아요. 공유 목록에서 안 쓰는 링크를 끊어 주세요.',2002:'공유 링크를 다루지 못했어요. 이 계정에 공유 권한이 있는지 DSM에서 확인해 주세요.','share-option':'비밀번호나 기간이 제대로 걸리지 않아 링크를 없앴어요.','share-failed':'공유 링크를 만들지 못했어요. 이 계정에 공유 권한이 있는지 DSM에서 확인해 주세요.','share-items':'고른 사진을 모두 담지 못해 링크를 없앴어요. 모든 폴더에서 골라 공유해 주세요.','share-left':'링크를 만들다 멈췄는데 없애지 못했어요. 공유 목록에서 확인하고 끊어 주세요.','unshare-failed':'링크를 끊지 못했어요. 시놀로지 포토에서 끊어 주세요.','bad-name':'쓸 수 없는 이름이에요.','same-dir':'이미 이 폴더에 있어요.',changed:'파일이 그 사이 바뀌었어요. 폴더를 다시 열어 주세요.','no-path':'NAS에서 이 사진의 파일을 확인하지 못해 건드리지 않았어요. 모든 폴더에서 다시 해 주세요.','save-failed':'NAS에 온전히 들어가지 않았어요.','no-dir':'저장할 시놀로지 폴더를 먼저 골라 주세요.'};
const message=e=>e.code==='auth'?AUTH[e.auth]||'로그인하지 못했어요 (오류 '+e.auth+')':TEXT[e.code]||'시놀로지에서 처리하지 못했어요 (오류 '+(e.status||e.code)+')';
class Failed extends Error{ constructor(e){ super(message(e)); this.nas=e; } }
const ask=async p=>{ const r=await p; if(r.error) throw new Failed(r.error); return r.ok; };
let info={}, mode='open', done=null, spaces=null, space='', trail=[], next=null, turn=0, trust='', at=null, back=false, urls=[], loading=null;
let want={}; // 폴더 고르기 창의 제목과 단추 글, 시작 폴더
let picking=false, last=null, stash=null, moving=[], dest='', busy=false, job=0; // 사진 정리: 선택, 옮기는 동안 접어 둔 목록, 지난번에 옮긴 폴더

/* 연결 설정 */
const lock=on=>{ $('nasGo').disabled=on; $('nasGo').textContent=on?'연결하는 중':!$('nasCert').hidden?'믿고 연결':'연결'; };
// 연결 정보를 넣는 칸은 하나라서, 설정 창(set)과 시놀로지 창 가운데 지금 연 쪽으로 옮겨 쓴다
let inSet=false; const seat=set=>{ inSet=set; (set?$('setNasForm'):box).prepend($('nasLogin')); };
function showLogin(text=''){
  select(false); if(stash){ drop(); title('open'); } box.dataset.view='login'; seat(false); blank(text); (nas.web&&!info.account?$('nasId'):info.address?$('nasPw'):$('nasAddr')).focus();
}
function blank(text=''){
  turn++; trust=''; $('nasCert').hidden=true; $('nasOtpRow').hidden=true; $('nasOtp').value=''; $('nasPw').value=$('nasDir').value='';
  $('nasAddr').value=info.address||''; $('nasId').value=info.account||''; $('nasKeep').checked=info.canKeep&&!nas.web; $('nasKeepRow').hidden=!info.canKeep;
  $('nasLoginMsg').textContent=text; lock(false); plain();
}
const plain=()=>{ $('nasPlain').hidden=!(/^\s*http:/i.test($('nasAddr').value)||/^[^/]*:5000\/?\s*$/.test($('nasAddr').value)); };
$('nasAddr').oninput=()=>{ trust=''; $('nasCert').hidden=true; lock(false); plain(); };
$('nasLogin').onsubmit=async e=>{
  e.preventDefault(); if($('nasGo').disabled) return; const me=turn, set=inSet, dir=set?$('nasDir').value:''; lock(true); $('nasLoginMsg').textContent='';
  try{
    info=await ask(nas.login({address:$('nasAddr').value,account:$('nasId').value.trim(),password:$('nasPw').value,otp:$('nasOtp').value.replace(/\s/g,''),keep:$('nasKeep').checked&&info.canKeep,trust}));
    if(nas.web&&(locked||'@'+info.account.toLowerCase()!==photojamNS)) return location.reload(); // 그 계정의 작업으로 다시 연다
    at=null; dest=''; moved.clear(); $('nasPw').value=$('nasOtp').value=''; onInfo?.(info); if(set){ const t=await addDir(dir); if(me===turn){ await settings(t); face(); } } else if(me===turn&&box.open) await start();
  }catch(x){ if(me!==turn) return; const c=x.nas||{}; if(!x.nas) console.error(x);
    if(c.code==='cert'){ trust=c.fingerprint; $('nasCert').hidden=false; $('nasFp').textContent=c.fingerprint;
      $('nasCertText').textContent=c.changed?'전에 연결했던 시놀로지와 인증서가 달라졌어요. 인증서를 새로 바꾼 적이 없다면 연결하지 마세요.':'이 시놀로지는 공인 인증서가 아니라 직접 만든 인증서를 쓰고 있어요. 집 안의 내 시놀로지가 맞으면 계속 연결해도 돼요.'; }
    else { $('nasCert').hidden=true; $('nasLoginMsg').textContent=x.nas?x.message:'연결하지 못했어요.'; if(c.auth===403||c.auth===404){ $('nasOtpRow').hidden=false; $('nasOtp').value=''; setTimeout(()=>$('nasOtp').focus()); } }
  }
  lock(false);
};
// 끊는 동안 돌던 목록 요청이 실패해도 로그인 화면을 먼저 띄우지 않게 한다
async function leave(){ turn++; clear(); spaces=null; at=null; dest=''; moved.clear(); try{ info=await ask(nas.logout()); }catch(e){ console.error(e); } if(nas.web) return location.reload(); onInfo?.(info); return true; }
$('nasOut').onclick=async()=>{ if(await leave()) showLogin(); };
document.querySelectorAll('.nasClose').forEach(b=>b.onclick=()=>box.close());
box.onclose=()=>{ if(locked) return box.showModal(); turn++; job++; busy=false; hold(); select(false); drop(); clear(); const d=done; done=null; d?.(null); };

// 웹 버전은 자기가 깔린 시놀로지에만 연결한다. 비밀번호는 브라우저의 비밀번호 저장에 맡길 수 있게 한다
if(nas.web){ $('nasAddrRow').hidden=true; $('nasAddr').required=false; $('nasHere').hidden=false; $('nasHere').textContent='DSM에 로그인할 때 쓰는 계정을 넣어 주세요. ('+location.host+')'; $('nasId').autocomplete='username'; $('nasPw').autocomplete='current-password'; $('nasOtp').autocomplete='one-time-code'; $('nasKeepText').textContent='이 브라우저에서 로그인 유지 (여럿이 쓰는 기기에서는 켜지 마세요)'; }

/* 설정 창의 시놀로지 칸: 연결 전에는 연결 정보, 연결한 뒤에는 작업 폴더의 경로 */
async function settings(text=''){
  info=await ask(nas.info()); const on=info.ready; $('setNas').hidden=false; $('setNasForm').hidden=on; $('setNasOn').hidden=$('setRelayRow').hidden=!on; $('setNasOut').hidden=!info.on; $('setNasHint').hidden=info.on; $('setNasDir').value='';
  if(on){ $('setNasWho').textContent=info.account+' 계정으로 '+info.address.replace(/^https?:\/\//,'')+'에 연결되어 있어요.'; $('setNasDirs').textContent=info.works.length?'지금 왼쪽에 보이는 폴더: '+info.works.map(w=>w.dir).join(', '):'아직 고른 폴더가 없어요. 경로를 넣으면 왼쪽에 나와요.'; }
  else { seat(true); blank(); }
  $('setNasSay').textContent=text;
}
// 적은 경로를 왼쪽의 작업 폴더에 더한다. 못 하면 까닭을 돌려준다. DSM이 보여 주는 진짜 자리(/volume1/photo)로 적어도 알아듣는다
async function addDir(text){ const dir='/'+text.trim().replace(/\\/g,'/').replace(/^\/*volume\d+(?=\/)/i,'').split('/').filter(Boolean).join('/'); if(dir==='/') return '';
  try{ await ask(nas.folders(dir)); await onDir?.(dir); return ''; }catch(e){ if(!e.nas) console.error(e); return dir+': '+(e.nas?e.message:'폴더를 추가하지 못했어요.'); } }
$('setNasOn').onsubmit=async e=>{ e.preventDefault(); const b=$('setNasAdd'), v=$('setNasDir').value; if(b.disabled) return; if(!v.trim()) return $('setNasDir').focus(); b.disabled=true; $('setNasSay').textContent='';
  try{ const t=await addDir(v); await settings(t); if(t&&info.ready) $('setNasDir').value=v; }finally{ b.disabled=false; } };
$('setNasFind').onclick=async()=>{ try{ const d=await api.pick({title:'추가할 시놀로지 폴더',go:'이 폴더 추가',empty:'이 폴더를 작업 폴더로 쓸 수 있어요.',dir:'/'}); await settings(d?await addDir(d):''); }catch(e){ console.error(e); $('setNasSay').textContent=e.message; } };
$('setNasOut').onclick=async()=>{ if(await leave()) { await settings('연결 정보를 지웠어요.'); face(); } };
const face=()=>$('setNas').scrollIntoView({block:'start'}); // 칸이 줄거나 늘어도 결과가 보이게 한다
$('setBox').addEventListener('close',()=>{ if(inSet){ turn++; $('nasPw').value=''; } });
let locked=false; // 웹 버전의 첫 로그인 화면. 닫을 수 없다

/* 둘러보기 */
const clear=()=>{ seen.disconnect(); more.disconnect(); $('nasGrid').replaceChildren(); urls.forEach(u=>URL.revokeObjectURL(u)); urls=[]; };
const seen=new IntersectionObserver(l=>{ for(const e of l) if(e.isIntersecting){ seen.unobserve(e.target); thumb(e.target); } },{root:$('nasGrid'),rootMargin:'200px'});
const more=new IntersectionObserver(l=>{ if(!busy&&l.some(e=>e.isIntersecting)) load(); },{root:$('nasGrid'),rootMargin:'400px'});
async function thumb(b){ const me=turn; try{ const d=await ask(nas.thumb(b.ref,'mid')).catch(()=>ask(nas.thumb(b.ref))); if(me!==turn) return; const u=URL.createObjectURL(new Blob([d])); urls.push(u); const i=new Image(); i.alt=''; i.src=u; await i.decode(); b.querySelector('span').replaceChildren(i); }catch{} }
async function start(){
  box.dataset.view='browse'; box.dataset.mode=mode; $('nasWho').textContent=info.account+' · '+info.address.replace(/^https?:\/\//,'');
  // 저장 폴더는 지난번에 고른 곳에서, 사진 고르기는 지난번에 불러온 곳에서 시작한다
  if(mode==='pick'){ $('nasTabs').replaceChildren(); return go('files',steps(want.dir||info.dir),true); }
  clear(); const me=++turn; note(); $('nasSel').hidden=true; $('nasPath').replaceChildren(); $('nasMsg').textContent='시놀로지에 연결하는 중이에요'; $('nasTabs').replaceChildren();
  try{ spaces??=await ask(nas.spaces()); }catch(e){ if(me===turn) fail(e); return; }
  if(me!==turn) return; if(!spaces.length){ $('nasMsg').textContent='이 계정으로 볼 수 있는 곳이 없어요. DSM에서 Synology Photos와 File Station 권한을 확인해 주세요.'; return; }
  for(const s of spaces){ const b=document.createElement('button'); b.type='button'; b.textContent=SPACES[s]; b.dataset.space=s; b.onclick=()=>go(s,[]); $('nasTabs').append(b); }
  const p=at||info.place; p&&spaces.includes(p.space)?go(p.space,p.trail,true):go(spaces[0],[]);
}
function fail(e){ if(!e.nas) console.error(e); if(['auth','signed-out','cert'].includes(e.nas?.code)){ spaces=null; return showLogin(e.nas.code==='cert'?'시놀로지의 인증서가 바뀌었어요. 비밀번호를 넣고 다시 연결해 주세요.':e.message); } $('nasMsg').textContent=e.nas?e.message:'목록을 불러오지 못했어요.'; }
const steps=dir=>{ const p=(dir||'').split('/').filter(Boolean); return p.map((name,i)=>({id:'/'+p.slice(0,i+1).join('/'),name})); };
function go(s,t,remembered=false){
  clear(); turn++; select(false); note(); $('nasSel').hidden=true; space=s; trail=t; back=remembered&&t.length>0; if(mode==='open') at={space:s,trail:t}; next=0; loading=null; crumbs(); $('nasNewName').value=''; load();
}
function crumbs(){ const s=space, t=trail;
  document.querySelectorAll('#nasTabs button').forEach(b=>{ b.classList.toggle('on',b.dataset.space===s); b.setAttribute('aria-pressed',b.dataset.space===s); });
  const p=$('nasPath'); p.replaceChildren(); [{name:SPACES[s]},...t].forEach((f,i)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=f.name; b.disabled=i===t.length; b.onclick=()=>go(s,t.slice(0,i)); p.append(b); });
  $('nasPick').disabled=!t.length; $('nasNew').hidden=!t.length;
}
const load=()=>next===null?null:loading??=page();
async function page(){
  const me=turn, off=next, id=trail.at(-1)?.id, g=$('nasGrid'); if(!off) $('nasMsg').textContent='불러오는 중이에요';
  try{
    const r=mode!=='open'?{folders:await ask(nas.folders(id)),items:[],next:null}:await ask(nas.browse(space,id,off)); if(me!==turn) return;
    next=r.next; more.disconnect(); const had=new Set(tiles().map(b=>same(b.item)));
    for(const f of r.folders){ const b=document.createElement('button'); b.type='button'; b.className='f'; b.title=f.name; b.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 6.500A1.500 1.500 0 0 1 4.500 5H9l2 2.500h8.500A1.500 1.500 0 0 1 21 9v8.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/></svg>'; const n=document.createElement('b'); n.textContent=f.name; b.append(n); if(f.count!=null) b.append(f.count+'장'); 
      if(mode==='open'&&space!=='album'&&(space!=='files'||id)) b.item={name:f.name,folder:true,ref:space==='files'?{path:f.id}:{ns:space==='team'?'SYNO.FotoTeam':'SYNO.Foto',dir:f.id}};
      b.onclick=e=>{ if(b.item&&(picking||e.ctrlKey||e.metaKey||e.shiftKey)) return choose(b,e.shiftKey); go(space,[...trail,f]); }; g.append(b); }
    for(const p of r.items){ if(had.has(same(p))) continue; const m=moved.get(key(p)); if(m&&m.until>Date.now()){ if(!m.name) continue; p.name=m.name; } const b=document.createElement('button'); b.type='button'; b.className='p'; b.item=p; b.ref=p.ref; b.title=p.name+(p.size?' ('+(p.size/1048576).toFixed(1)+'MB)':''); const s=document.createElement('span'), n=document.createElement('b'); n.textContent=p.name; b.append(s,n); if(RAW.test(p.name)){ const r=document.createElement('i'); r.textContent='RAW'; b.append(r); }
      b.onclick=e=>{ if(picking||e.ctrlKey||e.metaKey||e.shiftKey) return choose(b,e.shiftKey); nas.place(space,trail).catch(console.error); box.close(); openPhoto(p); }; g.append(b); if(p.ref.sm) seen.observe(b); }
    $('nasMsg').textContent=g.childElementCount||next!==null?'':mode==='move'?'안에 다른 폴더가 없어요. 이 폴더로 옮길 수 있어요.':mode==='pick'?'안에 다른 폴더가 없어요. '+(want.empty||'이 폴더에 저장할 수 있어요.'):'여기에는 사진이 없어요.';
    $('nasSel').hidden=!every().length; tools(); back=false; loading=null; watch();
  }catch(e){ if(me===turn){ loading=null; if(back&&e.nas&&typeof e.nas.code==='number'){ go(space,[]); return; } // 기억한 폴더가 없어졌으면 맨 위에서 시작
     if(off&&!['auth','signed-out'].includes(e.nas?.code)){ next=null; $('nasMsg').textContent='나머지 사진을 불러오지 못했어요. '+e.message; } else fail(e); } }
}
$('nasPick').onclick=()=>{ if(mode==='move') return moveTo(trail.at(-1).id); const d=done, f=trail.at(-1).id; done=null; box.close(); d?.(f); };
$('nasMake').onclick=async()=>{ const n=$('nasNewName').value.trim(), at=trail; if(!n) return $('nasNewName').focus(); $('nasMake').disabled=true;
  try{ const id=await ask(nas.mkdir(at.at(-1).id,n)); if(box.open&&trail===at) go(space,[...at,{id,name:id.split('/').pop()}]); }catch(e){ if(!e.nas) console.error(e); $('nasMsg').textContent=e.message; } $('nasMake').disabled=false; };
$('nasNewName').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); $('nasMake').click(); } };

/* 정리: 여러 장 골라 옮기기, 이름 바꾸기, 지우기 */
const tiles=()=>[...$('nasGrid').querySelectorAll('.p')], every=()=>[...$('nasGrid').children].filter(b=>b.item), on=b=>b.getAttribute('aria-pressed')==='true'; // tiles는 사진만, every는 폴더까지
const chosen=()=>tiles().filter(on), folders=()=>every().filter(b=>b.item.folder&&on(b));
const note=(t='')=>{ $('nasNote').textContent=t; };
// Synology Photos의 목록은 파일을 정리한 뒤 조금 늦게 바뀐다. 그동안 옛 목록이 와도 정리한 대로 보여 준다
const watch=()=>{ more.disconnect(); const l=$('nasGrid').lastElementChild; if(next!==null) l?more.observe(l):load(); }; // 끝까지 내리면 다음 사진을 불러온다
const same=p=>p.ref.path||p.ref.ns+p.ref.id, moved=new Map(), key=p=>p.ref.path?'':p.ref.ns+':'+p.ref.id+':'+p.ref.dir;
function select(on){ picking=on; last=null; box.toggleAttribute('data-sel',on); $('nasSel').textContent=on?'선택 취소':'선택'; for(const b of every()) on?b.setAttribute('aria-pressed',false):b.removeAttribute('aria-pressed'); tools(); }
function tools(){ if(!picking) return; for(const b of every()) if(!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed',false);
  // 폴더는 공유만 한다. 통째로 옮기거나 지우는 일은 앱에서 하지 않는다
  const n=chosen().length, d=folders().length; $('nasCount').textContent=n||d?[n&&n+'장',d&&'폴더 '+d+'개'].filter(Boolean).join(', ')+' 선택':'사진을 골라 주세요'; $('nasMove').disabled=$('nasDelete').disabled=!n||!!d; $('nasRename').disabled=n!==1||!!d; $('nasShare').disabled=!n&&!d; $('nasAll').textContent=n&&next===null&&n===tiles().length?'모두 해제':'모두 선택'; }
function choose(b,range){ if(!picking) select(true); note(); const l=every(), a=range?l.indexOf(last):-1, z=l.indexOf(b);
  if(a>=0) l.slice(Math.min(a,z),Math.max(a,z)+1).forEach(x=>x.setAttribute('aria-pressed',true)); else b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true'); last=b; tools(); }
function hold(){ for(const e of ['nasTabs','nasBar','nasGrid','nasTools','nasFoot','nasOut','nasShares']) $(e).inert=busy; }
$('nasSel').onclick=()=>{ note(); select(!picking); };
// 아직 불러오지 않은 사진까지 모두 고른다
$('nasAll').onclick=async()=>{ if(next===null&&chosen().length===tiles().length) return tiles().forEach(b=>b.setAttribute('aria-pressed',false)),tools();
  const me=turn; busy=true; hold(); note(next===null?'':'사진을 모두 불러오는 중이에요');
  while(me===turn&&picking&&next!==null){ const n=next; await load(); if(next===n) break; }
  if(me!==turn) return; busy=false; hold(); note(next===null?'':'나머지 사진을 불러오지 못해 보이는 사진만 골랐어요.'); if(picking){ tiles().forEach(b=>b.setAttribute('aria-pressed',true)); tools(); } };

// 물어보는 창. 취소하면 null, 확인하면 true나 새 이름을 돌려준다
function question({title,text='',names=[],go,stop=false,swap=false,yes=false,name}){ // yes: Enter를 누르면 바로 하겠다고 답한다. 되살릴 수 있는 일에만 쓴다
  const d=$('nasAsk'), dot=name?.lastIndexOf('.')??-1, ext=dot>0?name.slice(dot):'';
  $('askTitle').textContent=title; $('askText').textContent=text; $('askText').hidden=!text; $('askGo').textContent=go; $('askGo').className='main'+(stop?' stop':''); d.classList.toggle('swap',swap); $('askMsg').textContent='';
  $('askNames').hidden=!names.length; $('askNames').replaceChildren(...[...names.slice(0,5),...(names.length>5?['외 '+(names.length-5)+'장']:[])].map(n=>{ const l=document.createElement('li'); l.textContent=n; return l; }));
  $('askNameRow').hidden=$('askMsg').hidden=name==null; $('askName').value=ext?name.slice(0,dot):name||''; $('askExt').textContent=ext;
  return new Promise(ok=>{ let r=null; d.onclose=()=>ok(r); $('askNo').onclick=()=>d.close();
    d.querySelector('form').onsubmit=e=>{ e.preventDefault(); if($('askGo').disabled) return;
      if(name!=null){ const n=$('askName').value.trim(); if(!n||/[<>:"/\\|?*]/.test(n)||n[0]==='.'){ $('askMsg').textContent=n?'이름에는 < > : " / \\ | ? * 를 쓸 수 없고, 점으로 시작할 수 없어요.':'이름을 넣어 주세요.'; return $('askName').focus(); } r=n+ext; } else r=true; d.close(); };
    // 두 번째 확인은 연달아 누른 손가락에 눌리지 않게 잠깐 막고 단추 자리도 바꾼다
    $('askGo').disabled=swap; if(swap) setTimeout(()=>{ $('askGo').disabled=false; },800);
    d.showModal(); if(name!=null){ $('askName').focus(); $('askName').select(); } else $(yes?'askGo':'askNo').focus(); });
}
// 왼쪽, 오른쪽 화살표로 보이는 자리대로 두 단추를 오간다. 이름을 적는 중에는 글자 사이를 옮기게 둔다
$('nasAsk').onkeydown=e=>{ const left=e.key==='ArrowLeft'; if(!left&&e.key!=='ArrowRight'||e.target===$('askName')||e.ctrlKey||e.metaKey||e.altKey) return; e.preventDefault(); e.stopPropagation(); $(left!==$('nasAsk').classList.contains('swap')?'askNo':'askGo').focus(); };
const RENAMED='이름을 바꿨어요';
// 한 장씩 차례로 한다. 창을 닫으면 하던 한 장까지만 하고 멈춘다
async function each(list,doing,did,fn){
  const me=++job, bad=[]; let n=0, stop=null, inPhotos=false; busy=true; hold(); await loading; if(me!==job) return;
  for(const b of list){ const p=b.item; note(p.name+' '+doing+' ('+(n+bad.length+1)+'/'+list.length+')');
    try{ const k=key(p), r=await ask(fn(p)); n++; if(k){ inPhotos=true; moved.set(k,{name:r?.name,until:Date.now()+120000}); }
      if(r?.name){ p.name=b.title=r.name; b.ref=p.ref=r.ref; b.querySelector('b').textContent=r.name; } else { b.remove(); if(next) next--; } } // 목록이 한 장 줄었으니 다음 쪽도 한 장 당긴다
    catch(e){ if(!e.nas) console.error(e); bad.push(p.name+': '+(e.nas?e.message:'처리하지 못했어요.')); if(['auth','signed-out','cert','network','timeout'].includes(e.nas?.code)) stop=e; }
    if(me!==job) return; if(stop) break; }
  busy=false; hold(); if(['auth','signed-out','cert'].includes(stop?.nas.code)) return fail(stop);
  if(n) onTidy?.();
  if(!bad.length) select(false); else tools(); $('nasSel').hidden=!every().length; watch();
  note((!n?'':(bad.length?list.length+'장 중 ':'')+(did===RENAMED?'':n+'장을 ')+did+'.')+(stop?' 연결이 끊겨 나머지는 하지 않았어요.':'')+(n&&inPhotos?' 시놀로지 포토에는 잠시 뒤에 반영돼요.':'')+(bad.length?(n?' ':'')+bad.slice(0,3).join(' ')+(bad.length>3?' 외 '+(bad.length-3)+'장':''):''));
}
$('nasRename').onclick=async()=>{ const l=chosen(), me=turn; if(l.length!==1) return; const old=l[0].item.name, n=await question({title:'이름 변경',go:'변경',name:old}); if(n&&n!==old&&me===turn&&box.open) each(l,'이름을 바꾸는 중',RENAMED,p=>nas.rename(p,n)); };
$('nasDelete').onclick=async()=>{ const l=chosen(), me=turn, items=l.map(b=>b.item); if(!l.length) return; const bin=ask(nas.recycle(items)).catch(()=>false);
  if(!await question({title:'사진 '+l.length+'장을 삭제할까요?',text:'NAS에 있는 파일이 지워져요.',names:items.map(p=>p.name),go:'삭제',stop:true})) return;
  const text=await bin?'공유 폴더에 휴지통이 있어요. 휴지통이 켜져 있으면 DSM의 File Station에서 되살릴 수 있어요.':'이 폴더의 휴지통을 확인하지 못했어요. 시놀로지에서 휴지통이 꺼져 있으면 되살릴 수 없어요.';
  if(me!==turn||!box.open||!await question({title:'정말 '+l.length+'장을 삭제할까요?',text,go:'네, 삭제할게요',stop:true,swap:true})||me!==turn||!box.open) return;
  each(l,'지우는 중','삭제했어요',p=>nas.remove(p)); };
// 옮길 폴더를 고르는 동안 사진 목록은 접어 두었다가 그대로 되돌린다
const title=m=>{ mode=m; box.dataset.mode=m; $('nasTitle').textContent=m==='pick'?want.title||'내보낼 시놀로지 폴더':m==='move'?moving.length+'장을 옮길 폴더':'시놀로지'; $('nasPick').textContent=m==='move'?'여기로 이동':want.go||'이 폴더에 저장'; };
function drop(){ if(!stash) return; stash.urls.forEach(u=>URL.revokeObjectURL(u)); stash=null; moving=[]; }
$('nasMove').onclick=async()=>{ const l=chosen(), me=turn; if(!l.length) return; let dir=dest; busy=true; hold();
  try{ dir||=await ask(nas.folderOf(l[0].item)); }catch(e){ if(me!==turn) return; busy=false; hold(); return ['auth','signed-out','cert'].includes(e.nas?.code)?fail(e):note(e.message); }
  if(me!==turn) return; busy=false; hold(); const g=$('nasGrid'); moving=l; stash={top:g.scrollTop,nodes:[...g.children],urls,space,trail,next,msg:$('nasMsg').textContent}; urls=[]; title('move'); go('files',steps(dir),true); };
function unstash(){ const s=stash, g=$('nasGrid'); clear(); turn++; loading=null; stash=null; ({space,trail,next,urls}=s); title('open'); crumbs(); g.replaceChildren(...s.nodes); $('nasMsg').textContent=s.msg; note(); $('nasSel').hidden=false;
  picking=true; box.toggleAttribute('data-sel',true); $('nasSel').textContent='선택 취소'; for(const b of moving) b.setAttribute('aria-pressed',true); tools();
  g.scrollTop=s.top; for(const b of tiles()) if(b.ref.sm&&!b.querySelector('img')) seen.observe(b); watch(); }
$('nasStay').onclick=unstash;
box.oncancel=e=>{ if(locked) return e.preventDefault(); if(busy||!picking&&mode!=='move') return; e.preventDefault(); picking?select(false):unstash(); }; // Esc는 선택이나 이동부터 취소한다
function moveTo(dir){ const l=moving; dest=dir; unstash(); each(l,'옮기는 중',dir+' 폴더로 옮겼어요',p=>nas.move(p,dir)); }

/* 공유 링크 */
const link=$('nasLink'), LOST=['auth','signed-out','cert'], short=l=>[l.count!=null?'사진 '+l.count+'장':'',l.over?'기간이 지났거나 열 수 없는 링크':l.until?l.until.replace(/-0?/g,'. ')+'까지':'계속 열려 있음',l.password?'비밀번호 있음':'비밀번호 없음'].filter(Boolean).join(' · ');
// 집 안에서만 통하는 주소인지
const inside=u=>{ try{ const h=new URL(u).hostname; return !h.includes('.')||h[0]==='['||/\.(local|lan|home)$/.test(h)||/^(10|127|192\.168|169\.254|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(h); }catch{ return false; } };
const INSIDE=' 집 안 네트워크 주소라서 밖에서는 열리지 않을 수 있어요. 밖에서 열리게 하려면 DSM에서 외부 접속(DDNS나 QuickConnect)을 설정해 주세요.';
function copy(text,b){ const t=document.createElement('textarea'); t.value=text; t.readOnly=true; t.style.cssText='position:fixed;opacity:0'; link.append(t); t.select(); const ok=document.execCommand('copy'); t.remove(); b.focus(); const was=b.dataset.was??=b.textContent; b.textContent=ok?'복사했어요':'복사하지 못했어요'; setTimeout(()=>{ b.textContent=was; },1500); }
let linking=0;
function linkView(t,form){ linking++; $('linkTitle').textContent=t; $('linkForm').hidden=$('linkGo').hidden=!form; $('linkGo').disabled=$('linkForm').inert=false; $('linkAll').hidden=true; $('linkMsg').textContent=''; $('linkList').replaceChildren(); $('linkClose').textContent=form?'취소':'닫기'; if(!link.open) link.showModal(); return linking; }
function rows(l){ $('linkList').replaceChildren(...l.map(x=>{ const li=document.createElement('li'), n=document.createElement('b'), p=document.createElement('p'), u=document.createElement('p'), d=document.createElement('div'), add=(t,f)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=t; b.onclick=()=>f(b); d.append(b); return b; };
    n.textContent=x.name; p.textContent=short(x); u.textContent=x.url; add('복사',b=>copy(x.url,b)); if(nas.send) add('보내기',()=>nas.send(x.url).catch(console.error));
    add('공유 끊기',async b=>{ if(!await question({title:'이 링크를 끊을까요?',text:x.name+' 링크를 받은 사람이 더는 열 수 없어요. 사진과 파일은 그대로 있어요.',go:'끊기',stop:true})) return; const me=linking; b.disabled=true;
      try{ await ask(nas.unshare({kind:x.kind,id:x.id})); if(me!==linking) return; li.remove(); $('linkMsg').textContent=x.name+' 링크를 끊었어요.'; $('linkAll').hidden=true; }catch(e){ if(me!==linking) return; b.disabled=false; lost(e); } }).classList.add('danger');
    li.append(n,p,u,d); return li; })); }
// 작업 폴더 목록에서 연 공유 창이면 시놀로지 창이 닫혀 있으므로, 로그인 화면을 보여 주려면 먼저 연다
function lost(e){ if(!e.nas) console.error(e); if(LOST.includes(e.nas?.code)){ link.close(); if(!box.open){ title('open'); note(); box.showModal(); } return fail(e); } $('linkMsg').textContent=e.nas?e.message:'처리하지 못했어요.'; }
$('nasShare').onclick=()=>{ const items=[...chosen(),...folders()].map(b=>b.item); if(items.length) share(items,$('nasCount').textContent.replace(' 선택','')+'을'); };
// what: 무엇을 공유하는지 조사까지 붙여 적은 글, more: 덧붙일 글
function share(items,what,more){ const album=items.filter(i=>!i.ref.path&&!i.folder).length, n=(album?1:0)+items.length-album;
  linkView('공유 링크 만들기',true); $('linkPw').value=''; $('linkDownRow').hidden=!album; $('linkDown').checked=true;
  $('linkWhat').textContent=what+(n===1?' 링크 하나로 만들어요.':' 링크 '+n+'개로 만들어요.')+(album?' 사진은 시놀로지 포토에 앨범으로 묶여요.':'')+(more||(items.length>album?' 폴더와 파일은 내려받을 수 있어요.':''));
  $('linkGo').onclick=async()=>{ const days=+$('linkDays').value, d=new Date(); d.setDate(d.getDate()+days); const until=days?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';
    const me=linking; $('linkGo').disabled=$('linkForm').inert=true; $('linkMsg').textContent='링크를 만드는 중이에요';
    try{ const r=await ask(nas.share(items.map(({name,size,folder,ref})=>({name,size,folder,ref})),{until,password:$('linkPw').value,download:$('linkDown').checked}));
      if(me!==linking) return; linkView(r.links.length?'공유 링크를 만들었어요':'공유 링크를 만들지 못했어요',false); rows(r.links); $('linkAll').hidden=r.links.length<2; $('linkAll').onclick=()=>copy(r.links.map(l=>l.url).join('\n'),$('linkAll'));
      $('linkMsg').textContent=(r.failed.map(f=>f.names[0]+(f.names.length>1?' 외 '+(f.names.length-1)+'장':'')+': '+message(f)).join(' ')+(r.links.some(l=>inside(l.url))?INSIDE:'')).trim(); if(r.links.length) select(false); }
    catch(e){ if(me!==linking) return; $('linkGo').disabled=$('linkForm').inert=false; lost(e); } }; }
$('linkForm').onsubmit=e=>{ e.preventDefault(); if(!$('linkGo').disabled) $('linkGo').click(); };
$('nasShares').onclick=shares;
async function shares(){ const me=linkView('공유 목록',false); $('linkMsg').textContent='불러오는 중이에요';
  try{ const l=await ask(nas.shares()); if(me!==linking) return; rows(l); $('linkMsg').textContent=l.length?'':'지금 열려 있는 공유 링크가 없어요.'; }catch(e){ if(me===linking) lost(e); } }
$('linkClose').onclick=()=>link.close(); link.onclose=()=>{ linking++; };

let onInfo=null, onTidy=null, onDir=null;
async function show(m){ if(box.open) return; info=await ask(nas.info()); title(m); note(); box.showModal(); info.ready?await start():showLogin(); }
const api={
  settings, onDir:f=>{ onDir=f; },
  // 웹 버전: 로그인이 살아 있으면 true. 아니면 로그인 화면으로 막고 false
  async enter(){ info=await ask(nas.info()); let text=''; if(info.ready) try{ spaces=await ask(nas.spaces()); document.documentElement.classList.add('in'); return true; }catch(e){ if(!e.nas) console.error(e); spaces=null; text=e.nas?.code==='signed-out'?'로그인이 끝났어요. 다시 로그인해 주세요.':e.message; }
    title('open'); locked=true; box.showModal(); showLogin(text); return false; },
  open:dir=>{ if(dir) at={space:'files',trail:steps(dir)}; return show('open'); },
  pick:(o={})=>new Promise((ok,no)=>{ want=o; done=ok; show('pick').catch(e=>{ done=null; no(e); }); }),
  info:()=>ask(nas.info()), target:(t,d)=>ask(nas.target(t,d)), read:p=>ask(nas.open(p.ref,p.name)), save:(n,d,to)=>ask(nas.save(n,d,to)),
  move:(p,d)=>ask(nas.move(p,d)), remove:p=>ask(nas.remove(p)), bin:l=>ask(nas.bin(l)), bring:(n,d,to,t)=>ask(nas.bring(n,d,to,t)), question, // web/arrange.js가 쓴다
  scan:d=>ask(nas.scan(d)), thumb:(r,big)=>ask(nas.thumb(r,big)), part:(p,at,n)=>ask(nas.part(p,at,n)), work:(d,a)=>ask(nas.work(d,a)), unwork:d=>ask(nas.unwork(d)),
  notes:d=>ask(nas.notes(d)), noteRead:(d,n)=>ask(nas.noteRead(d,n)), noteWrite:(d,n,t)=>ask(nas.noteWrite(d,n,t)), // web/relay.js가 쓴다
  // 작업 폴더 목록의 우클릭 메뉴: 폴더 하나를 밖으로 공유하는 창과, 열려 있는 링크 목록
  async shareFolder(path,name){ info=await ask(nas.info()); share([{name,folder:true,ref:{path}}],'‘'+name+'’ 폴더를',' 받는 사람은 이 폴더와 그 안의 폴더에 든 사진과 파일을 모두 보고 내려받을 수 있어요.'); },
  async shares(){ info=await ask(nas.info()); return shares(); },
  // 휴대폰의 뒤로 가기: 위 폴더로, 맨 위에서는 닫는다
  back(){ if($('nasAsk').open){ $('nasAsk').close(); return true; } if(link.open){ link.close(); return true; } if(!box.open) return false; if(busy) return true; else if(picking) select(false); else if(mode==='move'&&!trail.length) unstash(); else if(box.dataset.view==='browse'&&trail.length) go(space,trail.slice(0,-1)); else box.close(); return true; },
  onChange:f=>{ onInfo=f; }, onTidy:f=>{ onTidy=f; }
};
return api;
};

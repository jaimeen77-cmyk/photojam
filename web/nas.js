// 시놀로지 화면: 연결 설정, 사진 고르기, 저장 폴더 고르기. 통신은 각 앱(desktop/synology.js, nas-android.js)이 맡는다
self.PhotojamNas=(nas,openPhoto)=>{
const $=id=>document.getElementById(id), box=$('nasBox');
const RAW=/\.(dng|cr2|cr3|crw|nef|nrw|arw|sr2|srf|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const SPACES={mine:'개인 공간',team:'공유 공간',album:'앨범',files:'모든 폴더'};
const AUTH={400:'계정 이름이나 비밀번호가 맞지 않아요.',401:'사용이 중지된 계정이에요.',402:'이 계정에는 접속 권한이 없어요. DSM에서 계정의 응용 프로그램 권한을 확인해 주세요.',403:'2단계 인증 코드를 넣어 주세요.',404:'2단계 인증 코드가 맞지 않아요. 새 코드로 다시 해 주세요.',
  406:'이 계정은 2단계 인증을 먼저 설정해야 해요. DSM에 로그인해서 설정해 주세요.',407:'로그인 실패가 많아 시놀로지가 이 기기의 접속을 차단했어요. DSM의 제어판 > 보안에서 차단을 풀어 주세요.',408:'비밀번호가 만료됐어요. DSM에서 바꿔 주세요.',409:'비밀번호가 만료됐어요. DSM에서 바꿔 주세요.',410:'DSM에 로그인해서 비밀번호를 먼저 바꿔 주세요.',411:'계정이 잠겼어요. 잠시 뒤에 다시 하거나 DSM에서 풀어 주세요.'};
const TEXT={address:'주소를 확인해 주세요. 예: 192.168.0.10',quickconnect:'QuickConnect 주소로는 아직 연결할 수 없어요. 시놀로지의 IP 주소나 DDNS 주소를 넣어 주세요.',network:'시놀로지를 찾지 못했어요. 주소와 포트가 맞는지, 같은 네트워크(휴대폰은 집 Wi-Fi)에 있는지 확인해 주세요.',timeout:'시놀로지가 응답하지 않아요. 전원과 네트워크를 확인해 주세요.',
  'not-https':'이 포트는 https 연결을 받지 않아요. 포트 번호를 확인해 주세요. https는 보통 5001이에요.','use-https':'시놀로지가 https 연결만 받아요. 주소에서 http://를 빼고 다시 해 주세요.',redirect:'다른 주소로 넘어가는 곳이에요. DSM에 접속할 때 쓰는 주소와 포트를 넣어 주세요.','not-synology':'이 주소에서 시놀로지 DSM을 찾지 못했어요. DSM에 접속할 때 쓰는 주소와 포트를 넣어 주세요.',
  'no-photos':'시놀로지에 Synology Photos가 설치되어 있지 않아요.','no-filestation':'이 계정으로는 File Station을 쓸 수 없어요.',cert:'시놀로지의 인증서를 확인해야 해요. 시놀로지 단추를 눌러 다시 연결해 주세요.','signed-out':'시놀로지에 다시 로그인해 주세요.',105:'이 폴더에 대한 권한이 없어요.',160:'이 계정에는 Synology Photos 권한이 없어요.',407:'이 폴더에 쓸 권한이 없어요.',408:'폴더나 파일을 찾지 못했어요. 이름이 바뀌었거나 지워졌을 수 있어요.',414:'같은 이름이 이미 있어요.',415:'시놀로지의 사용 할당량이 가득 찼어요.',416:'시놀로지의 저장 공간이 부족해요.',418:'쓸 수 없는 이름이에요.',419:'쓸 수 없는 이름이에요.',642:'폴더를 찾지 못했어요.',803:'이 폴더를 볼 권한이 없어요.',1100:'폴더를 만들지 못했어요. 같은 이름이 있는지, 쓰기 권한이 있는지 확인해 주세요.','no-dir':'저장할 시놀로지 폴더를 먼저 골라 주세요.'};
const message=e=>e.code==='auth'?AUTH[e.auth]||'로그인하지 못했어요 (오류 '+e.auth+')':TEXT[e.code]||'시놀로지에서 처리하지 못했어요 (오류 '+(e.status||e.code)+')';
class Failed extends Error{ constructor(e){ super(message(e)); this.nas=e; } }
const ask=async p=>{ const r=await p; if(r.error) throw new Failed(r.error); return r.ok; };
let info={}, mode='open', done=null, spaces=null, space='', trail=[], next=null, turn=0, trust='', at=null, back=false, urls=[], loading=false;

/* 연결 설정 */
const lock=on=>{ $('nasGo').disabled=on; $('nasGo').textContent=on?'연결하는 중':!$('nasCert').hidden?'믿고 연결':'연결'; };
function showLogin(text=''){
  turn++; box.dataset.view='login'; trust=''; $('nasCert').hidden=true; $('nasOtpRow').hidden=true; $('nasOtp').value=''; $('nasPw').value='';
  $('nasAddr').value=info.address||''; $('nasId').value=info.account||''; $('nasKeep').checked=info.canKeep; $('nasKeepRow').hidden=!info.canKeep;
  $('nasLoginMsg').textContent=text; lock(false); plain(); (info.address?$('nasPw'):$('nasAddr')).focus();
}
const plain=()=>{ $('nasPlain').hidden=!(/^\s*http:/i.test($('nasAddr').value)||/^[^/]*:5000\/?\s*$/.test($('nasAddr').value)); };
$('nasAddr').oninput=()=>{ trust=''; $('nasCert').hidden=true; lock(false); plain(); };
$('nasLogin').onsubmit=async e=>{
  e.preventDefault(); if($('nasGo').disabled) return; const me=turn; lock(true); $('nasLoginMsg').textContent='';
  try{
    info=await ask(nas.login({address:$('nasAddr').value,account:$('nasId').value.trim(),password:$('nasPw').value,otp:$('nasOtp').value.replace(/\s/g,''),keep:$('nasKeep').checked&&info.canKeep,trust}));
    at=null; $('nasPw').value=$('nasOtp').value=''; if(me===turn&&box.open) await start();
  }catch(x){ if(me!==turn) return; const c=x.nas||{}; if(!x.nas) console.error(x);
    if(c.code==='cert'){ trust=c.fingerprint; $('nasCert').hidden=false; $('nasFp').textContent=c.fingerprint;
      $('nasCertText').textContent=c.changed?'전에 연결했던 시놀로지와 인증서가 달라졌어요. 인증서를 새로 바꾼 적이 없다면 연결하지 마세요.':'이 시놀로지는 공인 인증서가 아니라 직접 만든 인증서를 쓰고 있어요. 집 안의 내 시놀로지가 맞으면 계속 연결해도 돼요.'; }
    else { $('nasCert').hidden=true; $('nasLoginMsg').textContent=x.nas?x.message:'연결하지 못했어요.'; if(c.auth===403||c.auth===404){ $('nasOtpRow').hidden=false; $('nasOtp').value=''; setTimeout(()=>$('nasOtp').focus()); } }
  }
  lock(false);
};
$('nasOut').onclick=async()=>{ spaces=null; at=null; try{ info=await ask(nas.logout()); }catch(e){ console.error(e); } onInfo?.(info); showLogin(); };
document.querySelectorAll('.nasClose').forEach(b=>b.onclick=()=>box.close());
box.onclose=()=>{ turn++; clear(); const d=done; done=null; d?.(null); };

/* 둘러보기 */
const clear=()=>{ seen.disconnect(); more.disconnect(); $('nasGrid').replaceChildren(); urls.forEach(u=>URL.revokeObjectURL(u)); urls=[]; };
const seen=new IntersectionObserver(l=>{ for(const e of l) if(e.isIntersecting){ seen.unobserve(e.target); thumb(e.target); } },{root:$('nasGrid'),rootMargin:'200px'});
const more=new IntersectionObserver(l=>{ if(l.some(e=>e.isIntersecting)) load(); },{root:$('nasGrid'),rootMargin:'400px'});
async function thumb(b){ const me=turn; try{ const d=await ask(nas.thumb(b.ref)); if(me!==turn) return; const u=URL.createObjectURL(new Blob([d])); urls.push(u); const i=new Image(); i.alt=''; i.src=u; await i.decode(); b.querySelector('span').replaceChildren(i); }catch{} }
async function start(){
  box.dataset.view='browse'; box.dataset.mode=mode; $('nasWho').textContent=info.account+' · '+info.address.replace(/^https?:\/\//,'');
  // 저장 폴더는 지난번에 고른 곳에서, 사진 고르기는 지난번에 불러온 곳에서 시작한다
  if(mode==='pick'){ $('nasTabs').replaceChildren(); const p=(info.dir||'').split('/').filter(Boolean); return go('files',p.map((name,i)=>({id:'/'+p.slice(0,i+1).join('/'),name})),true); }
  clear(); const me=++turn; $('nasPath').replaceChildren(); $('nasMsg').textContent='시놀로지에 연결하는 중이에요'; $('nasTabs').replaceChildren();
  try{ spaces??=await ask(nas.spaces()); }catch(e){ if(me===turn) fail(e); return; }
  if(me!==turn) return; if(!spaces.length){ $('nasMsg').textContent='이 계정으로 볼 수 있는 곳이 없어요. DSM에서 Synology Photos와 File Station 권한을 확인해 주세요.'; return; }
  for(const s of spaces){ const b=document.createElement('button'); b.type='button'; b.textContent=SPACES[s]; b.dataset.space=s; b.onclick=()=>go(s,[]); $('nasTabs').append(b); }
  const p=at||info.place; p&&spaces.includes(p.space)?go(p.space,p.trail,true):go(spaces[0],[]);
}
function fail(e){ if(!e.nas) console.error(e); if(['auth','signed-out','cert'].includes(e.nas?.code)){ spaces=null; return showLogin(e.nas.code==='cert'?'시놀로지의 인증서가 바뀌었어요. 비밀번호를 넣고 다시 연결해 주세요.':e.message); } $('nasMsg').textContent=e.nas?e.message:'목록을 불러오지 못했어요.'; }
function go(s,t,remembered=false){
  clear(); turn++; space=s; trail=t; back=remembered&&t.length>0; if(mode==='open') at={space:s,trail:t}; next=0; loading=false;
  document.querySelectorAll('#nasTabs button').forEach(b=>{ b.classList.toggle('on',b.dataset.space===s); b.setAttribute('aria-pressed',b.dataset.space===s); });
  const p=$('nasPath'); p.replaceChildren(); [{name:SPACES[s]},...t].forEach((f,i)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=f.name; b.disabled=i===t.length; b.onclick=()=>go(s,t.slice(0,i)); p.append(b); });
  $('nasPick').disabled=!t.length; $('nasNew').hidden=!t.length; $('nasNewName').value=''; load();
}
async function load(){
  if(next===null||loading) return; loading=true; const me=turn, off=next, id=trail.at(-1)?.id, g=$('nasGrid'); if(!off) $('nasMsg').textContent='불러오는 중이에요';
  try{
    const r=mode==='pick'?{folders:await ask(nas.folders(id)),items:[],next:null}:await ask(nas.browse(space,id,off)); if(me!==turn) return;
    next=r.next; more.disconnect();
    for(const f of r.folders){ const b=document.createElement('button'); b.type='button'; b.className='f'; b.title=f.name; b.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 6.500A1.500 1.500 0 0 1 4.500 5H9l2 2.500h8.500A1.500 1.500 0 0 1 21 9v8.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/></svg>'; const n=document.createElement('b'); n.textContent=f.name; b.append(n); if(f.count!=null) b.append(f.count+'장'); b.onclick=()=>go(space,[...trail,f]); g.append(b); }
    for(const p of r.items){ const b=document.createElement('button'); b.type='button'; b.className='p'; b.ref=p.ref; b.title=p.name+(p.size?' ('+(p.size/1048576).toFixed(1)+'MB)':''); const s=document.createElement('span'), n=document.createElement('b'); n.textContent=p.name; b.append(s,n); if(RAW.test(p.name)){ const r=document.createElement('i'); r.textContent='RAW'; b.append(r); }
      b.onclick=()=>{ nas.place(space,trail).catch(console.error); box.close(); openPhoto(p); }; g.append(b); if(p.ref.sm) seen.observe(b); }
    $('nasMsg').textContent=g.childElementCount||next!==null?'':mode==='pick'?'안에 다른 폴더가 없어요. 이 폴더에 저장할 수 있어요.':'여기에는 사진이 없어요.';
    back=false; loading=false; if(next!==null){ if(r.items.length) more.observe(g.lastElementChild); else load(); }
  }catch(e){ if(me===turn){ loading=false; if(back&&e.nas&&typeof e.nas.code==='number'){ go(space,[]); return; } // 기억한 폴더가 없어졌으면 맨 위에서 시작
     if(off&&!['auth','signed-out'].includes(e.nas?.code)){ next=null; $('nasMsg').textContent='나머지 사진을 불러오지 못했어요. '+e.message; } else fail(e); } }
}
$('nasPick').onclick=()=>{ const d=done, f=trail.at(-1).id; done=null; box.close(); d?.(f); };
$('nasMake').onclick=async()=>{ const n=$('nasNewName').value.trim(), at=trail; if(!n) return $('nasNewName').focus(); $('nasMake').disabled=true;
  try{ const id=await ask(nas.mkdir(at.at(-1).id,n)); if(box.open&&trail===at) go(space,[...at,{id,name:id.split('/').pop()}]); }catch(e){ if(!e.nas) console.error(e); $('nasMsg').textContent=e.message; } $('nasMake').disabled=false; };
$('nasNewName').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); $('nasMake').click(); } };

let onInfo=null;
async function show(m){ if(box.open) return; mode=m; info=await ask(nas.info()); box.dataset.mode=m; $('nasTitle').textContent=m==='pick'?'저장할 시놀로지 폴더':'시놀로지'; box.showModal(); info.ready?await start():showLogin(); }
return {
  open:()=>show('open'),
  pick:()=>new Promise((ok,no)=>{ done=ok; show('pick').catch(e=>{ done=null; no(e); }); }),
  info:()=>ask(nas.info()), target:(t,d)=>ask(nas.target(t,d)), read:p=>ask(nas.open(p.ref,p.name)), save:(n,d)=>ask(nas.save(n,d)),
  // 휴대폰의 뒤로 가기: 위 폴더로, 맨 위에서는 닫는다
  back(){ if(!box.open) return false; if(box.dataset.view==='browse'&&trail.length) go(space,trail.slice(0,-1)); else box.close(); return true; },
  onChange:f=>{ onInfo=f; }
};
};

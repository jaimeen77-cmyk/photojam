// 사진 목록의 검색 조건: 이름, 별점, 카메라, 렌즈, 35mm 환산 초점거리, ISO, 플래시, 날짜, 파일 형식.
// 한 조건 안에서 고른 것끼리는 "또는", 조건끼리는 "그리고"로 묶는다. 다른 파일도 add로 조건을 더할 수 있다
self.PhotojamSearch=({info,changed})=>{
const $=id=>document.getElementById(id), NONE='정보 없음';
const band=(l,unit)=>{ const out=l.map((a,i)=>[a,l[i+1]??Infinity]); out.names=out.map(([a,b],i)=>!i?l[1]+unit+' 미만':b===Infinity?a+unit+' 이상':a+'–'+(b-1)+unit); return out; }, inBand=(b,v)=>v>0?b.names[b.findIndex(([a,z])=>v>=a&&v<z)]:null;
const MM=band([0,24,35,50,85,135,200,400],'mm'), ISO=band([0,200,400,800,1600,3200,6400,12800,25600],'');
const month=d=>+d.slice(0,4)+'년 '+ +d.slice(5,7)+'월';
// of: 고르는 값, raw: 직접 넣은 범위와 견줄 값, file: 촬영 정보를 읽지 않아도 아는 조건
const FACETS=[{id:'cam',name:'카메라',of:(p,m)=>m.cam},{id:'lens',name:'렌즈',of:(p,m)=>m.lens},
  {id:'mm',name:'35mm 환산',of:(p,m)=>inBand(MM,m.mm35),order:MM.names,raw:(p,m)=>m.mm35,unit:'mm'},{id:'iso',name:'ISO',of:(p,m)=>inBand(ISO,m.iso),order:ISO.names,raw:(p,m)=>m.iso,unit:''},
  {id:'flash',name:'플래시',of:(p,m)=>({true:'사용함',false:'사용 안 함'})[PhotojamInfo.fired(m)],order:['사용함','사용 안 함']},
  {id:'date',name:'날짜',of:p=>month(info.day(p)),raw:p=>info.day(p).slice(0,10),date:true},{id:'ext',name:'파일 형식',of:p=>PhotojamInfo.kind(p.name),file:true}];
const picked=Object.fromEntries(FACETS.map(f=>[f.id,new Set()])), range={}, more=[]; let words='', star=0, now=null, photos=[];
const on=f=>f.el?f.on():picked[f.id].size>0||!!range[f.id];
function pass(f,p){
  if(f.el) return f.test(p); if(!on(f)) return true; let m=info.get(p); if(m===undefined&&!f.file) return false; m??={};
  if(picked[f.id].size) return picked[f.id].has(f.of(p,m)??NONE); const v=f.raw(p,m), [a,b]=range[f.id]; return v!==undefined&&(!a||v>=a)&&(!b||v<=b); }
const all=()=>[...FACETS,...more];
function basic(p){ if(star&&info.stars(p)<star) return false; if(!words) return true; const m=info.get(p), t=(p.name+' '+(m?.cam||'')+' '+(m?.lens||'')).toLowerCase(); return words.split(/\s+/).every(w=>t.includes(w)); }
const test=p=>basic(p)&&all().every(f=>pass(f,p)), active=()=>!!words||star>0||all().some(on);

/* 화면 */
const button=(k,text,go)=>{ const b=document.createElement('button'); b.type='button'; b.dataset.k=k; b.textContent=text; b.onclick=()=>{ held=false; go(); }; return b; };
let held=false; $('find').addEventListener('pointerdown',()=>{ held=true; }); for(const e of ['pointerup','pointercancel']) addEventListener(e,()=>{ if(held) setTimeout(()=>{ held=false; }); },true); // 누르는 동안 단추를 갈아 끼우지 않는다
function label(f){ if(!on(f)) return f.name; if(f.el) return f.name+': '+f.text(); const r=range[f.id], s=[...picked[f.id]]; return f.name+': '+(r?(r[0]||'')+'~'+(r[1]||'')+(f.unit||''):s[0]+(s.length>1?' 외 '+(s.length-1):'')); }
function options(f){ const others=all().filter(x=>x!==f), n=new Map([...picked[f.id]].map(v=>[v,0])); for(const p of photos){ const m=info.get(p); if(m===undefined&&!f.file||!basic(p)||!others.every(x=>pass(x,p))) continue; const v=f.of(p,m||{})??NONE; n.set(v,(n.get(v)||0)+1); }
  const at=v=>v===NONE?1e9:f.order?f.order.indexOf(v):0, num=v=>v.match(/\d+/g).reduce((a,x)=>a*100+ +x,0);
  return [...n].sort(([a,x],[b,y])=>at(a)-at(b)||(f.date?num(b)-num(a):y-x||a.localeCompare(b))); }
function field(f,i){ const e=document.createElement('input'), r=range[f.id]; e.type=f.date?'date':'number'; if(!f.date){ e.min=0; e.inputMode='numeric'; e.placeholder=i?'최대':'최소'; } e.dataset.k=f.id+'#'+i; e.value=r?.[i]||''; e.setAttribute('aria-label',f.name+(i?' 끝':' 시작'));
  e.onchange=()=>{ const v=[...$('findOpts').querySelectorAll('input')].map(x=>f.date?x.value:+x.value||0); if(v[0]||v[1]) range[f.id]=v; else delete range[f.id]; picked[f.id].clear(); changed(); }; return e; }
function draw(list){
  if(list) photos=list; if(held) return; const box=$('find'), focus=box.contains(document.activeElement)?document.activeElement:null, key=focus?.dataset.k;
  $('findBtn').classList.toggle('has',active()); $('findClear').hidden=!active(); if(box.hidden) return;
  $('findKinds').replaceChildren(...all().map(f=>{ const b=button('f:'+f.id,label(f),()=>{ now=now===f?null:f; $('findOpts').scrollTop=0; draw(); }); b.classList.toggle('on',on(f)); b.setAttribute('aria-expanded',now===f); return b; }));
  for(const b of $('findStars').children){ const v=+b.dataset.v; b.classList.toggle('on',v<=star); b.setAttribute('aria-pressed',v===star); }
  $('findOpts').hidden=!now; if(!now||focus?.matches('#findOpts input')){} // 값을 적는 동안에는 그대로 둔다
  else if(now.el){ if(now.el.parentNode!==$('findOpts')) $('findOpts').replaceChildren(now.el); }
  else { const f=now, l=options(f), pills=l.map(([v,n])=>{ const b=button('o:'+v,v,()=>{ picked[f.id].has(v)?picked[f.id].delete(v):picked[f.id].add(v); delete range[f.id]; changed(); }), c=document.createElement('small'); c.textContent=n.toLocaleString(); b.append(c); const me=picked[f.id].has(v); b.classList.toggle('on',me); b.setAttribute('aria-pressed',me); return b; });
    const out=[]; if(f.raw){ const r=document.createElement('div'); r.className='range'; r.append(field(f,0),'~',field(f,1),f.unit||''); out.push(r); } if(!l.length){ const e=document.createElement('p'); e.className='hint'; e.textContent=info.left()?'촬영 정보를 읽는 중이에요. 읽는 대로 여기에 나와요.':'고를 것이 없어요.'; out.push(e); }
    $('findOpts').replaceChildren(...out,...pills); }
  if(key&&!focus.isConnected) [...box.querySelectorAll('[data-k]')].find(b=>b.dataset.k===key)?.focus({preventScroll:true});
}
function clear(){ held=false; words=$('findText').value=''; star=0; for(const s of Object.values(picked)) s.clear(); for(const k in range) delete range[k]; for(const f of more) f.clear(); $('findOpts').replaceChildren(); changed(); }
let typing=0; $('findText').oninput=()=>{ clearTimeout(typing); typing=setTimeout(()=>{ words=$('findText').value.trim().toLowerCase(); changed(); },200); };
for(let i=1;i<=5;i++){ const b=button('s:'+i,'★',()=>{ star=star===i?0:i; changed(); }); b.dataset.v=i; b.title=b.ariaLabel='별 '+i+'개 이상'; $('findStars').append(b); }
$('findClear').onclick=clear;
return { test, active, draw, clear, add(f){ more.push(f); draw(); } };
};

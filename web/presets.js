// 사전 설정과 보정 복사의 화면. 보정값을 바꾸는 일은 app.js가 준 함수로 한다.
// 사전 설정: {id, name, group, v: 정하는 값만, masks, up, wb, note}. 이 기기에만 저장한다.
{
const $=id=>document.getElementById(id), uid=()=>Math.random().toString(36).slice(2,10), byName=(a,b)=>a.localeCompare(b,'ko',{numeric:true});
const strip=l=>PhotojamMasks.copy(l).map(({pre,...m})=>({...m,parts:m.parts.map(({data,...p})=>p)})); // AI가 고른 자리는 사진마다 다시 찾는다

// app: {loaded, P, parts: [[이름, 표시, 값들, 처음에 켤지]], apply(값, 붙이기인지), store, say, tile(단추 만들기), drawn}
self.PhotojamPresets=app=>{
  let list=[], cur=null, clip=null, mode='', asking=false; const mine=$('mine');
  const save=()=>app.store.put('presets',list);
  const find=id=>list.find(p=>p.id===id);
  function render(){
    const groups=new Map(); for(const p of list){ if(!groups.has(p.group)) groups.set(p.group,[]); groups.get(p.group).push(p); }
    mine.replaceChildren(...[...groups].sort((a,b)=>byName(a[0],b[0])).flatMap(([g,l])=>{ const h=document.createElement('h3'), d=document.createElement('div'); h.textContent=g; d.className='presets';
      for(const p of l.sort((a,b)=>byName(a.name,b.name))){ const b=document.createElement('button'); b.type='button'; b.title=p.name; b.dataset.id=p.id; b.append(document.createElement('canvas'),p.name); b.onclick=()=>use(p); d.append(b); } return [h,d]; }));
    info(); app.drawn(); }
  function info(){ const p=find(cur); $('presetInfo').hidden=!p; if(!p) return; asking=false; $('presetName').textContent=p.name; $('presetNote').textContent=(n=>{ $('presetNote').hidden=!n.length; return n.length?'라이트룸과 다를 수 있는 것: '+n.join(', '):''; })((p.note||[]).filter(t=>!t.startsWith('카메라 프로필 ‘'))); // 0.6.9에서 불러온 것에 남아 있는 안내
    $('presetDel').textContent='삭제'; }
  async function use(p){ if(!app.loaded()) return; if(await app.apply(p,false)){ cur=p.id; info(); app.mark(); } }
  // 라이트룸 사전 설정 파일들을 읽어 들인다. 같은 것을 다시 넣으면 바꿔 넣는다
  async function load(files){
    const bad=[], got=[]; for(const f of files){ try{ if(f.size>4e6) throw new Error('too-large'); got.push(await PhotoXmp(await f.text(),f.name)); }catch(e){ console.warn(f.name,e); bad.push(f.name); } }
    if(got.length){ const ids=new Set(got.map(p=>p.id)); list=[...list.filter(p=>!ids.has(p.id)),...new Map(got.map(p=>[p.id,app.fit(p)])).values()]; if(ids.has(cur)) cur=null; save(); render(); }
    const part=got.filter(p=>p.note.length).length;
    const text=(got.length?'사전 설정 '+got.length+'개를 불러왔어요.'+(part?' 그중 '+part+'개는 라이트룸과 조금 다를 수 있어요. 고르면 무엇이 다른지 보여요.':''):'')+(bad.length?' 사전 설정으로 읽을 수 없는 파일: '+bad.slice(0,3).join(', ')+(bad.length>3?' 외 '+(bad.length-3)+'개':''):''); app.say(text,bad.length||part?9000:4000); return {got,text}; }

  /* 무엇을 담을지 고르는 창: copy 보정 복사, save 새 사전 설정, edit 이름 바꾸기 */
  const boxes=$('partList'), picked=()=>app.parts.filter(([k])=>$('part_'+k).checked);
  for(const [k,label] of app.parts){ const l=document.createElement('label'); l.className='check'; l.innerHTML=`<input id="part_${k}" type="checkbox">`; l.append(label); boxes.append(l); }
  const remember=()=>{ try{ localStorage.setItem('photojam-parts-'+mode,picked().map(p=>p[0]).join()); }catch{} };
  function open(m){ if(!app.loaded()&&m!=='edit') return; mode=m; const p=find(cur); let was=null; try{ was=localStorage.getItem('photojam-parts-'+m); }catch{}
    for(const [k,,,on] of app.parts) $('part_'+k).checked=was===null?on:was.split(',').includes(k);
    $('partTitle').textContent={copy:'보정 복사',save:'사전 설정으로 저장',edit:'사전 설정 이름 바꾸기'}[m]; $('partGo').textContent=m==='copy'?'복사':'저장'; $('partNames').hidden=m==='copy'; $('partWhat').hidden=m==='edit'; $('partMsg').textContent='';
    $('newName').value=m==='edit'?p.name:''; $('newGroup').value=m==='edit'?p.group:'내 사전 설정'; $('groupList').replaceChildren(...[...new Set(['내 사전 설정',...list.map(p=>p.group)])].map(g=>{ const o=document.createElement('option'); o.value=g; return o; }));
    $('partBox').showModal(); if(m!=='copy') $('newName').focus(); }
  // 고른 항목의 지금 값
  function take(P=app.P(),ks=picked().map(p=>p[0])){ const l=app.parts.filter(p=>ks.includes(p[0])), v=Object.fromEntries(l.flatMap(p=>p[2]).filter(k=>k!=='masks').map(k=>[k,structuredClone(P[k])])); return {v,masks:l.some(p=>p[0]==='mask')?strip(P.masks):null}; }
  $('partAll').onclick=()=>{ const on=picked().length<app.parts.length; for(const [k] of app.parts) $('part_'+k).checked=on; };
  $('partForm').onsubmit=e=>{ e.preventDefault(); const no=t=>{ $('partMsg').textContent=t; }, name=$('newName').value.trim(), group=$('newGroup').value.trim()||'내 사전 설정';
    if(mode!=='edit'&&!picked().length) return no('담을 항목을 하나 이상 골라 주세요.'); if(mode!=='copy'&&!name) return no('이름을 적어 주세요.');
    if(mode!=='copy'&&list.some(p=>p.name===name&&p.group===group&&(mode==='save'||p.id!==cur))) return no('이 묶음에 같은 이름이 있어요. 다른 이름을 적어 주세요.');
    if(mode==='copy'){ remember(); clip={...take(),from:app.name()}; app.store.put('clip',{...clip}); clip.fresh=true; sync(); app.say(document.body.classList.contains('filmOn')?'보정을 복사했어요. 아래 사진 띠에서 선택을 눌러 여러 장에 붙여넣거나, 다른 사진을 열고 붙여넣기를 누르세요.':'보정을 복사했어요. 다른 사진을 열고 붙여넣기를 누르세요.',6000); }
    else if(mode==='save'){ remember(); const t=take(), p={id:uid(),name,group,...t,masks:t.masks||[],note:[]}; list=[...list,p]; cur=p.id; save(); render(); app.say('‘'+name+'’ 사전 설정을 저장했어요.',4000); }
    else { Object.assign(find(cur),{name,group}); save(); render(); }
    $('partBox').close(); };
  $('partNo').onclick=()=>$('partBox').close();
  $('copyBtn').onclick=()=>open('copy'); $('presetSave').onclick=()=>open('save'); $('presetEdit').onclick=()=>open('edit');
  const paste=async()=>{ if(!clip||!app.loaded()) return; if(await app.apply({...clip,masks:clip.masks},true)){ cur=null; info(); app.mark(); } };
  $('pasteBtn').onclick=paste;
  $('presetLoad').onclick=()=>$('xmpFile').click(); $('xmpFile').onchange=async e=>{ const l=[...e.target.files]; e.target.value=''; if(l.length) await load(l); };
  if(/Android/i.test(navigator.userAgent)) $('xmpFile').accept='*/*'; // 안드로이드 파일 선택기는 .xmp를 몰라서 흐리게 막는다
  $('presetDel').onclick=()=>{ if(!asking){ asking=true; $('presetDel').textContent='정말 삭제'; return; } list=list.filter(p=>p.id!==cur); cur=null; save(); render(); };
  const sync=()=>{ $('pasteBtn').disabled=!clip||!app.loaded(); };
  const ready=Promise.all([app.store.get('presets'),app.store.get('clip')]).then(([l,c])=>{ list=l||[]; clip=c||null; sync(); render(); });
  // 복사한 보정에서 고른 묶음만 남긴다
  const cut=({v,masks},ks)=>{ const keys=new Set(app.parts.filter(p=>ks.includes(p[0])).flatMap(p=>p[2])); return {v:Object.fromEntries(Object.entries(v).filter(([k])=>keys.has(k))),masks:ks.includes('mask')?masks:null}; };
  // 설정의 RAW 기본 프리셋(settings.js)에서 고를 것들과, id로 찾기
  const all=async()=>{ await ready; return [...app.basic,...[...list].sort((a,b)=>byName(a.group,b.group)||byName(a.name,b.name))]; };
  return { all, at:async id=>id?(await all()).find(p=>p.id===id)||null:null, take, cut, get clip(){ return clip; }, load, paste, copy:()=>open('copy'), sync, opened(id=null){ cur=find(id)?id:null; info(); sync(); }, get cur(){ return find(cur); }, tiles:()=>[...mine.querySelectorAll('button')].map(b=>[b,find(b.dataset.id)]) };
};
}

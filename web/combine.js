// 고른 사진 여러 장을 한 장으로 합치기: 초점 합성과 파노라마. 계산은 combine-worker.js가 맡고, 여기서는 사진을 건네고 결과를 받는다. 사진은 기기 밖으로 나가지 않는다
//   const c=PhotoCombine('stack'|'pano', 사진 수, async (번호, 긴 변)=>캔버스나 ImageBitmap, {phone, step(글,0~1)});
//   await c.preview(설정) → {view:ImageData, note}, await c.make(설정) → {done:Blob, w, h, note}, c.stop()
self.PhotoCombine=(kind,n,frame,{phone=false,step}={})=>{
  const w=new Worker('combine-worker.js'), mem=navigator.deviceMemory||(phone?4:8); let wait=null, dead=null, line=Promise.resolve();
  const end=e=>{ dead??=e; w.terminate(); const q=wait; wait=null; q?.no(e); };
  const give=async(i,edge)=>{ let c=null; try{ c=await frame(i,edge); if(dead) return; const b=c instanceof ImageBitmap?c:await createImageBitmap(c); w.postMessage({frame:i,bitmap:b},[b]); }catch(e){ if(!dead){ console.error(e); w.postMessage({frame:i,error:e.message||'frame',say:!!(e.say||e.nas)}); } } finally{ if(c&&!(c instanceof ImageBitmap)) c.width=c.height=0; } }; // 다 쓴 큰 캔버스는 바로 비운다
  w.onmessage=({data:d})=>{ if(d.need!==undefined) return give(d.need,d.edge); if(d.step) return step?.(...d.step); const q=wait; wait=null; d.error?q?.no(Object.assign(new Error(d.error),{say:d.say})):q?.ok(d); };
  w.onerror=e=>end(new Error(e.message||'combine-worker'));
  const send=m=>new Promise((ok,no)=>{ if(dead) return no(dead); wait={ok,no}; w.postMessage(m); }), run=m=>{ const r=line.then(()=>send(m)); line=r.catch(()=>{}); return r; };
  const ready=run({start:{kind,n,phone,mem}}); ready.catch(end); // 시작하지 못했으면 다음에 부르는 것도 같은 까닭으로 끝난다
  return { preview:o=>ready.then(()=>run({preview:o})), make:o=>ready.then(()=>run({make:o})), stop:()=>end(new DOMException('취소','AbortError')), get dead(){ return !!dead; } };
};
// 만들기 화면(make.js)에 두 가지를 넣는다. 미리보기에서 맞춰 본 결과는 그대로 만들 때도 쓴다
self.PhotoCombineKinds=(make,{phone=false}={})=>{
  let now=null, idle=0; // now: {id, c, live, say}. 지금 고른 사진들로 하고 있는 계산
  const drop=()=>{ clearTimeout(idle); now?.c.stop(); now=null; };
  const gone=()=>{ throw new DOMException('취소','AbortError'); };
  function get(kind,list,how){ const id=kind+'|'+list.map(p=>p.key).join('|'); if(now?.id!==id||now.c.dead){ drop(); const me=now={id};
      me.c=PhotoCombine(kind,list.length,async(i,edge)=>{ if(!me.live()) await new Promise(r=>setTimeout(r,50)); if(!me.live()){ if(now===me) drop(); gone(); } return me.frame(list[i],edge); },{phone,step:(t,p)=>{ if(me.live()) me.say(t,p); }}); }
    clearTimeout(idle); return Object.assign(now,how); }
  const rest=()=>{ clearTimeout(idle); idle=setTimeout(drop,60e3); }; // 1분 동안 안 쓰면 메모리를 비운다
  const read=(k,d)=>{ try{ return {...d,...JSON.parse(localStorage.getItem('photojam-'+k))}; }catch{ return {...d}; } }, keep=(k,o)=>{ try{ localStorage.setItem('photojam-'+k,JSON.stringify(o)); }catch{} };
  const pick=(host,label,o,key,list,done)=>{ const l=document.createElement('label'), t=document.createElement('span'), s=document.createElement('select'); l.className='mkRow'; t.textContent=label; s.append(...list.map(([v,n])=>new Option(n,v))); s.value=o[key]; s.onchange=()=>{ o[key]=s.value; done(); }; l.append(t,s); host.append(l); };
  const slide=(host,label,o,key,done)=>{ const l=document.createElement('label'), t=document.createElement('span'), r=document.createElement('input'), n=document.createElement('output'); l.className='mkRow'; t.textContent=label; r.type='range'; r.min=0; r.max=100; n.value=r.value=o[key]; r.oninput=()=>{ n.value=r.value; }; r.onchange=()=>{ o[key]=+r.value; done(); }; l.append(t,r,n); host.append(l); };
  const add=(kind,name,most,hint,o,fields)=>make.add({ id:kind, name, min:2, hint,
    settings(host,changed){ const done=()=>{ keep(kind,o); changed(); }; fields(host,done); },
    async preview(list,{canvas,live,say,frame}){ if(list.length>most) throw Object.assign(new Error('한 번에 '+most+'장까지 합칠 수 있어요.'),{say:true}); const s=get(kind,list,{live,say,frame});
      const {view,note}=await s.c.preview({...o}); rest(); if(!live()) return; canvas.width=view.width; canvas.height=view.height; canvas.getContext('2d').putImageData(view,0,0); say(note); return {note}; },
    async make(list,{progress,live,frame}){ if(list.length>most) throw Object.assign(new Error('한 번에 '+most+'장까지 합칠 수 있어요.'),{say:true}); const s=get(kind,list,{live,say:progress,frame}), poll=setInterval(()=>{ if(!live()&&now===s) drop(); },200); // 취소하면 하던 계산을 바로 멈춘다
      try{ const r=await s.c.make({...o}); return {blob:r.done,name:list[0].name.replace(/\.[^.]+$/,'')+'_'+name.replace(' ','')+'.jpg',note:[r.w+'×'+r.h,r.note].filter(Boolean).join('. ')}; } finally{ clearInterval(poll); rest(); } } });
  const st=read('stack',{soft:25}), pa=read('pano',{edge:'cut',shape:'auto'});
  add('stack','초점 합성',phone?30:100,'같은 자리에서 초점만 옮겨 가며 찍은 사진을 앞에서 뒤까지 또렷한 한 장으로 합쳐요. 삼각대로 찍은 사진이 가장 잘 돼요.',st,(h,done)=>slide(h,'경계 부드럽게',st,'soft',done));
  add('pano','파노라마',phone?15:40,'옆 사진과 30%쯤 겹치게 돌아가며 찍은 사진을 넓게 이어요. 순서와 방향은 알아서 찾아요.',pa,(h,done)=>{ pick(h,'가장자리',pa,'edge',[['cut','반듯하게 잘라내기'],['keep','그대로 두기 (빈 곳은 흰색)']],done); pick(h,'모양',pa,'shape',[['auto','자동'],['flat','평평하게'],['round','둥글게']],done); });
};

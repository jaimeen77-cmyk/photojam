// 고른 사진 여러 장을 한 장으로 합치기: 초점 합성, HDR, 파노라마. 계산은 combine-worker.js가 맡고, 여기서는 사진을 건네고 결과를 받는다. 사진은 기기 밖으로 나가지 않는다
//   const c=PhotoCombine('stack'|'hdr'|'pano', 사진 수, async (번호, 긴 변, 나중에 받을 긴 변)=>캔버스나 ImageBitmap, {phone, step(글,0~1)});
//   await c.preview(설정) → {view:ImageData, note}, await c.make(설정) → {done:Blob, w, h, note}, c.stop()
self.PhotoCombine=(kind,n,frame,{phone=false,step}={})=>{
  const w=new Worker('combine-worker.js'), mem=navigator.deviceMemory||(phone?4:8); let wait=null, dead=null, line=Promise.resolve();
  const end=e=>{ dead??=e; w.terminate(); const q=wait; wait=null; q?.no(e); };
  const give=async(i,edge,like)=>{ let c=null; try{ c=await frame(i,edge,like); if(dead) return; const b=c instanceof ImageBitmap?c:await createImageBitmap(c); w.postMessage({frame:i,bitmap:b},[b]); }catch(e){ if(!dead){ console.error(e.cause||e); w.postMessage({frame:i,error:e.message||'frame',say:!!(e.say||e.nas)}); } } finally{ if(c&&!(c instanceof ImageBitmap)) c.width=c.height=0; } }; // 다 쓴 큰 캔버스는 바로 비운다
  w.onmessage=({data:d})=>{ if(d.need!==undefined) return give(d.need,d.edge,d.like); if(d.step) return step?.(...d.step); const q=wait; wait=null; d.error?q?.no(Object.assign(new Error(d.error),{say:d.say})):q?.ok(d); };
  w.onerror=e=>end(new Error(e.message||'combine-worker'));
  const send=m=>new Promise((ok,no)=>{ if(dead) return no(dead); wait={ok,no}; w.postMessage(m); }), run=m=>{ const r=line.then(()=>send(m)); line=r.catch(()=>{}); return r; };
  const ready=run({start:{kind,n,phone,mem}}); ready.catch(end); // 시작하지 못했으면 다음에 부르는 것도 같은 까닭으로 끝난다
  return { preview:o=>ready.then(()=>run({preview:o})), make:o=>ready.then(()=>run({make:o})), stop:()=>end(new DOMException('취소','AbortError')), get dead(){ return !!dead; } };
};
// 만들기 화면(make.js)에 세 가지를 넣는다. 미리보기에서 맞춰 본 것은 만들 때도 그대로 쓴다
self.PhotoCombineKinds=(make,{phone=false}={})=>{
  const {choice,range}=PhotojamMake, wait=ms=>new Promise(r=>setTimeout(r,ms)); let now=null, idle=0; // now: {id, c, live, say, frame, line}. 지금 고른 사진들로 하고 있는 계산
  const drop=()=>{ clearTimeout(idle); now?.c.stop(); now=null; };
  // 만들다가 멈췄으면(making) 그 계산은 곧 끝나므로 이어 쓰지 않고 새로 시작한다
  // 설정을 바꾸면 live가 잠깐 거짓이 되었다가 새것으로 바뀐다. 조금 기다려도 그대로면 창을 닫았거나 멈춘 것이다
  function get(kind,list,how){ if(now?.making&&!now.making()) drop(); const id=kind+'|'+list.map(p=>p.key).join('|'); if(now?.id!==id||now.c.dead){ drop(); const me=now={id,line:Promise.resolve()};
      me.c=PhotoCombine(kind,list.length,async(i,edge,like)=>{ for(let k=0;k<10&&!me.live();k++) await wait(50); if(!me.live()){ if(now===me) drop(); throw new DOMException('취소','AbortError'); }
        try{ return await me.frame(list[i],edge,like); }catch(e){ throw e.nas||e.say?e:Object.assign(new Error(list[i].name+' 사진을 열지 못했어요. 이 사진을 빼고 다시 해 주세요.'),{say:true,cause:e}); } },{phone,step:(t,p)=>{ if(me.live()) me.say(t,p); }}); }
    clearTimeout(idle); return Object.assign(now,how); }
  const rest=s=>{ if(now!==s) return; clearTimeout(idle); idle=setTimeout(drop,60e3); }; // 1분 동안 안 쓰면 메모리를 비운다
  const read=(k,o)=>{ try{ return {...o,...JSON.parse(localStorage.getItem(k))}; }catch{ return o; } }, keep=(k,o)=>{ try{ localStorage.setItem(k,JSON.stringify(o)); }catch{} };
  const add=(id,name,most,hint,sample,o,fields)=>{ const many=l=>l.length>most?'한 번에 '+most+'장까지 합칠 수 있어요. 사진을 빼 주세요.':''; make.add({ id, name, min:2, hint, sample,
    settings(host,changed){ fields(host,k=>v=>{ o[k]=v; keep('photojam-'+id,o); changed(); }); },
    async preview(list,{canvas,live,say,show,frame}){ if(many(list)) throw Object.assign(new Error(many(list)),{say:true}); const s=get(id,list,{live,say,frame});
      const r=s.line.then(()=>live()?s.c.preview({...o}):null); s.line=r.catch(()=>{}); // 막대를 끄는 동안 밀린 것은 건너뛴다
      try{ const d=await r; if(!d||!live()) return; canvas.width=d.view.width; canvas.height=d.view.height; canvas.getContext('2d').putImageData(d.view,0,0); show(); say(d.note); } finally{ rest(s); } },
    async make(list,{progress,live,frame}){ if(many(list)) throw Object.assign(new Error(many(list)),{say:true}); const s=get(id,list,{live,say:progress,frame}), poll=(s.making=live,setInterval(()=>{ if(!live()&&now===s) drop(); },200)); // 멈추면 하던 계산을 바로 끝낸다
      try{ const r=await s.c.make({...o}); return {blob:r.done,name:list[0].name.replace(/\.[^.]+$/,'')+'_'+name.replace(' ','')+'.jpg',note:[r.w+'×'+r.h+' 크기예요.',r.note].filter(Boolean).join(' ')}; } finally{ clearInterval(poll); s.making=null; rest(s); } } }); };
  // 예시 그림. 같은 풍경(산과 해, 앞의 꽃)을 창마다 다르게 보여 준다
  // 시놀로지 웹 버전은 <base>가 있어 use의 #주소가 브라우저마다 다르게 풀릴 수 있다. 그래서 그림을 그대로 되풀이해 넣는다
  const back='<rect width="300" height="100" fill="#8ec5e8"/><circle cx="222" cy="24" r="12" fill="#ffe08a"/><path d="M0 74 48 30 84 62 132 16 190 70 236 40 300 78V100H0Z" fill="#54788f"/><path d="M0 84Q75 66 150 82T300 80V100H0Z" fill="#5f9a5a"/>', far='<g transform="translate(-90)">'+back+'</g>', blur=s=>'<g filter="url(#mkBlur)">'+s+'</g>';
  const flower='<path d="M50 100V54" stroke="#2f6b34" stroke-width="5"/><g fill="#ff6f91"><circle cx="50" cy="32" r="11"/><circle cx="34" cy="44" r="11"/><circle cx="66" cy="44" r="11"/><circle cx="40" cy="61" r="11"/><circle cx="60" cy="61" r="11"/></g><circle cx="50" cy="48" r="9" fill="#ffd54a"/>';
  const SVG=(h,body)=>'<svg viewBox="0 0 440 '+h+'" role="img" aria-label="예시 그림"><defs><filter id="mkBlur"><feGaussianBlur stdDeviation="4"/></filter></defs>'+body+'</svg>', arrow=(x,y)=>'<path d="M'+x+' '+y+'h16m-7-7 7 7-7 7" fill="none" stroke="#fff" stroke-width="3"/>';
  const pane=(x,y,w,h,view,body)=>'<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" viewBox="'+view+'">'+body+'</svg><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="#fff" stroke-width="2"/>';
  const PANO={ svg:SVG(84,[0,1,2].map(i=>pane(2+i*47,8+i%2*8,68,60,i*93+' 0 113 100',back)).join('')+arrow(178,42)+pane(212,8,226,68,'0 0 300 90',back)), text:'옆 사진과 조금씩 겹치게 돌아가며 찍은 사진을 넓은 한 장으로 이어요.' };
  const STACK={ svg:SVG(104,pane(2,2,120,100,'-10 0 120 100',blur(far)+flower)+pane(134,2,120,100,'-10 0 120 100',far+blur(flower))+arrow(270,52)+pane(302,2,120,100,'-10 0 120 100',far+flower)), text:'같은 자리에서 앞에 맞춘 사진과 뒤에 맞춘 사진을 모두 또렷한 한 장으로 합쳐요.' };
  // 같은 풍경을 어둡게, 밝게 덮어 노출이 다른 사진처럼 보인다
  const shade=(c,o,y,h)=>'<rect x="0" y="'+y+'" width="300" height="'+h+'" fill="'+c+'" opacity="'+o+'"/>', HDR={ svg:SVG(84,pane(33,8,105,68,'92 0 155 100',back+shade('#0a1018',.35,0,58)+shade('#0a1018',.85,58,42))+pane(148,8,105,68,'92 0 155 100',back+shade('#fff',.88,0,66))+arrow(269,42)+pane(301,8,105,68,'92 0 155 100',back)), text:'하늘에 맞춰 어둡게 찍은 사진과 그늘에 맞춰 밝게 찍은 사진을 둘 다 잘 보이는 한 장으로 합쳐요.' };
  const S=read('photojam-stack',{soft:25}), R=read('photojam-hdr',{power:100,ghost:'fix'}), N=read('photojam-pano',{edge:'cut',shape:'auto'});
  add('stack','초점 합성',phone?30:100,'같은 자리에서 초점만 옮겨 가며 찍은 사진을 앞에서 뒤까지 또렷한 한 장으로 합쳐요. 삼각대로 찍은 사진이 가장 잘 돼요.',STACK,S,(h,set)=>range(h,'경계 부드럽게',{min:0,max:100,value:S.soft,zero:25},set('soft')));
  add('hdr','HDR',9,'같은 자리에서 밝기만 다르게 찍은 사진(노출 브라케팅)을 합쳐 하늘과 그늘을 모두 살려요. 손으로 들고 찍은 사진도 서로 맞춰요.',HDR,R,(h,set)=>{ range(h,'세기',{min:0,max:100,value:R.power,zero:100},set('power')); choice(h,'움직인 것',[['fix','한 장의 모습만 남기기'],['keep','그대로 합치기']],R.ghost,set('ghost')); });
  add('pano','파노라마',phone?15:40,'옆 사진과 30%쯤 겹치게 돌아가며 찍은 사진을 넓게 이어요. 순서와 방향은 알아서 찾아요.',PANO,N,(h,set)=>{ choice(h,'가장자리',[['cut','반듯하게 잘라내기'],['keep','그대로 두기 (빈 곳은 흰색)']],N.edge,set('edge')); choice(h,'모양',[['auto','자동'],['flat','평평하게 (곧은 선이 그대로)'],['round','둥글게 (넓은 풍경)']],N.shape,set('shape')); });
};

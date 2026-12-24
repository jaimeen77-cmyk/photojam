// 만들기의 GIF와 영상. 압축은 화면이 멈추지 않게 따로 도는 gif-worker.js와 video-worker.js가 한다. 모두 기기 안에서 계산한다
self.PhotojamMakeMovie=(make,{phone})=>{
const {choice,range,check}=PhotojamMake, load=(k,o)=>{ try{ return {...o,...JSON.parse(localStorage.getItem(k))}; }catch{ return o; } }, keep=(k,o)=>{ try{ localStorage.setItem(k,JSON.stringify(o)); }catch{} };
const G=load('photojam-gif',{sec:.5,size:720,loop:0,back:false,fit:'dark'}), V=load('photojam-video',{sec:3,shape:'auto',q:phone?720:1080,fade:true,fit:'blur',style:'memory',seed:1}); if(phone&&V.q>1080) V.q=1080;
const FIT=[['blur','다 보이게 (흐린 배경)'],['dark','다 보이게 (검은 배경)'],['fill','꽉 채우기 (가장자리 잘림)']], secs=v=>+v.toFixed(2)+'초', name=(p,x)=>p.name.replace(/\.[^.]+$/,'')+'_포토잼.'+x;
const sheet=(w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }, empty=c=>{ if(c) c.width=c.height=0; };
// 사진 한 장을 W×H 화면에 놓는다
function lay(src,W,H,fit){ const c=sheet(W,H), x=c.getContext('2d',{willReadFrequently:true}), a=src.width/src.height, b=W/H, put=k=>x.drawImage(src,(W-src.width*k)/2,(H-src.height*k)/2,src.width*k,src.height*k); x.imageSmoothingQuality='high'; x.fillStyle='#000'; x.fillRect(0,0,W,H);
  const most=Math.max(W/src.width,H/src.height); if(fit==='fill'||Math.abs(a/b-1)<.012){ put(most); return c; } // 비율이 거의 같으면 가는 띠가 생기지 않게 채운다
  if(fit==='blur'){ const s=sheet(Math.max(1,Math.round(24*Math.min(1,b))),Math.max(1,Math.round(24/Math.max(1,b)))), m=sheet(s.width*8,s.height*8), y=s.getContext('2d'), k=Math.max(s.width/src.width,s.height/src.height), z=m.getContext('2d'); y.imageSmoothingQuality=z.imageSmoothingQuality='high'; y.drawImage(src,(s.width-src.width*k)/2,(s.height-src.height*k)/2,src.width*k,src.height*k); z.drawImage(s,0,0,m.width,m.height); x.drawImage(m,0,0,W,H); x.fillStyle='#0006'; x.fillRect(0,0,W,H); }
  put(Math.min(W/src.width,H/src.height)); return c; }
const even=v=>Math.max(2,Math.round(v/2)*2);
// 첫 사진의 비율(a)로 정한 크기
const gifSize=(a,n=G.size)=>a>=1?[n,Math.max(1,Math.round(n/a))]:[Math.max(1,Math.round(n*a)),n];
function videoSize(a,q=V.q){ const s=V.shape==='auto'?(a>=1?'16:9':'9:16'):V.shape; if(s==='photo'){ const k=Math.max(.4,Math.min(2.5,a)); return k>=1?[even(q*16/9),even(q*16/9/k)]:[even(q*16/9*k),even(q*16/9)]; } return {'16:9':[even(q*16/9),q],'9:16':[q,even(q*16/9)],'1:1':[q,q]}[s]; }
const bounce=l=>G.back&&l.length>2?[...l,...l.slice(1,-1).reverse()]:l;

/* 미리보기: 작은 그림으로 진짜처럼 돌려 본다 */
const small=new Map(); // 사진 → 작은 캔버스
async function preview(l,{canvas,live,say,frame},o){ for(const [k,c] of small) if(!l.some(p=>p.key===k)){ empty(c); small.delete(k); }
  const get=async p=>{ let c=small.get(p.key); if(!c){ c=await frame(p,540); small.set(p.key,c); } return c; };
  const first=await get(l[0]); if(!live()) return; const a=first.width/first.height, [W,H]=o.size(a), f=Math.min(1,640/Math.max(W,H)), w=Math.round(W*f), h=Math.round(H*f), ready=new Map([[l[0],lay(first,w,h,o.fit)]]); canvas.width=w; canvas.height=h; const x=canvas.getContext('2d'); say(o.text(W,H)); x.drawImage(ready.get(l[0]),0,0);
  const seq=o.seq(l); let t0=performance.now(), at=-1, bad=0;
  const tick=t=>{ if(!live()) return; const s=(t-t0)/1000, all=seq.length*o.sec, q=o.once&&s>=all?all-1e-6:Math.max(0,s)%all, i=Math.floor(q/o.sec), r=q-i*o.sec, c=ready.get(seq[i]), was=ready.get(seq[i-1]);
    if(c&&(o.fade&&r<o.fade+.1&&i>0||at!==i)){ if(o.fade&&i>0&&r<o.fade&&was){ x.drawImage(was,0,0); x.globalAlpha=r/o.fade; x.drawImage(c,0,0); x.globalAlpha=1; } else { x.drawImage(c,0,0); at=i; } } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  for(const p of l.slice(1)){ try{ const c=await get(p); if(!live()) return; ready.set(p,lay(c,w,h,o.fit)); at=-1; }catch(e){ if(!live()) return; console.warn(p.name,e); bad++; } }
  if(bad) say(o.text(W,H)+' 열지 못한 사진이 '+bad+'장 있어요.'); }

/* 작업자. ask(보낼 것): 다 했다는 답을 기다린다. 멈추면 바로 끝낸다 */
function worker(file,live){ const w=new Worker(file); let ok, no; w.onmessage=({data:d})=>d.error?no(new Error(d.error)):ok(d); w.onerror=e=>no?.(new Error(e.message||file)); const t=setInterval(()=>{ if(!live()){ no?.(new Error('stop')); end(); } },200), end=()=>{ clearInterval(t); w.terminate(); };
  return { ask:(m,move=[])=>new Promise((a,b)=>{ ok=a; no=b; w.postMessage(m,move); }), end }; }
// 사진을 차례로 열어 W×H로 놓고 픽셀을 넘긴다. 다음 사진은 앞 사진을 압축하는 동안 미리 연다
async function each(l,{size,long,fit},{progress,live,frame},start,fn){ let W=0, H=0, skip=[], n=0; const open=p=>frame(p,long()).then(c=>c,e=>({e}));
  let next=open(l[0]); for(let i=0;i<l.length;i++){ const src=await next; if(!live()) throw new Error('stop'); progress(l[i].name+' ('+(i+1)+'/'+l.length+')',i/l.length); next=l[i+1]&&open(l[i+1]);
    if(src.e){ if(src.e.nas&&['auth','signed-out','cert','network','timeout'].includes(src.e.nas.code)) throw src.e; console.error(src.e); skip.push(l[i].name); continue; }
    if(!W){ [W,H]=size(src.width/src.height); await start(W,H); } const c=lay(src,W,H,fit), px=c.getContext('2d').getImageData(0,0,W,H).data; empty(src); await fn(px,c,n++); empty(c); if(!live()) throw new Error('stop'); }
  if(n<2) throw Object.assign(new Error('열 수 있는 사진이 모자라서 만들지 못했어요.'),{say:true}); return skip.length?'열지 못한 '+skip.length+'장은 뺐어요.':''; }

/* GIF */
make.add({ id:'gif', name:'GIF', min:2, hint:'어디서나 저절로 움직이는 그림이에요. 연속으로 찍은 사진에 잘 어울려요.',
  settings(h,changed){ const set=k=>v=>{ G[k]=v; keep('photojam-gif',G); changed(); };
    range(h,'한 장당 시간',{min:.05,max:3,step:.05,value:G.sec,zero:.5,text:secs},set('sec'));
    choice(h,'크기 (긴 쪽)',[[480,'작게 480px'],[720,'보통 720px'],[1080,'크게 1080px (용량이 커요)']],G.size,v=>set('size')(+v));
    choice(h,'반복',[[0,'계속 반복'],[-1,'한 번만']],G.loop,v=>set('loop')(+v));
    choice(h,'비율이 다른 사진',FIT,G.fit,set('fit')); check(h,'끝까지 갔다가 되돌아오기',G.back,set('back')); },
  preview:(l,c)=>preview(l,c,{size:a=>gifSize(a),fit:G.fit,sec:G.sec,once:G.loop<0,seq:bounce,text:(W,H)=>secs(bounce(l).length*G.sec)+', '+W+'×'+H+', 약 '+Math.max(1,Math.round(l.length*(G.back&&l.length>2?2:1)*W*H*.62/1048576))+'MB'}),
  async make(l,c){ const w=worker('gif-worker.js',c.live); try{ const note=await each(l,{size:a=>gifSize(a),long:()=>Math.round(G.size*(G.fit==='fill'?1.5:1)),fit:G.fit},c,(W,H)=>w.ask({W,H,ms:Math.max(20,Math.round(G.sec*100)*10),loop:G.loop}),px=>w.ask({px},[px.buffer]));
      c.progress('파일로 묶는 중이에요',1); const {gif}=await w.ask({end:true,back:G.back}); return {blob:new Blob([gif],{type:'image/gif'}),name:name(l[0],'gif'),note}; } finally{ w.end(); } } });

/* 영상 */
const fade=()=>V.fade?Math.min(.6,V.sec*.5):0, still=()=>V.style==='still', length=s=>(s<60?s+'초':Math.floor(s/60)+'분 '+s%60+'초'), CUT=/^(auth|signed-out|cert|network|timeout)$/;
// 카메라가 어디로 다가갈지 정하려고 얼굴과 눈길이 가는 곳을 찾는다. 이 기기 안에서만 계산한다. 한 번 찾은 것은 창을 닫을 때까지 기억해서 미리보기와 만든 것이 같다
const seen=new Map(); let blind=false;
async function about(p,c){ let o=seen.get(p.key); if(o) return o; const k=Math.min(1,640/Math.max(c.width,c.height)), w=Math.max(1,Math.round(c.width*k)), h=Math.max(1,Math.round(c.height*k)), t=sheet(w,h), x=t.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(c,0,0,w,h); const d=x.getImageData(0,0,w,h).data; empty(t);
  o={a:c.width/c.height,f:PhotoScenes.focus(d,w,h),faces:[]}; if(!blind) try{ o.faces=(await PhotojamPerson.look(d,w,h,Math.max(w,h)*.045)).faces.map(f=>({x:f.x/w,y:f.y/h,s:f.s/w})); }catch(e){ console.warn(e); blind=true; } // 얼굴을 찾지 못하는 기기에서는 눈길이 가는 곳만 쓴다
  seen.set(p.key,o); return o; }
const planner=(W,H)=>PhotoScenes.planner({W,H,style:V.style,sec:V.sec,fit:V.fit,seed:V.seed}), asPhoto=src=>({src,w:src.width,h:src.height});

// 미리보기. 사진이 하나씩 준비되는 대로 이어 붙여 돌린다
async function movie(l,{canvas,live,say,frame}){ for(const [k,c] of small) if(!l.some(p=>p.key===k)){ empty(c); small.delete(k); }
  const had=[]; let clips=[], w=0, h=0, W=0, H=0, bad=0, t0=0, x=null;
  const total=()=>length(Math.round(had.length===l.length-bad?clips.reduce((s,c)=>s+c.clip.dur,0):l.length*V.sec))+', '+W+'×'+H+(bad?' 열지 못한 사진이 '+bad+'장 있어요.':'');
  const arrange=end=>{ const next=planner(w,h), o=[]; let at=0; for(let i=0;i<had.length;){ const {clip,used}=next(had[i].o,had[i+1]?.o); o.push({clip,at,ph:had.slice(i,i+used).map(v=>v.p)}); at+=clip.dur; i+=used; } if(end&&o.length) o.at(-1).clip.last=true; clips=o; };
  const tick=()=>{ if(!live()) return; const all=clips.reduce((s,c)=>s+c.clip.dur,0), t=(performance.now()-t0)/1000%all; let i=clips.length-1; while(i&&clips[i].at>t) i--; const c=clips[i], b=clips[i-1]; PhotoScenes.draw(x,w,h,t-c.at,c.clip,c.ph,b?.clip,b?.ph,V.fit==='blur'); requestAnimationFrame(tick); };
  for(const p of l){ try{ let c=small.get(p.key); if(!c){ c=await frame(p,540); small.set(p.key,c); } if(!live()) return;
      // 얼굴을 찾는 동안에는 첫 사진을 멈춘 채로 먼저 보인다
      if(!x){ [W,H]=videoSize(c.width/c.height); const f=Math.min(1,640/Math.max(W,H)); w=canvas.width=Math.round(W*f); h=canvas.height=Math.round(H*f); x=canvas.getContext('2d'); PhotoScenes.draw(x,w,h,0,planner(w,h)({a:c.width/c.height,f:{x:.5,y:.5},faces:[]}).clip,[asPhoto(c)],null,null,V.fit==='blur'); say(total()); }
      const o=await about(p,c); if(!live()) return; had.push({p:asPhoto(c),o}); arrange(); if(had.length===1){ t0=performance.now(); tick(); } }
    catch(e){ if(!live()) return; console.warn(p.name,e); bad++; } }
  if(!had.length) throw Object.assign(new Error('사진을 열지 못했어요.'),{say:true}); arrange(true); say(total()); }

// 장면마다 작업자에게 나눠 주고, 돌아온 순서와 상관없이 차례대로 묶는다
async function film(l,{progress,live,frame}){
  const many=phone?2:Math.max(1,Math.min(V.q>1080?2:3,(navigator.hardwareConcurrency||2)-1)), long=Math.min(phone?2400:4800,Math.round(V.q*16/9*(phone?1.5:2))), skip=[], crew=[], done=[], blur=V.fit==='blur'; let next=0, W=0, H=0, mp4=null, put=0, poster=null, plan=null, lost=null, n=0;
  const wasm=await fetch('vendor/h264.wasm').then(r=>{ if(!r.ok) throw new Error('h264'); return r.arrayBuffer(); });
  const pull=async()=>{ while(next<l.length){ const p=l[next++]; let c; try{ c=await frame(p,long); }catch(e){ if(!live()) throw new Error('stop'); if(e.nas&&CUT.test(e.nas.code)) throw e; console.error(e); skip.push(p.name); continue; } if(!live()) throw new Error('stop'); return {c,o:await about(p,c),i:next}; } return null; };
  const store=()=>{ for(;done[put];put++){ done[put].forEach((b,i)=>mp4.add(b,1000/30,!i)); done[put]=null; if(mp4.bytes>1.9e9) throw new Error('memory'); } };
  const copy=v=>Promise.all(v.map(async q=>asPhoto(await createImageBitmap(q.c)))), scrap=v=>{ for(const q of v||[]) empty(q.c); };
  try{
    let a=await pull(), b=a&&await pull(), was=null, old=null; if(!b) throw Object.assign(new Error('열 수 있는 사진이 모자라서 만들지 못했어요.'),{say:true});
    [W,H]=videoSize(a.o.a); mp4=PhotoMp4(W,H); plan=planner(W,H);
    for(let i=0;i<many;i++){ const w=worker('video-worker.js',live); crew.push({w,job:w.ask({wasm,W,H,speed:phone?10:8}).catch(e=>{ lost??=e; })}); }
    while(a){ progress(l[a.i-1].name+' ('+a.i+'/'+l.length+')',(a.i-1)/l.length); const {clip,used}=plan(a.o,b?.o), mine=used===2?[a,b]:[a]; if(used===2){ a=await pull(); b=a&&await pull(); } else { a=b; b=a&&await pull(); } clip.last=!a;
      if(!poster){ const c=sheet(W,H), ph=mine.map(q=>asPhoto(q.c)); PhotoScenes.draw(c.getContext('2d'),W,H,clip.dur*.9,{...clip,T:0,last:false},ph,null,null,blur); poster=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85)); empty(c); }
      const m=await Promise.race(crew.map(m=>m.job.then(()=>m))); if(lost) throw lost; if(!live()) throw new Error('stop'); store(); const at=n++, ph=await copy(mine), op=old&&await copy(old);
      m.job=m.w.ask({clip,ph,was,old:op,blur},[...ph,...op||[]].map(q=>q.src)).then(({out})=>{ done[at]=out; },e=>{ lost??=e; }); scrap(old); old=mine; was=clip; }
    scrap(old); await Promise.all(crew.map(m=>m.job)); if(lost) throw lost; store(); progress('파일로 묶는 중이에요',1); return {blob:mp4.done(),name:name(l[0],'mp4'),note:skip.length?'열지 못한 '+skip.length+'장은 뺐어요.':'',poster}; }
  finally{ for(const m of crew) m.w.end(); } }

make.add({ id:'video', name:'영상', min:2, hint:'사진마다 확대하고 움직이며 넘어가는 MP4 영상이에요. 소리는 없어요.',
  settings(h,changed){ const set=k=>v=>{ V[k]=v; keep('photojam-video',V); shown(); changed(); };
    choice(h,'분위기',[['memory','추억 영상처럼 다양하게'],['calm','잔잔하게 (천천히 확대만)'],['still','움직임 없이']],V.style,set('style'));
    const mix=document.createElement('button'); mix.type='button'; mix.id='makeMix'; mix.textContent='다르게 섞기'; mix.title='움직임과 넘어가는 방식을 다르게 골라요'; mix.onclick=()=>set('seed')(V.seed%9999+1); h.append(mix);
    range(h,'한 장당 시간',{min:.5,max:10,step:.1,value:V.sec,zero:3,text:secs},set('sec'));
    choice(h,'화면 비율',[['auto','첫 사진에 맞춰 가로나 세로'],['16:9','가로 16:9 (유튜브, TV)'],['9:16','세로 9:16 (릴스, 쇼츠)'],['1:1','정사각형 1:1'],['photo','첫 사진의 비율 그대로']],V.shape,set('shape'));
    choice(h,'화질',[[720,'보통 HD'],[1080,'선명 Full HD'],...(phone?[]:[[2160,'아주 선명 4K (오래 걸려요)']])],V.q,v=>set('q')(+v));
    const cut=choice(h,'넘어가는 효과',[['1','서서히 겹치며'],['','없음']],V.fade?'1':'',v=>set('fade')(!!v)).parentElement; choice(h,'비율이 다른 사진',FIT,V.fit,set('fit'));
    const shown=()=>{ mix.hidden=V.style!=='memory'; cut.hidden=!still(); }; shown(); },
  close(){ for(const c of small.values()) empty(c); small.clear(); seen.clear(); },
  preview:(l,c)=>still()?preview(l,c,{size:a=>videoSize(a),fit:V.fit,sec:V.sec,fade:fade(),seq:l=>l,text:(W,H)=>length(Math.round(l.length*V.sec))+', '+W+'×'+H}):movie(l,c),
  async make(l,c){ if(!still()) return film(l,c); const w=worker('video-worker.js',c.live); let poster=null; try{ const wasm=await fetch('vendor/h264.wasm').then(r=>{ if(!r.ok) throw new Error('h264'); return r.arrayBuffer(); });
      const note=await each(l,{size:a=>videoSize(a),long:()=>Math.round(V.q*16/9*(V.fit==='fill'?1.5:1)),fit:V.fit},c,(W,H)=>w.ask({wasm,W,H,speed:phone?10:8}),async(px,sheet,i)=>{ if(!i) poster=await new Promise(ok=>sheet.toBlob(ok,'image/jpeg',.85)); await w.ask({px,ms:V.sec*1000,fade:fade()*1000},[px.buffer]); });
      c.progress('파일로 묶는 중이에요',1); const {blob}=await w.ask({end:true}); return {blob,name:name(l[0],'mp4'),note,poster}; } finally{ w.end(); } } });
};

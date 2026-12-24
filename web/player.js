// 포토잼으로 만든 GIF와 영상을 목록에서 재생하고, 영상의 작은 그림을 꺼낸다
self.PhotojamPlayer=({read,store})=>{
const $=id=>document.getElementById(id), box=$('playBox'), v=$('playVideo'), img=$('playImg'); let url='', turn=0;
const typed=(b,name)=>new Blob([b],{type:/\.gif$/i.test(name)?'image/gif':'video/mp4'}); // 파일에서 읽은 것에는 형식이 없다
const clear=()=>{ turn++; v.pause(); v.removeAttribute('src'); v.load(); img.removeAttribute('src'); v.hidden=img.hidden=true; if(url) URL.revokeObjectURL(url); url=''; };
box.onclose=clear; $('playNo').onclick=()=>box.close(); v.onerror=()=>{ if(v.getAttribute('src')){ v.hidden=true; $('playMsg').textContent='이 화면에서는 재생할 수 없어요. 파일은 폴더에 그대로 있어요.'; } };
const ready=name=>{ clear(); $('playName').textContent=name; $('playMsg').textContent='여는 중이에요'; if(!box.open) box.showModal(); return turn; };
function show(blob,name){ ready(name); const b=typed(blob,name), gif=b.type==='image/gif'; $('playMsg').textContent=''; url=URL.createObjectURL(b); (gif?img:v).hidden=false; (gif?img:v).src=url; if(!gif) v.play().catch(()=>{}); }
// 영상의 앞부분에서 그림 한 장을 꺼낸다
async function still(blob){ const u=URL.createObjectURL(blob), m=document.createElement('video'); m.muted=true; m.playsInline=true; m.preload='auto';
  try{ await new Promise((ok,no)=>{ const t=setTimeout(()=>no(new Error('no thumb')),15000); m.onloadeddata=()=>{ clearTimeout(t); ok(); }; m.onerror=()=>{ clearTimeout(t); no(new Error('no thumb')); }; m.src=u; });
    const f=Math.min(1,1080/Math.max(m.videoWidth,m.videoHeight)), c=document.createElement('canvas'); c.width=Math.round(m.videoWidth*f); c.height=Math.round(m.videoHeight*f); c.getContext('2d').drawImage(m,0,0,c.width,c.height); return await new Promise(ok=>c.toBlob(ok,'image/jpeg',.85)); }
  finally{ m.removeAttribute('src'); m.load(); URL.revokeObjectURL(u); } }
return { show,
  async open(p){ const me=ready(p.name); try{ const f=await read(p); if(me===turn) show(f,p.name); }catch(e){ if(me!==turn) return; if(!e.nas) console.error(e); $('playMsg').textContent=e.nas?e.message:'파일을 읽지 못했어요. 옮겼거나 지워졌으면 새로고침을 눌러 주세요.'; } },
  // 만들 때 넣어 둔 그림이 없으면(다른 기기에서 만든 것) 파일을 읽어 꺼낸다. 이동통신으로는 시놀로지의 영상을 받지 않는다
  async poster(p){ const k='poster:'+p.key, had=await store.get(k); if(had) return had; if(p.size>150e6||!p.ref.pc&&(navigator.connection?.type==='cellular'||navigator.connection?.saveData)) throw new Error('no thumb'); const b=await still(typed(await read(p),p.name)); if(!b) throw new Error('no thumb'); await store.put(k,b); return b; },
  close(){ if(!box.open) return false; box.close(); return true; } };
};

// 내보내기: 고른 사진 여러 장을 저마다의 보정값으로 차례차례 만들어 넣는다. 창은 app.js가 맡는다
//   const run=PhotojamExport({shots,edit,open,store,phone,decor,info}); const r=await run(사진들,{fmt,size,names,to,tell,halted}); PhotojamExport.report(r,전체 수,어디에)
//   shots(): shots.js의 새 도구, decor: 프레임과 잡지 표지(decor.js), edit(사진): 기억해 둔 보정, open(사진): 지금 화면에 연 사진이면 그것을 만드는 함수(크기,글), store({b,n},자리): 파일을 넣고 이름을 돌려준다, info(사진): 새 파일에 넣을 촬영 정보(export-info.js). 넣지 않으면 null
//   fmt: {type:'jpg'나 'png', q: 0~1}, names(사진): 확장자를 뺀 파일 이름, to(사진): 넣을 자리, tell(글,0~1), halted(): 멈춤을 눌렀는지
{
const STOP=['auth','signed-out','cert','network','timeout'];
self.PhotojamExport=({shots,edit,open,store,phone,decor,info})=>async(list,{fmt,size,names,to,tell,halted})=>{
  const bad=[], shut=new Set(); let done=0, cut=0, bare=0, i=0, stop='', tool=null; // bad: {p,why}, shut: 쓰지 못한 폴더, cut: 기기 한계로 줄인 사진 수, bare: 촬영 정보를 읽지 못해 빼고 만든 사진 수
  const HALT={};
  try{ for(;i<list.length;i++){ const p=list[i], at=to(p), key=JSON.stringify(at), say=t=>{ if(halted()) throw HALT; tell('('+(i+1)+'/'+list.length+') '+p.name+': '+t,i/list.length); }; let made=false, c=null;
      if(shut.has(key)){ bad.push({p,why:''}); continue; } // 같은 폴더에 쓰지 못했으면 다시 만들어 보지 않는다
      try{ say('준비하는 중이에요'); const now=open(p), px=decor.need(size,p); let r;
        if(now) r=await now(px,say); else { const canvas=await (tool??=shots()).frame(p,px,say,undefined,true); r={canvas,reduced:canvas.reduced}; const e=!size&&await edit(p); if(e&&e.size===p.size&&e.p?.sr){ c=canvas; await self.PhotojamExport.grow(r,phone,say); } }
        c=r.canvas; const d=await decor.apply(c,p,size,say); c=d.canvas; const o=await self.PhotojamExport.pack(c,fmt,names(p),()=>info(p)); c.width=c.height=0; say(at.nas?'시놀로지에 올리는 중이에요':'파일을 쓰는 중이에요'); made=true; await store(o,at); done++; if(o.bare) bare++; if(r.reduced||r.small||d.cut) cut++; }
      catch(e){ if(c) c.width=c.height=0; if(e===HALT) break; if(!e.nas&&!e.say) console.error(e);
        if(STOP.includes(e.nas?.code)){ stop=e.message; break; }
        if(made) shut.add(key); bad.push({p,why:e.nas||e.say?e.message:made?'파일을 쓰지 못했어요. 쓰기 권한과 남은 공간을 확인해 주세요.':/memory|alloc|canvas/i.test(e.message)?'메모리가 부족해요. 크기를 줄여서 다시 해 보세요.':'사진을 만들지 못했어요.'}); }
      await PhotoEngine.rest(); } }
  finally{ tool?.close(); }
  return {done,bad,cut,bare,stop,left:list.slice(i)}; };
// 다 만든 그림을 파일로 바꾸고 촬영 정보를 넣는다. 촬영 정보를 읽지 못해도 사진은 만들고 bare를 켠다
self.PhotojamExport.pack=async(c,fmt,name,info)=>{ let bare=false; const png=fmt.type==='png', w=c.width, h=c.height; let b=await new Promise(k=>c.toBlob(k,png?'image/png':'image/jpeg',fmt.q)); if(!b) throw new Error('blob');
  try{ const m=await info(); if(m) b=await PhotojamExportInfo.put(b,PhotojamExportInfo.tiff(m,w,h)); }catch(e){ console.warn('촬영 정보를 옮기지 못함',e.message); bare=true; } return {b,bare,n:name+(png?'.png':'.jpg')}; };
// 파일 이름에 쓸 수 없는 글자를 바꾼다. 비었으면 other
self.PhotojamExport.clean=(s,other)=>s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^[\s.]+|[\s.]+$/g,'')||other;
// 슈퍼 해상도. 이 기기에서 하지 못하면 원래 크기로 두고 small을 켠다
self.PhotojamExport.grow=async(r,phone,tell)=>{ let c=null, off=null; const step=p=>{ try{ tell('슈퍼 해상도로 키우는 중 '+Math.round(p*100)+'%'); }catch(e){ off=e; throw e; } };
  try{ c=await PhotoSharpen.double(r.canvas,{tile:phone?224:480,progress:step}); }catch(e){ if(off) throw off; console.error(e); } if(c){ r.canvas.width=r.canvas.height=0; r.canvas=c; } else r.small=true; };
self.PhotojamExport.report=(r,all,where)=>{ const why=r.bad.filter(b=>b.why), n=r.bad.length;
  return [r.done?(r.done<all?all+'장 중 ':'')+r.done+'장을 '+where+' 내보냈어요.':'', r.cut?r.cut+'장은 이 기기의 한계로 크기를 줄였어요.':'', r.bare?r.bare+'장은 촬영 정보를 읽지 못해 빼고 내보냈어요.':'', r.stop?r.stop+' 나머지는 내보내지 않았어요.':r.left.length?'멈춰서 '+r.left.length+'장은 내보내지 않았어요.':'', n?n+'장은 내보내지 못했어요. '+why.slice(0,3).map(b=>b.p.name+': '+b.why).join(' '):''].filter(Boolean).join(' '); };
}

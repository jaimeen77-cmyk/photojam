// 픽셀시프트 합치기의 작업자. 네 장씩 받아 짜 맞추고 DNG로 만든다. 부르는 쪽은 shift.js
//   받는 것: {start:{total,w,h,x,y,cfa,black,white,still}}, {group:[{shot,d,W,H}]}, {end:{info,xyz,cam,camera,total}}. 보내는 것: {ok}, {step:0~1}, {done:Blob,w,h,shift,mended,unsure}, {error,say}
importScripts('pixel-shift.js');
{ let m=null;
const JOBS={ start(o){ m=new PixelShift.Merge(o); }, group(l){ m.group(l); },
  end(o){ const mended=m.mend(); m.ref=null; const parts=PixelShift.dng({...o,rgb:m.out,W:m.W,H:m.H,black:m.black*2,white:m.white*2},q=>postMessage({step:q})); m.out=null; return {done:new Blob(parts,{type:'image/x-adobe-dng'}),w:m.W,h:m.H,shift:m.shift,mended,unsure:m.unsure}; } };
onmessage=({data:d})=>{ const [k]=Object.keys(d); try{ postMessage(JOBS[k](d[k])||{ok:true}); }catch(e){ postMessage({error:e.message||String(e),say:!!e.say}); } };
}

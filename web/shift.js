// 만들기 창의 픽셀시프트: 소니 카메라가 센서를 조금씩 움직여 찍은 RAW 4장이나 16장을 보정할 수 있는 RAW(DNG) 한 장으로 합친다. 계산은 pixel-shift.js와 shift-worker.js
//   PhotojamShift(make, {isRaw(이름), decode(파일, 멈춤 신호)}): decode는 raw-worker.js의 센서 값 그대로({d,W,H,...})
self.PhotojamShift=(make,{isRaw,decode})=>{
const {check}=PhotojamMake, fail=t=>Object.assign(new Error(t),{say:true}), KEY='photojam-shift', o={still:true}; try{ Object.assign(o,JSON.parse(localStorage.getItem(KEY))); }catch{}
const heads=new WeakMap(), NEED='소니 카메라의 픽셀시프트로 찍은 원본 RAW(ARW) 4장이나 16장을 골라 주세요.';
// 고른 사진에서 한 묶음을 찾아 찍은 순서로 늘어놓는다. 함께 저장된 JPEG는 건너뛴다. head(사진): 파일의 앞부분
async function pick(list,head,live=()=>true){ const raws=list.filter(p=>isRaw(p.name)); if(!raws.length) throw fail('RAW 파일이 없어요. '+NEED);
  const sets=new Map(); let other=0; for(const p of raws){ if(!live()) return null; let t=heads.get(p); if(t===undefined){ t=PixelShift.tag(await head(p)); heads.set(p,t); } if(!t){ other++; continue; } const s=sets.get(t.model+t.id)||{total:t.total,model:t.model,at:[]}; s.at[t.shot-1]??=p; sets.set(t.model+t.id,s); }
  if(!sets.size) throw fail('픽셀시프트로 찍은 사진이 아니에요. '+NEED); if(sets.size>1) throw fail('픽셀시프트 묶음이 '+sets.size+'개 섞여 있어요. 한 번에 한 묶음(4장이나 16장)만 골라 주세요.'); if(other) throw fail('픽셀시프트로 찍지 않은 RAW가 '+other+'장 섞여 있어요. 빼고 다시 골라 주세요.');
  const [s]=sets.values(), {total,at}=s; if(total!==4&&total!==16) throw fail(total+'장짜리 픽셀시프트는 아직 합칠 수 없어요. 4장이나 16장으로 찍어 주세요.');
  const lost=Array.from({length:total},(_,i)=>i+1).filter(i=>!at[i-1]); if(lost.length) throw fail(total+'장 묶음인데 '+(lost.length>4?lost.length+'장이':lost.join(', ')+'번째 사진이')+' 없어요. '+total+'장을 모두 골라 주세요.'); return s; }
const svg='<svg viewBox="0 0 440 104" role="img" aria-label="예시 그림">'+[[2,0,0],[52,6,0],[102,6,6],[152,0,6]].map(([x,a,b])=>'<g transform="translate('+(x+a)+' '+(26+b)+')">'+[0,1,2,3].map(j=>[0,1,2,3].map(i=>'<rect x="'+i*9+'" y="'+j*9+'" width="8" height="8" fill="'+(i%2^j%2?'#5fb85a':j%2?'#5a8fe0':'#e06a5a')+'"/>').join('')).join('')+'</g>').join('')+'<path d="M212 52h22m-8-8 8 8-8 8" fill="none" stroke="#fff" stroke-width="3"/><g transform="translate(262 12)">'+Array.from({length:64},(_,k)=>'<rect x="'+k%8*10+'" y="'+(k>>3)*10+'" width="10" height="10" fill="hsl('+(20+k%8*24)+' 60% '+(35+(k>>3)*5)+'%)"/>').join('')+'</g></svg>';
const size=n=>n>=1e8?+(n/1e8).toFixed(1)+'억 화소':Math.round(n/1e4).toLocaleString()+'만 화소';
make.add({ id:'shift', name:'픽셀시프트', min:4, sample:{svg,text:'센서를 한 칸이나 반 칸씩 움직여 찍은 4장이나 16장을 색을 어림하지 않고 한 장으로 합쳐요.'},
  hint:'소니 카메라의 픽셀시프트로 찍은 RAW 4장이나 16장을 보정할 수 있는 RAW(DNG) 한 장으로 합쳐요. 고른 순서는 상관없어요.',
  settings(host,changed){ check(host,'움직인 곳은 첫 사진으로 채우기',o.still,v=>{ o.still=v; try{ localStorage.setItem(KEY,JSON.stringify(o)); }catch{} changed(); });
    const p=document.createElement('p'); p.className='hint'; p.textContent='4장은 색과 노이즈가 좋아지고 크기는 그대로예요. 16장은 가로세로가 두 배(a1 II는 약 2억 화소)가 되고, 포토잼에서는 절반 크기로 열어 보정해요. 파일에는 전체 크기가 들어 있어요.'; host.append(p); },
  async preview(list,{canvas,live,say,show,frame,head}){ const s=await pick(list,head,live); if(!s||!live()) return; const c=await frame(s.at[0],1000); if(!live()) return; canvas.width=c.width; canvas.height=c.height; canvas.getContext('2d').drawImage(c,0,0); c.width=c.height=0; show(); say('픽셀시프트 '+s.total+'장이 모두 있어요. 보이는 그림은 첫 사진이에요.'); },
  async make(list,{progress,live,head,read}){ const s=await pick(list,head,live), {total,at}=s; if(total===16&&(navigator.deviceMemory||8)<8) throw fail('16장을 합치려면 메모리가 8GB 이상인 PC가 필요해요.');
    const stop=new AbortController(), w=new Worker('shift-worker.js'); let wait=null; const over=()=>{ w.terminate(); stop.abort(); wait?.no(new DOMException('취소','AbortError')); }, poll=setInterval(()=>{ if(!live()) over(); },200);
    w.onmessage=({data:d})=>{ if(d.step) return progress('파일로 만드는 중이에요',.8+d.step*.19); const q=wait; wait=null; d.error?q?.no(Object.assign(new Error(d.error),{say:d.say})):q?.ok(d); }; w.onerror=e=>wait?.no(new Error(e.message||'shift-worker'));
    const send=(m,move=[])=>new Promise((ok,no)=>{ wait={ok,no}; w.postMessage(m,move); });
    try{ let first=null; for(let g=0;g<total;g+=4){ const l=[]; for(let i=g;i<g+4;i++){ progress('RAW를 읽는 중이에요 ('+(i+1)+'/'+total+')',i/total*.75); const f=await read(at[i]); if(!live()) return; const r=await decode(f,stop.signal); if(!live()) return;
          if(!first){ first=r; const a=r.area; await send({start:{total,w:a.w,h:a.h,x:a.x,y:a.y,cfa:r.cfa,black:r.black,white:r.white,still:o.still}}); } else if(r.W!==first.W||r.H!==first.H||r.black!==first.black) throw fail(at[i].name+' 사진의 크기나 형식이 첫 사진과 달라요.'); l.push({shot:i+1,d:r.d,W:r.W,H:r.H}); }
        progress('합치는 중이에요 ('+(g+4)+'/'+total+')',(g+4)/total*.75); await send({group:l},l.map(f=>f.d.buffer)); }
      progress('움직인 곳을 살피는 중이에요',.78); const r=await send({end:{info:first.info,xyz:first.xyz,cam:first.cam,camera:first.camera,total}});
      const note=[r.w+'×'+r.h+' ('+size(r.w*r.h)+') RAW예요.', r.mended>.6?'움직인 곳이 너무 많아서 대부분 첫 사진으로 채웠어요. 삼각대에 고정하고 멈춰 있는 것을 찍어야 효과가 있어요.':r.mended>=.005?'움직인 곳 '+Math.round(r.mended*100)+'%는 첫 사진으로 채웠어요.':'', r.shift>.3?'찍는 동안 카메라가 조금('+r.shift.toFixed(1)+'픽셀) 움직여서 가는 무늬가 덜 또렷할 수 있어요.':''].filter(Boolean).join(' ');
      return {blob:r.done,name:at[0].name.replace(/\.[^.]+$/,'')+'_픽셀시프트.dng',note}; }
    finally{ clearInterval(poll); w.terminate(); } } });
};

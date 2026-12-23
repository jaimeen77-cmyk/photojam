// 다음에 볼 사진 한두 장을 메모리에 미리 열어 둔다. 디스크에는 아무것도 남기지 않고, 고르지 않은 사진은 다음 사진으로 가면 버린다
self.PhotojamAhead=({read,isRaw,decode,develop,has})=>{ // develop(p,f,i,live): RAW를 현상해 RAW 보관함에 넣는다. has(at): 이미 보관함에 있는지
  const list=new Map(); let turn=0, timer=0, reading=0; // at → {file, got, img, ready}
  const at=p=>p.time?[p.key,p.size,p.time].join('|'):'', drop=k=>{ const x=list.get(k); list.delete(k); x?.img?.then(b=>b?.close?.()); };
  const costly=p=>!p.ref.pc&&(navigator.connection?.type==='cellular'||navigator.connection?.saveData); // 이동통신으로는 시놀로지에서 미리 받지 않는다
  async function run(l){
    const me=turn, live=()=>me===turn; for(const k of [...list.keys()]) if(!l.some(p=>at(p)===k)) drop(k);
    for(const [i,p] of l.entries()){ const k=at(p); if(!live()) return; if(!k||has(k)||costly(p)) continue;
      let x=list.get(k); if(!x){ x={}; list.set(k,x); reading++; x.file=read(p).finally(()=>{ reading--; }); }
      try{ const f=x.got=await x.file; if(!live()) return;
        if(await isRaw(f)){ if(!live()) return; await develop(p,f,i,live); if(has(k)) list.delete(k); }
        else if(live()&&!x.img){ x.img=decode(f).catch(()=>null); x.ready=!!await x.img; } }
      catch{ if(list.get(k)===x) list.delete(k); } } } // 미리 여는 일이 안 되면, 고를 때 평소처럼 연다
  const stop=()=>{ turn++; clearTimeout(timer); };
  return { at, stop, get reading(){ return reading>0; },
    // 고른 사진이 화면에 나온 뒤에 시작한다. pick: 미리 열 사진들을 돌려주는 함수
    plan(pick){ stop(); timer=setTimeout(()=>run(pick()),150); },
    file:k=>list.get(k)?.file, ready:p=>{ const k=at(p); return !!k&&(has(k)||!!list.get(k)?.ready); },
    // 미리 풀어 둔 그림을 넘겨주고 잊는다. 받은 쪽이 닫는다
    image(f){ for(const [k,x] of list) if(x.got===f&&x.img){ list.delete(k); return x.img; } return null; } };
};

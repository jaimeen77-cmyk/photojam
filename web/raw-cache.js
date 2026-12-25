// 최근에 현상한 RAW를 메모리에 두었다가, 그 사진으로 돌아오면 다시 현상하지 않고 쓴다. 정해 둔 용량을 넘으면 오래 안 본 것부터 버린다
self.PhotoRawCache=(limit,fileCost=true)=>{ // limit: 바이트. fileCost: 원본 파일의 크기도 셀지
  const list=[]; // 최근 것이 뒤. {ids, file, d}. d는 raw-worker.js가 준 결과
  const cost=e=>e.d.px.byteLength+(fileCost?e.file.size:0), find=id=>list.find(e=>e.ids.has(id));
  const trim=()=>{ let sum=0; for(let i=list.length-1;i>=0;i--){ sum+=cost(list[i]); if(sum>limit) list.splice(i,1); } };
  return {
    // 내용으로 만든 이름. 어디서 열었든 같은 파일이면 같다. 머리글(찍은 시각 등)과 픽셀 몇 곳만 읽는다
    async id(f){ if(!self.crypto?.subtle) return [f.name,f.size,f.lastModified].join('|'); const N=65536, parts=[0,.3,.5,.7,1].map(q=>Math.max(0,Math.floor((f.size-N)*q))).map(o=>f.slice(o,o+N));
      const h=await crypto.subtle.digest('SHA-256',await new Blob(parts).arrayBuffer()); return f.size+':'+[...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join(''); },
    get(id){ const e=find(id); if(!e) return null; list.splice(list.indexOf(e),1); list.push(e); return e; },
    peek:id=>find(id)?.d, // 순서를 바꾸지 않고 본다
    put(id,file,d){ const old=find(id); if(old) list.splice(list.indexOf(old),1); list.push({ids:old?.ids||new Set([id]),file,d}); trim(); },
    // 폴더에 있는 자리로도 찾게 한다. 그러면 파일을 다시 읽거나 받지 않아도 된다
    link(id,also){ for(const e of list) e.ids.delete(also); find(id)?.ids.add(also); },
    has:id=>!!find(id), fits:n=>!list.length||n*cost(list.at(-1))<=limit, // fits: 가장 최근 것만 한 사진이 n장 들어가는지
    clear(){ list.length=0; }, get size(){ return list.length; },
  };
};

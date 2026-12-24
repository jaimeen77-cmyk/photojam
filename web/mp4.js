// 압축한 H.264 그림들을 MP4 한 파일로 묶는다. 그림마다 보여 주는 시간을 따로 줄 수 있어서, 멈춰 있는 동안에는 그림을 적게 넣는다
{
const u8=(...a)=>Uint8Array.from(a), u16=v=>u8(v>>8,v&255), u32=v=>u8(v>>>24,v>>>16&255,v>>>8&255,v&255), str=s=>Uint8Array.from(s,c=>c.charCodeAt(0)), z=n=>new Uint8Array(n);
const join=l=>{ const o=new Uint8Array(l.reduce((n,b)=>n+b.length,0)); let at=0; for(const b of l){ o.set(b,at); at+=b.length; } return o; };
const box=(t,...l)=>{ const b=join(l); return join([u32(b.length+8),str(t),b]); }, full=(t,v,...l)=>box(t,u32(v),...l), many=l=>{ const o=new Uint8Array(l.length*4), v=new DataView(o.buffer); l.forEach((n,i)=>v.setUint32(i*4,n)); return o; };
// 00 00 01로 나뉜 조각들
function units(d){ const at=[]; for(let i=0;i+3<d.length;){ if(d[i+2]>1) i+=3; else if(!d[i]&&!d[i+1]&&d[i+2]===1){ at.push(i+3); i+=3; } else i++; }
  return at.map((a,i)=>{ let e=i+1<at.length?at[i+1]-3:d.length; while(i+1<at.length&&e>a&&!d[e-1]) e--; return d.subarray(a,e); }); }
self.PhotoMp4=(w,h)=>{
  const RATE=90000, parts=[], size=[], time=[], keys=[]; let sps, pps, total=0;
  return {
    // data: 압축한 그림, ms: 보여 줄 시간, key: 여기서부터 재생할 수 있는지
    add(data,ms,key){ let n=0; for(const u of units(data)){ const t=u[0]&31; if(t===7) sps??=u.slice(); else if(t===8) pps??=u.slice(); else { parts.push(u32(u.length),u.slice()); n+=u.length+4; } } size.push(n); time.push(Math.round(ms*RATE/1000)); if(key) keys.push(size.length); total+=n; },
    get bytes(){ return total; },
    done(){
      const dur=time.reduce((a,b)=>a+b,0), runs=[]; for(const t of time) runs.at(-1)?.[1]===t?runs.at(-1)[0]++:runs.push([1,t]);
      const turn=many([0x10000,0,0,0,0x10000,0,0,0,0x40000000]), ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
      const avc1=box('avc1',z(6),u16(1),z(16),u16(w),u16(h),u32(0x480000),u32(0x480000),z(4),u16(1),z(32),u16(24),u16(0xffff),box('avcC',u8(1,sps[1],sps[2],sps[3],0xff,0xe1),u16(sps.length),sps,u8(1),u16(pps.length),pps),box('colr',str('nclx'),u16(1),u16(1),u16(1),u8(0)));
      // moov를 앞에 두어 다 받기 전에도 재생된다. 그림은 한 덩어리로 둔다
      const moov=at=>box('moov',full('mvhd',0,z(8),u32(RATE),u32(dur),u32(0x10000),u16(0x100),z(10),turn,z(24),u32(2)),
        box('trak',full('tkhd',3,z(8),u32(1),z(4),u32(dur),z(16),turn,u32(w*65536),u32(h*65536)),
          box('mdia',full('mdhd',0,z(8),u32(RATE),u32(dur),u16(0x55c4),z(2)),full('hdlr',0,z(4),str('vide'),z(12),str('photojam\0')),
            box('minf',full('vmhd',1,z(8)),box('dinf',full('dref',0,u32(1),full('url ',1))),
              box('stbl',full('stsd',0,u32(1),avc1),full('stts',0,u32(runs.length),many(runs.flat())),full('stss',0,u32(keys.length),many(keys)),full('stsc',0,many([1,1,size.length,1])),full('stsz',0,u32(0),u32(size.length),many(size)),full('stco',0,u32(1),u32(at)))))));
      return new Blob([ftyp,moov(ftyp.length+moov(0).length+8),u32(total+8),str('mdat'),...parts],{type:'video/mp4'}); },
  };
};
}

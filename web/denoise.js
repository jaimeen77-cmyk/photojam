// AI 노이즈 제거: 원본을 조각내 모델에 넣고, 원본과의 차이만 텍스처에 모은다. 세기는 셰이더가 곱하므로 막대가 바로 듣는다.
{
const S=.25, LAP=32; // 차이값의 최대 크기(밝게 한 뒤 기준), 조각끼리 겹치는 폭
self.PhotoDenoise = {
  SCALE:S,
  // RAW는 어둡게 기록되어 있어서 화면에 보이는 밝기로 올려 모델에 넣고, 차이값을 다시 내린다
  gain:E=>2**(E.base/2.4),
  // read(x,y,w,h): 지우개가 손대기 전의 원본 픽셀
  async run(E,read,{tile=512,signal,progress}){
    const W=E.w, H=E.h, w=Math.min(tile,W), h=Math.min(tile,H), k=this.gain(E);
    const cuts=(n,t)=>{ const a=[]; for(let i=0;;i+=t-LAP){ if(i+t>=n){ a.push(Math.max(0,n-t)); return a; } a.push(i); } }, xs=cuts(W,w), ys=cuts(H,h), all=xs.length*ys.length;
    E.startRes(S/k); let done=0;
    for(const y of ys) for(const x of xs){
      const px=read(x,y,w,h), n=w*h, inp=new Float32Array(n*3);
      for(let i=0;i<n;i++) for(let c=0;c<3;c++) inp[c*n+i]=Math.max(0,Math.min(1,px[i*4+c]*k));
      const keep=inp.slice(), out=Object.values(await photoAI.run('denoise',{inp:{data:inp,dims:[1,3,h,w]}},{signal}))[0].data;
      signal?.throwIfAborted();
      const old=x||y?E.readRes(x,y,w,h):null, d=new Uint8Array(n*4);
      for(let j=0,i=0;j<h;j++) for(let q=0;q<w;q++,i++){ // 앞 조각과 겹치는 왼쪽과 위쪽은 서서히 넘어간다
        const m=Math.min(x?(q+.5)/LAP:1,y?(j+.5)/LAP:1,1);
        for(let c=0;c<3;c++){ const v=128+127*Math.max(-1,Math.min(1,(out[c*n+i]-keep[c*n+i])/S)); d[i*4+c]=(m<1?old[i*4+c]*(1-m)+v*m:v)+.5; } d[i*4+3]=255; }
      E.writeRes(x,y,w,h,d); progress?.(++done/all);
    }
  },
  // 차이값을 압축해 두었다가 같은 사진을 다시 열 때 쓴다
  async pack(E,read){
    const w=E.w, h=E.h, R=64; let y=0;
    const rows=new ReadableStream({pull(c){ if(y>=h) return c.close(); const n=Math.min(R,h-y), d=read(0,y,w,n), o=new Uint8Array(w*n*3); for(let i=0,j=0;i<d.length;i+=4){ o[j++]=d[i]; o[j++]=d[i+1]; o[j++]=d[i+2]; } y+=n; c.enqueue(o); }});
    return new Response(rows.pipeThrough(new CompressionStream('gzip'))).blob();
  },
  async unpack(E,blob){
    const w=E.w, h=E.h, R=64, src=E.src; E.startRes(S/this.gain(E)); const res=E.res;
    const rd=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader(), d=new Uint8Array(w*R*4).fill(255); let y=0, n=0, j=0;
    for(;;){ const {done,value}=await rd.read(); if(E.src!==src||E.res!==res){ rd.cancel().catch(()=>{}); throw new DOMException('취소','AbortError'); } if(done) break;
      for(let i=0;i<value.length;i++){ d[j++]=value[i]; if(++n===3){ n=0; j++; if(j===d.length||(y*w+j/4)===w*h){ const m=j/4/w; E.writeRes(0,y,w,m,d.subarray(0,w*m*4)); y+=m; j=0; } } } }
    if(y!==h) throw new Error('cache');
  },
};
}

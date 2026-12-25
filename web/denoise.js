// AI 노이즈 제거: 원본을 조각내 모델에 넣고, 원본과의 차이만 텍스처에 모은다. 세기는 셰이더가 곱하므로 막대가 바로 듣는다.
{
const S=.25, LAP=32; // 차이값의 최대 크기(밝게 한 뒤 기준), 조각끼리 겹치는 폭
// 모델은 노이즈가 적고 어두운 조각에서 값이 폭주해 격자무늬를 그릴 때가 있다. 제대로 지웠으면 어디서든 이웃한 픽셀의 차이가 줄어든다. 32픽셀 칸 가운데 하나라도 늘었으면 폭주한 것이다
const B=32, wild=(a,d,w,h)=>{
  for(let y0=0;y0<h;y0+=B) for(let x0=0;x0<w;x0+=B){ let was=0, now=0, m=0; const y1=Math.min(h,y0+B), x1=Math.min(w,x0+B);
    for(let c=0;c<3;c++) for(let y=y0;y<y1;y++) for(let x=x0,i=(c*h+y)*w+x0;x<x1;x++,i++){ if(!x||!y) continue; m++;
      const p=a[i]-a[i-1], q=a[i]-a[i-w], r=p+d[i]-d[i-1], s=q+d[i]-d[i-w]; was+=p*p+q*q; now+=r*r+s*s; }
    if(!(Math.sqrt(now/m)<=Math.sqrt(was/m)+.1/255)) return true; }
  return false; };
// 멀쩡한 결과에도 어두운 곳에는 모델이 남기는 4픽셀 간격의 옅은 줄이 있다. 4픽셀씩 떨어진 이웃 9x9개의 평균에서 그 자리 4x4의 평균을 빼면 줄만 남으므로, 그것을 덜어 낸다
function smooth(d,w,h){
  // 가로(step 1)나 세로(step w)로 평균을 낸다. gap 4: 같은 자리끼리 앞뒤 네 개씩, gap 1: 이어진 네 픽셀
  const mean=(a,n,step,gap)=>{ const o=new Float32Array(a.length); for(let i=0;i<a.length;i++){ const x=step===1?i%w:(i/w|0)%h, from=gap===1?Math.max(0,Math.min(n-4,x-1)):Math.max(x%4,x-16), to=Math.min(n-1,gap===1?from+3:x+16); let s=0, m=0; for(let k=from,j=i+(from-x)*step;k<=to;k+=gap,j+=gap*step){ s+=a[j]; m++; } o[i]=s/m; } return o; };
  const f=mean(mean(d,w,1,4),h,w,4), m=mean(mean(f,w,1,1),h,w,1); for(let i=0;i<d.length;i++) d[i]-=f[i]-m[i]; return d;
}
self.PhotoDenoise = {
  // 기억해 둔 결과의 이름표. 계산 방법을 바꾸면 숫자를 올린다. 0.6.72까지의 결과에는 격자무늬가 남아 있을 수 있어 다시 계산한다
  tag:sig=>sig+'|n2',
  // 조각 하나의 차이값. 폭주하면 밝게 해서 다시 해 보고, 그래도 안 되면 그 조각은 원본 그대로 둔다. a: 0~1의 픽셀, 색마다 따로
  async tile(a,w,h,signal){
    for(const g of [1,2,4,8]){
      const out=Object.values(await photoAI.run('denoise',{inp:{data:g>1?a.map(v=>Math.min(1,v*g)):a.slice(),dims:[1,3,h,w]}},{signal}))[0].data, d=new Float32Array(a.length); signal?.throwIfAborted();
      for(let i=0;i<d.length;i++) d[i]=(out[i]/g-a[i])*(g>1?Math.max(0,Math.min(1,(1-a[i]*g)*8)):1); // 밝게 해서 넘친 곳은 원본으로 서서히 넘어간다
      if(!wild(a,d,w,h)) return smooth(d,w,h); }
    return new Float32Array(a.length);
  },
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
      const out=await this.tile(inp,w,h,signal);
      const old=x||y?E.readRes(x,y,w,h):null, d=new Uint8Array(n*4);
      for(let j=0,i=0;j<h;j++) for(let q=0;q<w;q++,i++){ // 앞 조각과 겹치는 왼쪽과 위쪽은 서서히 넘어간다
        const m=Math.min(x?(q+.5)/LAP:1,y?(j+.5)/LAP:1,1);
        for(let c=0;c<3;c++){ const v=128+127*Math.max(-1,Math.min(1,out[c*n+i]/S)); d[i*4+c]=(m<1?old[i*4+c]*(1-m)+v*m:v)+.5; } d[i*4+3]=255; }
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

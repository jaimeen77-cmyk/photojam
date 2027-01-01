// AI 노이즈 제거: 원본을 조각내 모델에 넣고, 원본과의 차이만 텍스처에 모은다. 세기는 셰이더가 곱하므로 막대가 바로 듣는다.
{
const S=.25, LAP=32; // 차이값의 최대 크기(밝게 한 뒤 기준), 조각끼리 겹치는 폭
// 모델은 노이즈가 적고 어두운 조각에서 값이 폭주해 격자무늬를 그릴 때가 있다. 제대로 지웠으면 어디서든 이웃한 픽셀의 차이가 줄어든다. 차이가 늘어난 32픽셀 칸을 폭주한 칸으로 보고 그 자리(왼쪽 위)를 모은다
const B=32, wild=(a,d,w,h)=>{ const bad=[];
  for(let y0=0;y0<h;y0+=B) for(let x0=0;x0<w;x0+=B){ let was=0, now=0, m=0; const y1=Math.min(h,y0+B), x1=Math.min(w,x0+B);
    for(let c=0;c<3;c++) for(let y=y0;y<y1;y++) for(let x=x0,i=(c*h+y)*w+x0;x<x1;x++,i++){ if(!x||!y) continue; m++;
      const p=a[i]-a[i-1], q=a[i]-a[i-w], r=p+d[i]-d[i-1], s=q+d[i]-d[i-w]; was+=p*p+q*q; now+=r*r+s*s; }
    if(!(Math.sqrt(now/m)<=Math.sqrt(was/m)+.1/255)) bad.push([x0,y0]); }
  return bad; };
// 폭주한 칸에서는 0, 거기서 한 칸 떨어진 곳까지 서서히 1이 되는 값
const apart=(bad,w,h)=>{ const k=new Float32Array(w*h).fill(1);
  for(const [x0,y0] of bad) for(let y=Math.max(0,y0-B);y<Math.min(h,y0+2*B);y++) for(let x=Math.max(0,x0-B);x<Math.min(w,x0+2*B);x++) k[y*w+x]=Math.min(k[y*w+x],Math.max(x0-x,x-x0-B+1,y0-y,y-y0-B+1,0)/B);
  return k; };
// 멀쩡한 결과에도 어두운 곳에는 모델이 남기는 4픽셀 간격의 옅은 줄이 있다. 노이즈를 지운 그림에서 둘레 4x4의 평균을 빼고, 4픽셀씩 떨어진 이웃 9x9개를 평균하면 줄만 남으므로 그것을 덜어 낸다
// 글자나 물체의 테두리처럼 크게 변하는 픽셀은 평균에 넣지 않는다. 넣으면 테두리를 따라 없던 줄이 여러 겹 생긴다
const FAINT=5/255;
function smooth(a,d,w,h){
  // 가로(step 1)나 세로(step w)로 평균을 낸다. gap 4: 같은 자리끼리 앞뒤 네 개씩, gap 1: 이어진 네 픽셀
  const line=(a,n,step,gap)=>{ const o=new Float32Array(a.length); for(let i=0;i<a.length;i++){ const x=step===1?i%w:(i/w|0)%h, from=gap===1?Math.max(0,Math.min(n-4,x-1)):Math.max(x%4,x-16), to=Math.min(n-1,gap===1?from+3:x+16); let s=0, m=0; for(let k=from,j=i+(from-x)*step;k<=to;k+=gap,j+=gap*step){ s+=a[j]; m++; } o[i]=s/m; } return o; };
  const mean=(a,gap)=>line(line(a,w,1,gap),h,w,gap), v=d.map((q,i)=>q+a[i]), m=mean(v,1), use=v.map((q,i)=>Math.abs(q-m[i])<FAINT?1:0);
  const f=mean(v.map((q,i)=>(q-m[i])*use[i]),4), part=mean(use,4); for(let i=0;i<f.length;i++) f[i]/=Math.max(part[i],1/3); // 남은 이웃이 적으면 그만큼만 덜어 낸다
  const g=mean(f,1); for(let i=0;i<d.length;i++) d[i]-=f[i]-g[i]; return d;
}
// 넓은 곳의 평균. 가로와 세로로 앞뒤 R픽셀씩, 두 번 해서 부드럽게 한다
const R=24, wide=(a,w,h)=>{ const run=(a,n,step)=>{ const o=new Float32Array(a.length); for(let k=0;k<a.length/n;k++){ const at=step===1?k*w:k; let s=0, m=0; for(let x=0;x<Math.min(R,n);x++){ s+=a[at+x*step]; m++; } for(let x=0;x<n;x++){ if(x+R<n){ s+=a[at+(x+R)*step]; m++; } if(x-R>0){ s-=a[at+(x-R-1)*step]; m--; } o[at+x*step]=s/m; } } return o; };
  for(let i=0;i<2;i++) a=run(run(a,w,1),h,w); return a; };
self.PhotoDenoise = {
  // 기억해 둔 결과의 이름표. 계산 방법을 바꾸면 숫자를 올린다. 0.6.72까지의 결과에는 격자무늬가 남아 있을 수 있고, n2에는 덜 지운 조각과 테두리를 따라 생긴 줄이 있을 수 있고, n3에는 굵은 노이즈를 지우는 값이 없어 다시 계산한다
  tag:sig=>sig+'|n4',
  // 막대의 값(0~100)을 차이값에 곱할 세기로 바꾼다. 그대로 곱하면 50에서 노이즈가 절반이나 남아 약해 보이므로, 앞쪽에서 빨리 세지게 한다. 25는 76%, 50은 97%, 100은 모두 지운다
  power:v=>1-(1-Math.max(0,Math.min(100,v||0))/100)**5,
  // 굵은 노이즈의 밝기를 지우는 세기. 결도 조금 뭉개지므로 막대만큼만 더한다
  deep:v=>Math.max(0,Math.min(100,v||0))/100,
  // 조각 하나의 차이값. 폭주하면 밝게 해서 다시 해 보고, 그래도 안 되면 원본 그대로 둔다. a: 0~1의 픽셀, 색마다 따로
  // 밝게 하면 밝은 곳은 지우지 못한다. 그래서 몇 칸만 폭주했으면 그 둘레만 다시 하고 나머지는 처음 결과를 쓴다. 많이 폭주했으면 조각 전체를 믿지 않는다
  async tile(a,w,h,signal){
    const sum=new Float32Array(a.length), n=w*h; let left=null; // left: 아직 채우지 못한 몫. 처음에는 어디나 1
    for(const g of [1,2,4,8]){
      const out=Object.values(await photoAI.run('denoise',{inp:{data:g>1?a.map(v=>Math.min(1,v*g)):a.slice(),dims:[1,3,h,w]}},{signal}))[0].data, d=new Float32Array(a.length); signal?.throwIfAborted();
      for(let i=0;i<d.length;i++) d[i]=(out[i]/g-a[i])*(g>1?Math.max(0,Math.min(1,(1-a[i]*g)*8)):1); // 밝게 해서 넘친 곳은 원본으로 서서히 넘어간다
      const bad=wild(a,d,w,h).filter(([x,y])=>{ if(!left) return true; for(let j=y;j<Math.min(h,y+B);j++) for(let i=x;i<Math.min(w,x+B);i++) if(left[j*w+i]>0) return true; return false; });
      if(bad.length>Math.ceil(w/B)*Math.ceil(h/B)*.05) continue;
      const k=apart(bad,w,h); left??=new Float32Array(n).fill(1);
      for(let i=0;i<n;i++){ const t=left[i]*k[i]; if(!t) continue; for(let c=0;c<3;c++) sum[c*n+i]+=d[c*n+i]*t; left[i]-=t; }
      if(!bad.length) break; }
    return left?smooth(a,sum,w,h):sum;
  },
  // 굵은 노이즈: 카메라가 만든 JPG처럼 이웃한 픽셀끼리 뭉개진 얼룩은 모델이 무늬로 보고 남긴다. 한 번 지운 그림을 절반으로 줄이면 얼룩이 잘아져서 모델이 알아본다
  // 색은 결을 해치지 않으므로 d에 바로 더하고, 밝기는 따로 돌려준다
  async coarse(a,d,w,h,signal){
    const n=w*h, W=w>>1, H=h>>1, m=W*H, Y=new Float32Array(n); if(W<32||H<32) return Y;
    const s=new Float32Array(m*3); for(let c=0;c<3;c++) for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const i=(c*h+y*2)*w+x*2; let v=0; for(const j of [i,i+1,i+w,i+w+1]) v+=Math.max(0,Math.min(1,a[j]+d[j])); s[(c*H+y)*W+x]=v/4; }
    const e=await this.tile(s,W,H,signal), L=new Float32Array(m); for(let i=0;i<m;i++) L[i]=e[i]*.2126+e[m+i]*.7152+e[2*m+i]*.0722;
    for(let y=0;y<h;y++){ const v=Math.max(0,Math.min(H-1,(y-.5)/2)), y0=Math.floor(v), fy=v-y0, p=y0*W, q=Math.min(H-1,y0+1)*W;
      for(let x=0;x<w;x++){ const u=Math.max(0,Math.min(W-1,(x-.5)/2)), x0=Math.floor(u), fx=u-x0, x1=Math.min(W-1,x0+1), at=(t,o)=>(t[o+p+x0]*(1-fx)+t[o+p+x1]*fx)*(1-fy)+(t[o+q+x0]*(1-fx)+t[o+q+x1]*fx)*fy, l=at(L,0), i=y*w+x; Y[i]=l; for(let c=0;c<3;c++) d[c*n+i]+=at(e,c*m)-l; } }
    return Y;
  },
  // 모델은 어두운 회색을 조금 붉게 만든다. 노이즈를 지워도 넓은 곳의 색과 밝기는 그대로여야 하므로, 차이값의 넓은 평균을 뺀다
  level(d,w,h){ const n=w*h; for(let c=0;c<d.length/n;c++){ const p=d.subarray(c*n,c*n+n), m=wide(p,w,h); for(let i=0;i<n;i++) p[i]-=m[i]; } return d; },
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
      const out=await this.tile(inp,w,h,signal), low=await this.coarse(inp,out,w,h,signal); this.level(out,w,h); this.level(low,w,h);
      const old=x||y?E.readRes(x,y,w,h):null, d=new Uint8Array(n*4);
      for(let j=0,i=0;j<h;j++) for(let q=0;q<w;q++,i++){ // 앞 조각과 겹치는 왼쪽과 위쪽은 서서히 넘어간다
        const m=Math.min(x?(q+.5)/LAP:1,y?(j+.5)/LAP:1,1);
        for(let c=0;c<4;c++){ const v=128+127*Math.max(-1,Math.min(1,(c<3?out[c*n+i]:low[i])/S)); d[i*4+c]=(m<1?old[i*4+c]*(1-m)+v*m:v)+.5; } } // 투명도 자리에는 굵은 노이즈의 밝기를 둔다
      E.writeRes(x,y,w,h,d); progress?.(++done/all);
    }
  },
  // 차이값을 압축해 두었다가 같은 사진을 다시 열 때 쓴다. 그 사이 다른 사진을 열어도 끝까지 저장한다. er: 그 사진의 지우개
  async pack(E,er){
    const w=E.w, h=E.h, R=64, tex=E.res, on=er.on, free=E.hold(tex), read=(...a)=>{ if(E.gl.isContextLost()) throw new Error('context'); return er.before('res',...a,tex,on); }; let y=0;
    const rows=new ReadableStream({pull(c){ if(y>=h) return c.close(); const n=Math.min(R,h-y), d=read(0,y,w,n); y+=n; c.enqueue(d); }});
    try{ return await new Response(rows.pipeThrough(new CompressionStream('gzip'))).blob(); } finally{ free(); }
  },
  async unpack(E,blob){
    const w=E.w, h=E.h, R=64, src=E.src; E.startRes(S/this.gain(E)); const res=E.res;
    const rd=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader(), d=new Uint8Array(w*R*4); let y=0, j=0;
    for(;;){ const {done,value}=await rd.read(); if(E.src!==src||E.res!==res){ rd.cancel().catch(()=>{}); throw new DOMException('취소','AbortError'); } if(done) break;
      for(let i=0;i<value.length;i++){ d[j++]=value[i]; if(j===d.length||y*w*4+j===w*h*4){ const m=j/4/w; E.writeRes(0,y,w,m,d.subarray(0,j)); y+=m; j=0; } } }
    if(y!==h) throw new Error('cache');
  },
};
}

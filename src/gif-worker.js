// 사진들을 받아 움직이는 GIF로 압축한다(web/make-movie.js가 부른다). 사진마다 색 256개를 고르고, 띠가 보이지 않게 색을 흩뿌린다
import { GIFEncoder, quantize } from 'gifenc';
let W, H, ms, loop; const list=[];
function dither(px, pal) {
  const near=new Int16Array(32768).fill(-1), out=new Uint8Array(W*H), K=.8; let cur=new Float32Array((W+2)*3), next=new Float32Array((W+2)*3);
  const find=(r,g,b)=>{ let best=0, d=1e9; for(let i=0;i<pal.length;i++){ const p=pal[i], a=r-p[0], c=g-p[1], e=b-p[2], q=a*a*.3+c*c*.59+e*e*.11; if(q<d){ d=q; best=i; } } return best; };
  const lim=v=>v<0?0:v>255?255:v;
  for(let y=0,i=0;y<H;y++){ for(let x=0;x<W;x++,i++){ const o=(x+1)*3, r=lim(px[i*4]+cur[o]), g=lim(px[i*4+1]+cur[o+1]), b=lim(px[i*4+2]+cur[o+2]), k=(r>>3)<<10|(g>>3)<<5|b>>3; let n=near[k]; if(n<0) n=near[k]=find(r,g,b); out[i]=n;
      const p=pal[n]; for(let c=0;c<3;c++){ const e=((c?c>1?b:g:r)-p[c])*K; cur[o+3+c]+=e*.4375; next[o-3+c]+=e*.1875; next[o+c]+=e*.3125; next[o+3+c]+=e*.0625; } }
    [cur,next]=[next,cur]; next.fill(0); }
  return out;
}
function run(d) {
  if(d.W){ ({W,H,ms,loop}=d); return {}; }
  if(d.px){ const palette=quantize(d.px,256,{format:'rgb565'}); list.push({palette,index:dither(d.px,palette)}); return {}; }
  const gif=GIFEncoder({initialCapacity:1<<22}), seq=d.back&&list.length>2?[...list,...list.slice(1,-1).reverse()]:list;
  for(const {palette,index} of seq) gif.writeFrame(index,W,H,{palette,delay:ms,repeat:loop});
  gif.finish(); return {gif:gif.bytes()};
}
onmessage=e=>{ let r; try{ r=run(e.data); }catch(x){ return postMessage({error:x.message}); } postMessage(r,r.gif?[r.gif.buffer]:[]); };

// 사진들을 받아 MP4로 압축한다(make-movie.js가 부른다). 멈춰 있는 동안은 1초에 다섯 장, 넘어가는 동안은 서른 장을 넣는다
importScripts('mp4.js');
let x, at, mp4, W, H, speed, was=null;
const QP=21, HOLD=200, STEP=1000/30;
const put=px=>new Uint8Array(x.memory.buffer,at,W*H*4).set(px);
function one(ms,key,fresh){ const p=x.frame(key?1:0,QP,speed,fresh?1:0); if(!p) throw new Error('h264'); mp4.add(new Uint8Array(x.memory.buffer,p,x.length()),ms,key); if(mp4.bytes>1.9e9) throw new Error('memory'); }
async function run(d){
  if(d.wasm){ ({W,H,speed}=d); x=(await WebAssembly.instantiate(d.wasm)).instance.exports; at=x.start(W,H); if(!at) throw new Error('memory'); mp4=self.PhotoMp4(W,H); return {}; }
  if(d.px){ const px=d.px; let left=d.ms;
    if(was&&d.fade){ const n=Math.max(1,Math.round(d.fade/STEP)); for(let i=1;i<=n;i++){ const o=new Uint8Array(x.memory.buffer,at,W*H*4), k=Math.round(i/(n+1)*256); for(let j=0;j<o.length;j++) o[j]=was[j]+((px[j]-was[j])*k>>8); one(STEP,false,true); left-=STEP; } }
    put(px); for(let i=0;left>1;i++){ const ms=left<HOLD*1.5?left:HOLD; one(ms,!i,!i); left-=ms; } was=px; return {}; }
  return {blob:mp4.done()};
}
onmessage=e=>run(e.data).then(r=>postMessage(r),x=>postMessage({error:x.message}));

// 초점 합성, HDR, 파노라마의 작업자. 화면이 멈추지 않게 따로 돈다. 부르는 쪽은 combine.js
//   사진은 need로 한 장씩 받아 쓰고 바로 버린다. 처음에 작은 크기로 모두 한 번(맞추기와 미리보기), 만들 때 큰 크기로 한 번씩 더 받는다
//   받는 것: {start:{kind,n,phone,mem}}, {preview:설정}, {make:설정}, {frame:번호,bitmap|error}. 보내는 것: {need,edge,like}(like: 나중에 받을 큰 크기), {step:[글,0~1]}, {view,note}, {done,w,h,note}, {error}
importScripts('align.js','stack.js','hdr.js','pano.js');
{
const S=PhotoStack, A=PhotoAlign, Q=PhotoPano, D=PhotoHdr;
let kind='', n=0, small=[], edge=1400, room={}, plan=null, asked=null, line=Promise.resolve();
const step=(t,p)=>postMessage({step:[t,p]}), fail=t=>Object.assign(new Error(t),{say:true});
const ask=(need,edge)=>new Promise((ok,no)=>{ asked={ok,no}; postMessage({need,edge,like:Math.round(Math.sqrt(room.frame*1.5))}); });
const board=(w,h)=>{ const c=new OffscreenCanvas(w,h), x=c.getContext('2d',{willReadFrequently:true}); if(!x) throw new Error('canvas'); x.imageSmoothingQuality='high'; return [c,x]; };
function pixels(b,most){ const f=Math.min(1,most/Math.max(b.width,b.height)), w=Math.max(1,Math.round(b.width*f)), h=Math.max(1,Math.round(b.height*f)), [c,x]=board(w,h); x.fillStyle='#fff'; x.fillRect(0,0,w,h); x.drawImage(b,0,0,w,h); b.close(); const d=x.getImageData(0,0,w,h); c.width=c.height=0; return {w,h,d:d.data}; }
// 큰 결과를 몇백 줄씩 채워 JPEG로 만든다. fill(색들,첫 줄,줄 수)
async function save(W,H,fill,q=.95){ const [c,x]=board(W,H); for(let y=0;y<H;y+=256){ const h=Math.min(256,H-y), d=new ImageData(W,h); fill(d.data,y,h); x.putImageData(d,0,y); } const b=await c.convertToBlob({type:'image/jpeg',quality:q}); c.width=c.height=0; return b; }

async function start(o){ ({kind,n}=o); const {phone,mem}=o; // mem: 기기의 메모리(GB). 만들 크기(픽셀 수)를 여기에 맞춘다
  room=phone?{frame:mem>4?16e6:10e6,out:mem>4?20e6:12e6,side:12000}:{frame:mem>=8?6e7:2.4e7,out:mem>=8?8e7:4e7,side:30000};
  edge=Math.max(500,Math.min(1400,Math.floor(Math.sqrt((phone?2.4e7:7e7)/n*1.4)))); small=[]; for(let i=0;i<n;i++){ step('사진을 읽는 중이에요 ('+(i+1)+'/'+n+')',i/n*.6); small.push(pixels(await ask(i,edge),edge)); }
  if(kind!=='pano'){ const t='사진을 서로 맞추는 중이에요', hdr=kind==='hdr', how=hdr?'밝기만':'초점만', say=k=>step(t,.6+k/n*.3); step(t,.6); const on=hdr?D.line(small,say):{at:S.line(small,say),ref:n>>1}, {at}=on, used=at.flatMap((p,i)=>p?[i]:[]); if(used.length<2) throw fail('사진들이 서로 맞지 않아요. 같은 자리에서 '+how+' 바꿔 찍은 사진을 골라 주세요.');
    const s=small[on.ref], box=S.common(at,s.w,s.h); if(box[2]-box[0]<.3||box[3]-box[1]<.3) throw fail('사진들이 겹치는 곳이 너무 좁아요. 같은 자리에서 '+how+' 바꿔 찍은 사진을 골라 주세요.'); plan={at,used,box,w:s.w,h:s.h,gain:at.map(()=>[1,1,1]),ref:on.ref,pick:null,alike:hdr&&on.spread<12}; }
  else { const t='겹치는 곳을 찾는 중이에요', pano=Q.solvePano(small,p=>step(t,.6+p*.3)); if(pano.used.length<2) throw fail('사진끼리 이어지는 곳을 찾지 못했어요. 옆 사진과 30%쯤 겹치게 찍은 사진을 골라 주세요.'); plan={pano,used:pano.used,shapes:new Map()}; } }
const note=()=>{ const out=n-plan.used.length, same=plan.alike?'사진들의 밝기가 거의 같아서 합쳐도 달라지는 것이 적어요.':''; if(!out) return same; const l=Array.from({length:n},(_,i)=>i).filter(i=>!plan.used.includes(i)).map(i=>i+1+'번째'); return (kind!=='pano'?'다른 사진과 맞지 않는 ':'이어지지 않는 ')+(l.length>4?l.length+'장':l.join(', ')+' 사진')+'은 뺐어요.'+(same&&' '+same); };

/* 초점 합성 */
const feather=(o,k)=>Math.max(.3,(.5+(o.soft??25)*.12)*k); // 1500px 사진에서 0.5~12.5px
// i번 사진을 기준 사진에 맞춰 놓는다. k: 맞출 때 쓴 작은 사진의 몇 배인지. x0, y0: 잘라 낸 자리
function place(x,b,i,k,W,H,x0,y0,full){ const q=A.invert(plan.at[i]), c=1+q.a; x.setTransform(1,0,0,1,0,0); x.fillStyle='#000'; x.fillRect(0,0,W,H); const z=full.w/b.width; x.setTransform(c*z,q.b*z,-q.b*z,c*z,full.w/2+q.x*k-x0,full.h/2+q.y*k-y0); x.drawImage(b,-b.width/2,-b.height/2); x.setTransform(1,0,0,1,0,0); }
function measure(x,W,H,k,CW,CH){ const E=new Float32Array(CW*CH); for(let y=1;y<H-1;y+=256){ const m=Math.min(256,H-1-y), d=x.getImageData(0,y-1,W,m+2); S.sharp(d.data,W,m+2,k,E,CW,y-1,1,m); } return E; }
// 모든 사진을 두 번 본다: 어디가 또렷한지 재고, 고른 대로 섞는다. draw(i): 맞춰 놓은 i번 사진이 담긴 캔버스의 그리기 도구
async function fuse(draw,W,H,k,o,say){ const {used,gain}=plan, cell=Math.max(1,Math.ceil(Math.max(W,H)/1600)), CW=Math.ceil(W/cell), CH=Math.ceil(H/cell), z=Math.max(CW,CH)/1500; let pick=o.pick;
  if(!pick){ pick=new S.Pick(CW,CH); for(let q=0;q<used.length;q++){ say?.(0,q); pick.add(used[q],measure(await draw(used[q],0),W,H,cell,CW,CH),4*z); } pick.tidy(); }
  const acc=new Uint16Array(W*H*3);
  for(let q=0;q<used.length;q++){ const i=used[q], m=pick.weight(i,feather(o,z)); say?.(1,q); if(!m) continue; const x=await draw(i,1), g=gain[i];
    for(let y0=0;y0<H;y0+=256){ const rows=Math.min(256,H-y0), d=x.getImageData(0,y0,W,rows).data;
      for(let r=0;r<rows;r++){ const v=Math.max(0,Math.min(CH-1,(y0+r+.5)/cell-.5)), J=v|0, f=v-J, a=J*CW, b=Math.min(CH-1,J+1)*CW; let p=r*W*4, t=(y0+r)*W*3;
        for(let X=0;X<W;X++,p+=4,t+=3){ const u=Math.max(0,Math.min(CW-1,(X+.5)/cell-.5)), I=u|0, e=u-I, K=I<CW-1?I+1:I, w=((m[a+I]*(1-e)+m[a+K]*e)*(1-f)+(m[b+I]*(1-e)+m[b+K]*e)*f)*256; if(w<.05) continue;
          acc[t]=Math.min(65280,acc[t]+Math.min(255,d[p]*g[0])*w+.5); acc[t+1]=Math.min(65280,acc[t+1]+Math.min(255,d[p+1]*g[1])*w+.5); acc[t+2]=Math.min(65280,acc[t+2]+Math.min(255,d[p+2]*g[2])*w+.5); } } } }
  return {pick,fill(d,y,h){ for(let t=y*W*3,p=0;p<W*h*4;t+=3,p+=4){ d[p]=acc[t]/256; d[p+1]=acc[t+1]/256; d[p+2]=acc[t+2]/256; d[p+3]=255; } }}; }
const span=(w,h)=>{ const [a,b,c,d]=plan.box, x=Math.ceil(a*w)+1, y=Math.ceil(b*h)+1; return [x,y,Math.max(1,Math.floor(c*w)-1-x),Math.max(1,Math.floor(d*h)-1-y)]; };

/* HDR */
// 모든 사진을 두 번 본다: 칸마다의 색을 모아 섞고(hdr.js), 칸보다 잔 무늬를 섞은 비율대로 더한다. 칸이 한 픽셀이면 한 번으로 끝난다
async function merge(draw,W,H,k,o,say){ const {used}=plan, cell=Math.max(1,Math.ceil(Math.max(W,H)/(room.side>2e4?1600:1100))), CW=Math.ceil(W/cell), CH=Math.ceil(H/cell); let mix=o.pick;
  if(!mix){ const l=[]; for(let q=0;q<used.length;q++){ say?.(0,q); const x=await draw(used[q],0), t=new Float64Array(CW*CH*3);
      for(let y0=0;y0<H;y0+=256){ const rows=Math.min(256,H-y0), d=x.getImageData(0,y0,W,rows).data; for(let y=0,p=0;y<rows;y++){ const r=((y0+y)/cell|0)*CW; for(let X=0;X<W;X++,p+=4){ const c=(r+(X/cell|0))*3; t[c]+=d[p]; t[c+1]+=d[p+1]; t[c+2]+=d[p+2]; } } }
      const c=new Uint16Array(t.length); for(let y=0,p=0;y<CH;y++) for(let X=0;X<CW;X++){ const z=256/((Math.min(H,(y+1)*cell)-y*cell)*(Math.min(W,(X+1)*cell)-X*cell)); for(let e=0;e<3;e++,p++) c[p]=t[p]*z+.5; } l.push({c}); }
    mix=new D.Mix(l,used.indexOf(plan.ref),CW,CH); }
  say?.(1,0); mix.run(o); const {out}=mix, fine=mix.gain/64, acc=cell>1?new Int16Array(W*H*3):null;
  // 한 줄에서 칸의 값을 부드럽게 이어 읽을 자리
  const col=new Int32Array(W), colf=new Float32Array(W); for(let X=0;X<W;X++){ const u=Math.max(0,Math.min(CW-1,(X+.5)/cell-.5)), I=Math.min(Math.max(0,CW-2),u|0); col[X]=I; colf[X]=CW>1?u-I:0; }
  const nx=CW>1?1:0, rowAt=y=>{ const v=Math.max(0,Math.min(CH-1,(y+.5)/cell-.5)), J=Math.min(Math.max(0,CH-2),v|0); return [J*CW,CH>1?J*CW+CW:0,CH>1?v-J:0]; };
  if(acc) for(let q=0;q<used.length;q++){ say?.(1,q); const m=mix.weight[q], c=mix.l[q].c, x=await draw(used[q],1);
    for(let y0=0;y0<H;y0+=256){ const rows=Math.min(256,H-y0), d=x.getImageData(0,y0,W,rows).data;
      for(let r=0,p=0;r<rows;r++){ const [a,b,f]=rowAt(y0+r); let t=(y0+r)*W*3; for(let X=0;X<W;X++,p+=4,t+=3){ const I=col[X], e=colf[X], A=a+I, B=b+I, k0=(1-e)*(1-f), k1=e*(1-f), k2=(1-e)*f, k3=e*f, w=(m[A]*k0+m[A+nx]*k1+m[B]*k2+m[B+nx]*k3)*64; if(w<.06) continue;
          for(let z=0;z<3;z++) acc[t+z]+=Math.round((d[p+z]-(c[A*3+z]*k0+c[(A+nx)*3+z]*k1+c[B*3+z]*k2+c[(B+nx)*3+z]*k3)/256)*w); } } } }
  return {pick:mix,fill(d,y,h){ for(let r=0,p=0;r<h;r++){ const [a,b,f]=rowAt(y+r); let t=(y+r)*W*3; for(let X=0;X<W;X++,p+=4,t+=3){ const I=col[X], e=colf[X]; for(let z=0;z<3;z++){ const o=out[z]; d[p+z]=(o[a+I]*(1-e)+o[a+I+nx]*e)*(1-f)+(o[b+I]*(1-e)+o[b+I+nx]*e)*f+(acc?acc[t+z]*fine:0); } d[p+3]=255; } } }}; }

/* 초점 합성과 HDR: 맞춰 놓고 섞기 */
const blend=(...a)=>(kind==='hdr'?merge:fuse)(...a);
async function stackView(o){ const {w,h}=plan, [x0,y0,W,H]=span(w,h), [c,x]=board(W,H), draw=i=>{ const s=small[i], [t,g]=board(s.w,s.h); g.putImageData(new ImageData(s.d,s.w,s.h),0,0); const b=t.transferToImageBitmap(); place(x,b,i,1,W,H,x0,y0,{w,h}); b.close(); return x; };
  // 찍는 동안 밝기가 조금씩 달라졌으면 가운데 사진에 맞춘다. 초점이 달라도 평균 밝기는 거의 같다
  if(!plan.pick&&kind==='stack'){ const mean=plan.at.map((p,i)=>{ if(!p) return null; const d=draw(i).getImageData(0,0,W,H).data, v=[1,1,1]; for(let q=0;q<d.length;q+=28) for(let c=0;c<3;c++) v[c]+=d[q+c]; return v; }), ref=mean[n>>1]; plan.gain=mean.map(v=>v?v.map((a,c)=>Math.max(.75,Math.min(1.33,ref[c]/a))):null); }
  const r=await blend(draw,W,H,1,{...o,pick:plan.pick}); plan.pick=r.pick; const d=new ImageData(W,H); r.fill(d.data,0,H); c.width=c.height=0; return d; }
async function stackMake(o){ const most=Math.round(Math.sqrt(room.frame*1.5)), {used}=plan, blobs=[]; let W,H,x0,y0,full=null,k,c,x;
  const find=kind==='hdr'?'밝기를 견주는 중이에요 (':'또렷한 곳을 찾는 중이에요 ('; if(!plan.pick&&kind==='stack') await stackView(o); // 밝기를 맞출 값을 구한다
  const draw=async(i,turn)=>{ if(turn){ const b=await createImageBitmap(blobs[i]); x.drawImage(b,0,0); b.close(); return x; }
    const b=await ask(i,most); if(!full){ const f=Math.min(1,most/Math.max(b.width,b.height)); full={w:Math.round(b.width*f),h:Math.round(b.height*f)}; k=full.w/plan.w; [x0,y0,W,H]=span(full.w,full.h); [c,x]=board(W,H); }
    place(x,b,i,k,W,H,x0,y0,full); b.close(); blobs[i]=await c.convertToBlob({type:'image/jpeg',quality:.98}); return x; }; // 맞춰 놓은 것을 잠시 JPEG로 갖고 있으면 원본을 다시 받지 않아도 된다
  // 결과의 크기는 첫 사진을 받아야 알 수 있다
  const first=used[0]; step(find+'1/'+used.length+')',0); await draw(first,0); const early=x;
  const r=await blend((i,turn)=>!turn&&i===first?early:draw(i,turn),W,H,k,{...o,pick:null},(t,q)=>step((t?'합치는 중이에요 (':find)+(q+1)+'/'+used.length+')',(t?.65:0)+(q+(t?0:1))/used.length*(t?.3:.65)));
  c.width=c.height=0; step('저장할 파일을 만드는 중이에요',.96); return {blob:await save(W,H,r.fill),w:W,h:H}; }

/* 파노라마 */
function shaped(o){ const k=o.shape||'auto'; if(!plan.shapes.has(k)){ const lay=Q.layout(plan.pano,small,k); plan.shapes.set(k,{lay,sm:Q.seams(plan.pano,lay,small,room.side>2e4?9e5:6e5)}); } return plan.shapes.get(k); }
const cut=(o,sm)=>{ if(o.edge==='keep') return [0,0,sm.W,sm.H]; const [x,y,w,h]=Q.inner(sm), m=w>20&&h>20?1:0; return [x+m,y+m,w-2*m,h-2*m]; }; // 칸의 가장자리에 빈틈이 남지 않게 한 칸 더 자른다
function panoView(o){ const {sm}=shaped(o), [x,y,w,h]=cut(o,sm), d=new ImageData(w,h); for(let j=0,p=0;j<h;j++) for(let i=0;i<w;i++,p+=4){ const q=(y+j)*sm.W+x+i, no=sm.at[q]===255; for(let c=0;c<3;c++) d.data[p+c]=no?255:sm.mix[q*3+c]+sm.fix[q*3+c]; d.data[p+3]=255; } return d; }
async function panoMake(o){ const {lay,sm}=shaped(o), [cx,cy,cw,ch]=cut(o,sm), {used}=plan; let W=0, H=0, s=0, most=Math.round(Math.sqrt(room.frame*1.5)), acc=null, sub=null; const {fix}=sm;
  for(let q=0;q<used.length;q++){ const i=used[q]; step('이어 붙이는 중이에요 ('+(q+1)+'/'+used.length+')',q/used.length*.94); const b=await ask(i,most);
    if(!acc){ const L=Math.min(most,Math.max(b.width,b.height)), full=lay.f*L/2, bw=cw/sm.s, bh=ch/sm.s, f=Math.min(1,Math.sqrt(room.out/(bw*bh))/full,room.side/Math.max(bw,bh)/full); s=full*f; most=Math.ceil(L*f); W=Math.max(1,Math.floor(bw*s)); H=Math.max(1,Math.floor(bh*s));
      const u=lay.box[0]+cx/sm.s, v=lay.box[1]+cy/sm.s; sub={...lay,box:[u,v,u+bw,v+bh]}; acc=new Uint16Array(W*H*4); }
    const m=sm.own(used.indexOf(i)); if(!m){ b.close(); continue; } const src=pixels(b,most), g=sm.gain[q], z=sm.s/s, SW=sm.W, SH=sm.H;
    // 이 사진이 쓰이는 칸과 그 둘레만 계산한다
    const near=new Uint8Array(SW*SH); for(let y=0;y<SH;y++) for(let x=0;x<SW;x++) if(m[y*SW+x]>0) for(let b=Math.max(0,y-1);b<=Math.min(SH-1,y+1);b++) for(let a=Math.max(0,x-1);a<=Math.min(SW-1,x+1);a++) near[b*SW+a]=1;
    const cell=(x,y)=>{ const u=cx+(x+.5)*z|0, v=cy+(y+.5)*z|0; return near[v*SW+u]; };
    Q.warp(plan.pano,sub,i,src,s,W,H,(at,R,G,B)=>{ const x=at%W, y=at/W|0, u=Math.max(0,cx+(x+.5)*z-.5), v=Math.max(0,cy+(y+.5)*z-.5), I=u|0, J=v|0, e=u-I, f=v-J, K=I<SW-1?1:0, T=J<SH-1?SW:0, p=J*SW+I, w=((m[p]*(1-e)+m[p+K]*e)*(1-f)+(m[p+T]*(1-e)+m[p+T+K]*e)*f)*255; if(w<.05) return;
      const t=at*4; R*=g[0]; G*=g[1]; B*=g[2]; acc[t]+=(R<0?0:R>255?255:R)*w+.5; acc[t+1]+=(G<0?0:G>255?255:G)*w+.5; acc[t+2]+=(B<0?0:B>255?255:B)*w+.5; acc[t+3]+=w*128+.5; },cell); }
  step('저장할 파일을 만드는 중이에요',.95); const z=sm.s/s;
  const blob=await save(W,H,(d,y0,h)=>{ for(let y=0,p=0;y<h;y++){ const v=Math.max(0,cy+(y0+y+.5)*z-.5), J=Math.min(sm.H-1,v|0), f=v-J, a=J*sm.W, b=Math.min(sm.H-1,J+1)*sm.W; for(let x=0;x<W;x++,p+=4){ const t=((y0+y)*W+x)*4, k=acc[t+3]/128; d[p+3]=255; if(k<8){ d[p]=d[p+1]=d[p+2]=255; continue; }
      const u=Math.max(0,cx+(x+.5)*z-.5), I=Math.min(sm.W-1,u|0), e=u-I, K=Math.min(sm.W-1,I+1); for(let c=0;c<3;c++) d[p+c]=acc[t+c]/k+(fix[(a+I)*3+c]*(1-e)+fix[(a+K)*3+c]*e)*(1-f)+(fix[(b+I)*3+c]*(1-e)+fix[(b+K)*3+c]*e)*f; } } }); return {blob,w:W,h:H}; }

const JOBS={start,async preview(o){ step('미리보기를 만드는 중이에요',.93); const d=kind==='pano'?panoView(o):await stackView(o); postMessage({view:d,note:note()},[d.data.buffer]); },async make(o){ const r=kind==='pano'?await panoMake(o):await stackMake(o); postMessage({done:r.blob,w:r.w,h:r.h,note:note()}); }};
onmessage=({data:d})=>{ if('frame' in d){ const a=asked; asked=null; return d.bitmap?a?.ok(d.bitmap):a?.no(Object.assign(new Error(d.error),{say:d.say})); }
  const [job]=Object.keys(d); line=line.then(()=>JOBS[job](d[job])).then(()=>job==='start'&&postMessage({ready:true}),e=>postMessage({error:e.message||String(e),say:!!e.say})); };
}

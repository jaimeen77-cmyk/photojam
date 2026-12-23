// 적목현상: 누른 곳 둘레에서 빨간 눈동자를 찾아 P.eyes에 자리를 둔다. 색을 바꾸는 일은 engine.js의 srcAt이 하므로 원본 픽셀은 그대로다.
// 눈: {id, x, y(원본 0~1), rx, ry(긴 변이 1인 단위의 눈동자 반지름), size, dark(0~100)}
{
const MAX=16;
// (u,v) 둘레 R(원본 px) 안에서 눈동자를 찾는다. 없으면 null
function find(E,u,v,R){
  let lv=0; while(2*R/2**(lv+1)>=150&&Math.min(E.w,E.h)>>(lv+1)>0) lv++;
  const W=Math.max(1,E.w>>lv), H=Math.max(1,E.h>>lv), cx=u*W, cy=v*H, r=Math.max(4,R/2**lv), x0=Math.max(0,Math.floor(cx-r)), y0=Math.max(0,Math.floor(cy-r)), w=Math.min(W,Math.ceil(cx+r))-x0, h=Math.min(H,Math.ceil(cy+r))-y0; if(w<3||h<3) return null;
  // 붉은 정도: 빨강이 다른 색보다 얼마나 센지의 비율이라, 어둡게 기록된 RAW에서도 같은 값이 나온다
  const px=E.readSrc(x0,y0,w,h,lv), n=w*h, s=new Float32Array(n), inside=[]; let top=0; for(let i=0;i<n;i++) top=Math.max(top,px[i*4]);
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i++){ const a=px[i*4], b=Math.max(px[i*4+1],px[i*4+2]); if(Math.hypot(x+x0+.5-cx,y+y0+.5-cy)>r) continue; s[i]=a>top*.12?Math.max(0,(a-b)/a):0; inside.push(s[i]); }
  inside.sort((a,b)=>a-b); const mid=inside[inside.length>>1], hot=inside[Math.max(0,inside.length-1-Math.max(2,Math.round(inside.length*.003)))], cut=Math.max(.3,(mid+hot)/2); if(hot<.34||hot-mid<.12) return null;
  // 이어진 덩어리 가운데 누른 곳에 가깝고 둥근 것을 고른다
  const seen=new Uint8Array(n); let best=null;
  for(let q=0;q<n;q++){ if(seen[q]||s[q]<cut) continue; const l=[q]; seen[q]=1; let a=w,b=h,c=0,d=0,sx=0,sy=0,rim=0;
    for(let j=0;j<l.length;j++){ const i=l[j], x=i%w, y=(i/w)|0; a=Math.min(a,x); c=Math.max(c,x); b=Math.min(b,y); d=Math.max(d,y); sx+=x; sy+=y; if(Math.hypot(x+x0+.5-cx,y+y0+.5-cy)>r-1.5) rim++;
      for(const [k,ok] of [[i-1,x>0],[i+1,x<w-1],[i-w,y>0],[i+w,y<h-1]]) if(ok&&!seen[k]&&s[k]>=cut){ seen[k]=1; l.push(k); } }
    const bw=c-a+1, bh=d-b+1, m=l.length; if(m<4||rim>Math.sqrt(m)||bw/bh>2.6||bh/bw>2.2||m/(bw*bh)<.4) continue;
    const far=Math.hypot(sx/m+x0+.5-cx,sy/m+y0+.5-cy)/r, score=Math.sqrt(m)*Math.exp(-far*far*3); if(!best||score>best.score) best={score,x:(a+c+1)/2+x0,y:(b+d+1)/2+y0,rx:bw/2,ry:bh/2}; }
  if(!best) return null; const L=Math.max(W,H), f=v=>+v.toFixed(6); return {x:f(best.x/W),y:f(best.y/H),rx:f(best.rx/L),ry:f(best.ry/L)};
}

self.PhotoRedEye = ({E,get,place,loaded,say,paint,commit}) => {
  const $=id=>document.getElementById(id), stage=$('stage'), svg=$('eyeLayer'); let on=false, sel=null, drag=null;
  const eye=()=>get().eyes.find(e=>e.id===sel)||null, at=e=>{ const r=stage.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top]; };
  const src=([x,y])=>{ const {box,dpr}=place(); return E.toSrc(get(),(x*dpr-box.x)/box.w,(y*dpr-box.y)/box.h); };
  const scr=(u,v)=>{ const {box,dpr}=place(), [x,y]=E.fromSrc(get(),u,v); return [(box.x+x*box.w)/dpr,(box.y+y*box.h)/dpr]; };
  // 눈동자의 테두리를 화면에 옮긴 점들. 사진을 돌리거나 기울여도 맞는다
  const ring=e=>{ const L=Math.max(E.w,E.h), k=PhotoRedEye.grow(e); return Array.from({length:32},(_,i)=>scr(e.x+Math.cos(i*Math.PI/16)*e.rx*k*L/E.w,e.y+Math.sin(i*Math.PI/16)*e.ry*k*L/E.h)); };
  function lay(){ const show=on&&loaded(); svg.toggleAttribute('hidden',!show); if(!show) return;
    svg.innerHTML=get().eyes.map(e=>`<path class="${e.id===sel?'cur':''}" d="M${ring(e).map(p=>p.map(v=>v.toFixed(1)).join()).join('L')}Z"/>`).join('')+(drag?`<circle class="find" cx="${drag.p[0]}" cy="${drag.p[1]}" r="${drag.r}"/>`:''); }
  const near=p=>get().eyes.map(e=>{ const [x,y]=scr(e.x,e.y), r=Math.max(...ring(e).map(q=>Math.hypot(q[0]-x,q[1]-y))); return {e,d:Math.hypot(p[0]-x,p[1]-y),r:Math.max(16,r)}; }).filter(q=>q.d<=q.r).sort((a,b)=>a.d-b.d)[0]?.e;
  function add(p,r){ const c=src(p), q=src([p[0]+r,p[1]]); if([...c,...q].some(isNaN)||c.some(v=>v<0||v>1)) return;
    const f=find(E,...c,Math.hypot((q[0]-c[0])*E.w,(q[1]-c[1])*E.h)); if(!f) return say('빨간 눈동자를 찾지 못했어요. 확대한 뒤 눈동자 가운데를 눌러 보세요.',5000);
    const P=get(), L=Math.max(E.w,E.h), old=P.eyes.find(e=>Math.hypot((e.x-f.x)*E.w,(e.y-f.y)*E.h)<Math.max(e.rx,e.ry)*L); if(old){ sel=old.id; sync(); return lay(); }
    if(P.eyes.length>=MAX) return say('한 사진에서 눈은 '+MAX+'개까지 고칠 수 있어요.',4000);
    sel=Math.random().toString(36).slice(2,10); P.eyes=[...P.eyes,{id:sel,...f,size:50,dark:50}]; commit(); }
  const pointer={
    down(e,count){ if(!on||!loaded()||e.button>0) return; if(count>1){ drag=null; return lay(); } drag={id:e.pointerId,p:at(e),r:34}; lay(); }, // 두 손가락은 확대와 이동
    move(e){ if(drag?.id!==e.pointerId) return false; const p=at(e), d=Math.hypot(p[0]-drag.p[0],p[1]-drag.p[1]); if(d>10||drag.far){ drag.far=true; drag.r=Math.max(10,d); } lay(); return true; },
    up(e){ if(drag?.id!==e.pointerId) return; const d=drag; drag=null; if(e.type!=='pointercancel'){ const hit=!d.far&&near(d.p); if(hit){ sel=hit.id; sync(); } else add(d.p,d.r); } lay(); },
  };
  for(const [id,k] of [['eyeSize','size'],['eyeDark','dark']]){ const r=$(id), set=v=>{ const P=get(); P.eyes=P.eyes.map(e=>e.id===sel?{...e,[k]:v}:e); $(id+'N').textContent=v; };
    r.oninput=()=>{ set(+r.value); paint(); }; r.onchange=()=>commit(); PhotoSlider(r.parentElement,r,()=>{ set(50); commit(); }); }
  $('eyeDrop').onclick=()=>{ const P=get(); P.eyes=P.eyes.filter(e=>e.id!==sel); sel=P.eyes.at(-1)?.id||null; commit(); };
  $('eyeClear').onclick=()=>{ get().eyes=[]; commit(); };
  function sync(){ const l=get().eyes; if(!eye()) sel=l.at(-1)?.id||null; const e=eye(); $('eyeClear').disabled=!l.length; $('eyeEdit').hidden=!e;
    $('eyeInfo').textContent=l.length?'눈 '+l.length+'개를 고쳤어요.'+(l.length>1?' 사진에서 눈을 누르면 따로 조절할 수 있어요.':''):''; if(e) for(const [id,k] of [['eyeSize','size'],['eyeDark','dark']]){ $(id).value=e[k]; $(id+'N').textContent=e[k]; } lay(); }
  return { pointer, lay, sync, get on(){ return on; }, show(v){ if(on===v) return; on=v; drag=null; document.body.classList.toggle('eyes',v); sync(); lay(); } };
};
// 찾은 눈동자보다 조금 넓게 고친다. 크기 50이면 찾은 크기의 1.2배다. engine.js의 uEye와 같은 식이다
PhotoRedEye.grow=e=>.65+e.size*.0112;
PhotoRedEye.find=find; PhotoRedEye.MAX=MAX;
}

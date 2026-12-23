// 적용한 보정 목록(왼쪽의 작업 단추를 누르면 폴더창 자리에 크게 나온다): 기본값에서 바뀐 것을 한 줄씩 보여 주고, 고른 것만 없앤다. 처음 적용한 것이 맨 아래에 있고 새로 적용한 것이 위로 쌓인다.
// 적용한 순서는 P.log(줄 이름의 목록)에 두어서 실행 취소와 다시 열기에서도 그대로다. 줄은 P에서 바로 만들므로 P.log가 없거나 모자라도 된다
{
const TONE=['어두운 영역','중간 톤','밝은 영역','전체'], CURVE={m:'곡선',r:'곡선: 빨강',g:'곡선: 녹색',b:'곡선: 파랑'};
// 막대에 적힌 이름만으로는 무엇인지 알기 어려운 것들
const NAME={cvh:'곡선: 밝은 영역',cvl:'곡선: 밝음',cvd:'곡선: 어두움',cvs:'곡선: 어두운 영역',cv1:'곡선: 어두운 쪽 경계',cv2:'곡선: 가운데 경계',cv3:'곡선: 밝은 쪽 경계',
  gbl:'색 보정: 혼합',gbal:'색 보정: 균형',crs:'곡선: 채도 미세 조정',ai:'AI 노이즈 제거',nl:'노이즈 감소: 광도',nc:'노이즈 감소: 색상',fp:'언저리 제거: 보라색',fg:'언저리 제거: 녹색',
  cst:'원색 보정: 어두운 영역 색조',...Object.fromEntries(['빨강','녹색','파랑'].flatMap((t,i)=>[[`c${i}h`,`원색 보정: ${t} 색조`],[`c${i}s`,`원색 보정: ${t} 채도`]]))};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// 막대에 딸려 있지만 화면에서는 따로 놓인 값들
const WITH={atm:['att'],lga:['lgt'],sra:['sun']};

// defs: 막대(app.js의 DEF), subs: 막대에 딸려서 함께 한 줄이 되는 막대들, unturn(P): 돌린 것을 되돌리기, flip(P): 좌우 반전, camera(이름): 프로필의 표시 이름, opened(): 열거나 닫았을 때
self.PhotoApplied = ({E,get,zero,defs,subs,unturn,flip,camera,person,place,loaded,commit,opened}) => {
  const $=id=>document.getElementById(id), box=$('applied'), list=$('appliedList'), svg=$('spotLayer'), body=document.body, Z=zero(), kids=k=>[...subs[k]||[],...WITH[k]||[]], under=new Set(Object.keys(subs).flatMap(kids));
  const sliders=Object.values(defs).flat().filter(([k])=>!/^g\d[hsl]$/.test(k)&&!['pv','ph'].includes(k)&&!under.has(k));
  let shown='', spot=null, rows=[];
  const num=v=>(v>0?'+':v<0?'−':'')+Math.abs(+v.toFixed(2));

  // 지금 적용된 줄들. id: P.log에 적는 이름, off(P): 이 줄만 없애기, at: 사진에서의 자리(지우개, 적목)
  function read(P){
    const out=[], add=(id,name,value,off,at)=>out.push({id,name,value,off,at}), reset=(...ks)=>P=>{ for(const k of ks) P[k]=zero()[k]; }, far=(...ks)=>ks.some(k=>!same(P[k],Z[k]));
    if(P.cam) add('cam','카메라 프로필',camera(P.cam),reset('cam'));
    if(P.bw) add('bw','흑백','',reset('bw'));
    for(const [k,label] of sliders){ const l=[k,...kids(k)]; if(far(...l)) add(k,NAME[k]||label,num(P[k]),reset(...l)); }
    for(const c of Object.keys(P.curve||{})) add('curve.'+c,CURVE[c],'',P=>{ const {[c]:_,...rest}=P.curve; P.curve=Object.keys(rest).length?rest:null; });
    TONE.forEach((t,i)=>{ const l=['h','s','l'].map(c=>`g${i}${c}`); if(far(...l)) add('g'+i,'색 보정: '+t,'',reset(...l)); });
    // 색마다 한 줄. 앞의 색을 지워도 줄의 이름이 바뀌지 않게 고른 색으로 이름을 붙인다
    { const n={}; (P.pts||[]).forEach((c,i)=>{ const id='pt.'+c.rgb, again=n[id]=(n[id]||0)+1; add(id+(again>1?'#'+again:''),'포인트 색상 '+(i+1),'',P=>{ P.pts=P.pts.filter((_,j)=>j!==i); }); }); }
    if(P.sr) add('sr','슈퍼 해상도','',reset('sr')); if(P.rd) add('rd','RAW 세부 정보','',reset('rd'));
    if(P.lens) add('lens','렌즈 교정','',reset('lens')); if(P.ca) add('ca','색수차 제거','',reset('ca'));
    if(P.rot) add('rot','회전',(P.rot>2?-90:P.rot*90)+'°',unturn); if(P.flip) add('flip','좌우 반전','',flip);
    if(far('pv','ph','pf')) add('tilt','원근','',reset('pv','ph','pf')); if(far('crop')) add('crop','자르기','',reset('crop'));
    P.masks.forEach(m=>add('mask.'+m.id,m.name,m.off?'꺼짐':'',P=>{ P.masks=P.masks.filter(q=>q.id!==m.id); }));
    P.erase.forEach((e,i)=>add('erase.'+e.id,(e.ai?'생성형 지우기 ':'지우개 ')+(i+1),'',P=>{ P.erase=P.erase.filter(q=>q.id!==e.id); },[{r:e.r,p:e.p},...e.more||[]]));
    P.eyes.forEach((e,i)=>add('eye.'+e.id,'적목현상 '+(i+1),'',P=>{ P.eyes=P.eyes.filter(q=>q.id!==e.id); },[{r:Math.max(e.rx,e.ry)*PhotoRedEye.grow(e),p:[e.x,e.y]}]));
    for(const [k,name,value] of person.rows(P)) add('person.'+k,'인물수정: '+name,value==null?'':num(value),()=>person.drop(k));
    return out;
  }
  // 줄의 순서를 고친다. 남아 있는 줄은 제자리에 두고 새로 생긴 줄을 뒤에 붙인다
  const order=(log,P)=>{ const now=read(P).map(r=>r.id), old=(log||[]).filter(id=>now.includes(id)); return [...old,...now.filter(id=>!old.includes(id))]; };

  function sync(){
    const P=get(), by=new Map(loaded()?read(P).map(r=>[r.id,r]):[]); rows=(P.log||[]).filter(id=>by.has(id)).map(id=>by.get(id)).reverse();
    $('appliedCount').textContent=$('appliedMark').textContent=rows.length||''; $('appliedNone').hidden=rows.length>0;
    const s=JSON.stringify(rows.map(r=>[r.id,r.name,r.value])); if(s===shown) return; const top=rows[0]?.id, fresh=top&&!shown.includes(JSON.stringify(top)); shown=s;
    const at=[...list.children].findIndex(d=>d.contains(document.activeElement)); if(!rows.some(r=>r.id===spot)) point(null);
    list.replaceChildren(...rows.map(r=>{ const li=document.createElement('li'), n=document.createElement(r.at?'button':'span'), v=document.createElement('span'), x=document.createElement('button');
      n.className='nm'; n.textContent=n.title=r.name; v.className='v'; v.textContent=r.value; x.type='button'; x.className='rm'; x.textContent='×'; x.title=r.name+' 지우기'; x.setAttribute('aria-label',x.title); li.append(n,v,x);
      x.onclick=()=>{ point(null); r.off(get()); commit(); };
      if(r.at){ n.type='button'; n.title=r.name+'의 자리 보기'; n.onclick=()=>point(r.id); li.onpointerenter=li.onfocusin=()=>point(r.id); li.onpointerleave=e=>{ if(e.pointerType==='mouse') point(null); }; li.onfocusout=()=>point(null); }
      return li; }));
    if(fresh) list.scrollTop=0;
    if(at>=0) (list.children[Math.min(at,rows.length-1)]?.querySelector('.rm')||list).focus({preventScroll:true}); // 글쇠로 이어서 지울 수 있게
  }

  /* 지우개와 적목현상은 이름만으로 구별할 수 없어서 고른 줄의 자리를 사진에 보여 준다 */
  function point(id){ if(spot===id) return; spot=id; lay(); }
  function lay(){
    const r=spot&&rows.find(r=>r.id===spot); svg.toggleAttribute('hidden',!r); if(!r) return;
    const {box:b,dpr,crop}=place(), L=Math.max(E.w,E.h), scr=(u,v)=>{ const [x,y]=E.fromSrc(get(),u,v,crop); return [(b.x+x*b.w)/dpr,(b.y+y*b.h)/dpr]; };
    svg.innerHTML=r.at.map(({r,p})=>{ const q=[]; for(let i=0;i<p.length;i+=2) q.push(scr(p[i],p[i+1])); const [x,y]=scr(p[0]+r*L/E.w,p[1]), w=Math.max(8,2*Math.hypot(x-q[0][0],y-q[0][1])); if(q.length===1) q.push([q[0][0]+.01,q[0][1]]);
      return `<path d="M${q.map(a=>a.map(n=>n.toFixed(2)).join(' ')).join('L')}" stroke-width="${w.toFixed(1)}"/>`; }).join('');
  }

  const open=on=>{ body.classList.toggle('appliedOn',on); $('appliedBtn').setAttribute('aria-expanded',on); if(!on) point(null); opened?.(); };
  $('appliedBtn').onclick=()=>open(!body.classList.contains('appliedOn')); $('appliedClose').onclick=()=>{ open(false); $('appliedBtn').focus(); };
  return { order, sync, lay, open, close(){ if(!body.classList.contains('appliedOn')||!$('appliedClose').offsetParent) return false; open(false); return true; } };
};
}

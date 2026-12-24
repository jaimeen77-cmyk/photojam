// 자르기 상자 안에 보여 주는 구도 안내선. 사진에는 들어가지 않고, 고른 구도와 방향은 이 기기에 기억한다.
// 선은 가로세로 0~1인 칸에서 만들어 돌리거나 뒤집은 뒤 상자 크기에 맞춰 늘린다. 그래서 어떤 비율로 잘라도 상자에 꽉 찬다
{
const KEY='photojam-compose', G=2/(1+Math.sqrt(5)), ROUND=.5523; // G: 황금비(0.618), ROUND: 4분의 1 원을 그리는 베지어 값
const KINDS=[['none','끄기'],['thirds','3분할'],['golden','황금비'],['spiral','피보나치'],['triangle','삼각형'],['diagonal','대각선'],['center','중앙'],['grid','격자']];
const cross=l=>l.flatMap(v=>[[[v,0],[v,1]],[[0,v],[1,v]]]); // 같은 자리의 세로선과 가로선
// 피보나치 나선: 남은 칸에서 정사각형을 왼쪽, 위, 오른쪽, 아래 차례로 잘라 내며 그 안에 4분의 1 원을 잇는다. 점이 넷인 선은 곡선이다
function spiral(){ const out=[]; let x=0, y=0, w=1, h=1;
  for(let i=0;i<9;i++){ const k=i%4, wide=k%2===0, s=(wide?w:h)*G, X=k===2?x+w-s:x, Y=k===3?y+h-s:y, R=X+(wide?s:w), B=Y+(wide?h:s);
    const [a,b,q]=[[[X,B],[R,Y],[X,Y]],[[X,Y],[R,B],[R,Y]],[[R,Y],[X,B],[R,B]],[[R,B],[X,Y],[X,B]]][k], to=p=>[p[0]+(q[0]-p[0])*ROUND,p[1]+(q[1]-p[1])*ROUND];
    out.push([[[R,Y],[R,B]],[[X,B],[R,B]],[[X,Y],[X,B]],[[X,Y],[R,Y]]][k],[a,to(a),to(b),b]);
    if(wide){ if(k===0) x+=s; w-=s; } else { if(k===1) y+=s; h-=s; } }
  return out; }
// w, h: 상자 크기. 삼각형은 대각선에 나머지 두 모서리에서 직각으로 내린 선이라 상자의 비율에 따라 달라진다
function lines(kind,w,h){ const t=h*h/(w*w+h*h);
  return {thirds:()=>cross([1/3,2/3]),golden:()=>cross([1-G,G]),spiral,triangle:()=>[[[0,1],[1,0]],[[0,0],[t,1-t]],[[1,1],[1-t,t]]],
    diagonal:()=>[[[0,0],[1,1]],[[0,1],[1,0]]],center:()=>cross([.5]),grid:()=>cross([1,2,3,4,5].map(i=>i/6))}[kind]?.()||[]; }
// turn: 시계 방향으로 90도씩 돌린 횟수, flip: 좌우로 뒤집었는지. 뒤집은 다음 돌린다
function path({kind,turn,flip},w,h){ const at=([x,y])=>{ if(flip) x=1-x; for(let i=0;i<turn;i++) [x,y]=[1-y,x]; return (x*w).toFixed(1)+' '+(y*h).toFixed(1); };
  // 삼각형은 두 가지 방향뿐이다. 직각이 유지되도록 돌리기를 뒤집기로 바꾼다
  if(kind==='triangle'){ flip=(turn+flip)%2; turn=0; }
  return lines(kind,w,h).map(l=>{ const [a,...r]=l.map(at); return 'M'+a+(r.length>1?'C':'L')+r.join(' '); }).join(''); }

self.PhotoCompose=({box,list,turns})=>{
  const svg=box.querySelector('svg'), [spinBtn,flipBtn]=turns.children, set={kind:'thirds',turn:0,flip:0}; let w=0, h=0;
  try{ const o=JSON.parse(localStorage.getItem(KEY)); if(KINDS.some(k=>k[0]===o.kind)) set.kind=o.kind; if([0,1,2,3].includes(o.turn)) set.turn=o.turn; set.flip=o.flip?1:0; }catch{}
  const btns=KINDS.map(([k,t])=>{ const b=document.createElement('button'); b.type='button'; b.textContent=t; b.dataset.c=k; b.onclick=()=>change({kind:k}); list.append(b); return b; });
  function show(){ for(const b of btns){ const on=b.dataset.c===set.kind; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); }
    turns.hidden=!['spiral','triangle'].includes(set.kind); flipBtn.hidden=set.kind!=='spiral'; draw(); }
  function draw(){ if(!(w>0&&h>0)) return; svg.setAttribute('viewBox',`0 0 ${w} ${h}`); const d=path(set,w,h); for(const p of svg.children) p.setAttribute('d',d); }
  function change(o){ Object.assign(set,o); try{ localStorage.setItem(KEY,JSON.stringify(set)); }catch{} show(); }
  // 뒤집은 다음 돌리므로, 돌려 놓은 모습에서 좌우로 뒤집으려면 돌린 방향도 반대로 한다
  const spin=()=>{ if(!turns.hidden) change({turn:(set.turn+1)%4}); }, mirror=()=>change({flip:1-set.flip,turn:(4-set.turn)%4});
  spinBtn.onclick=spin; flipBtn.onclick=mirror; show();
  return { spin, next(){ const i=KINDS.findIndex(k=>k[0]===set.kind); change({kind:KINDS[(i+1)%KINDS.length][0]}); },
    lay(a,b){ if(a!==w||b!==h){ w=a; h=b; draw(); } } }; // 자르기 상자의 크기(px)가 바뀔 때
};
}

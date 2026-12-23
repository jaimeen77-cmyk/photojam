// 보정 전후 비교. line: 한 사진 위에서 선을 끌어 왼쪽은 보정 전, 오른쪽은 보정 후. pair: 보정 전 사진과 보정 후 사진을 나란히.
// 보정 전 그림은 자리나 자르기가 바뀔 때만 그려서 #was에 옮겨 둔다. 막대를 움직이는 동안에는 보정 후만 다시 그리고, 선을 끄는 동안에는 아무것도 다시 그리지 않는다
{
self.PhotoCompare=({stage,view,paint})=>{
  const $=id=>document.getElementById(id), was=$('was'), line=$('cmpLine'), tags=[$('tagWas'),$('tagNow')], btns={line:$('cmpLineBtn'),pair:$('cmpPairBtn')}, clamp=(a,b,v)=>Math.max(a,Math.min(b,v));
  let mode='', cut=.5, key='', src=null, off=[0,0], span=[0,1]; // cut: 보이는 사진에서 선의 자리(0~1), off: 보정 후 칸이 시작하는 곳, span: 보이는 사진의 왼쪽 끝과 오른쪽 끝(px)
  function set(m){ mode=mode===m?'':m; key=''; for(const k in btns){ btns[k].classList.toggle('on',mode===k); btns[k].setAttribute('aria-pressed',mode===k); } paint(); }
  for(const k in btns) btns[k].onclick=()=>set(k);

  function place(){
    const [a,b]=span, x=a+cut*(b-a); line.style.left=x+'px'; line.setAttribute('aria-valuenow',Math.round(cut*100)); was.style.clipPath=`inset(0 calc(100% - ${x}px) 0 0)`;
    tags[0].style.visibility=x-a<tags[0].offsetWidth+16?'hidden':''; tags[1].style.visibility=b-x<tags[1].offsetWidth+16?'hidden':'';
  }
  const move=v=>{ cut=clamp(0,1,v); place(); };
  line.onpointerdown=e=>{ if(e.button>0) return; e.preventDefault(); line.setPointerCapture(e.pointerId); const from=cut, x=e.clientX; line.onpointermove=v=>{ if(v.pointerId===e.pointerId) move(from+(v.clientX-x)/(span[1]-span[0])); }; };
  line.onpointerup=line.onpointercancel=()=>{ line.onpointermove=null; };
  line.ondblclick=()=>move(.5);
  line.onkeydown=e=>{ const v={ArrowLeft:cut-.02,ArrowRight:cut+.02,Home:0,End:1}[e.key]; if(v===undefined||e.ctrlKey||e.metaKey) return; e.preventDefault(); e.stopPropagation(); move(v); };

  return {
    get mode(){ return mode; }, set, close(){ if(!mode) return false; set(mode); return true; },
    // 사진을 놓을 칸(기기 픽셀). o: 사진 크기, bot: 아래 단추의 자리. 늘 좌우로 나누고, 휴대폰처럼 좁고 긴 화면에서만 더 크게 보이면 위아래로 나눈다
    room(W,H,o,side,bot,on){
      off=[0,0]; if(!on||mode!=='pair') return {x:0,y:0,w:W,h:H,bot};
      const w=W>>1, h=(H-bot+side)>>1, fit=(a,b)=>Math.min((a-2*side)/o.w,b/o.h);
      if(W<H&&stage.clientWidth<560&&fit(W,h-2*side)>fit(w,H-side-bot)){ off=[0,h]; return {x:0,y:h,w:W,h,bot:side}; }
      off=[w,0]; return {x:w,y:0,w:W-w,h:H,bot};
    },
    // 보정 후 칸 밖(보정 전 칸)을 가리켰으면 보정 후 칸의 같은 자리로 옮긴다. x, y: 사진 칸에서의 자리(기기 픽셀)
    over:(x,y)=>[x<off[0]?x+off[0]:x,y<off[1]?y+off[1]:y],
    // on: 비교를 보여 줄 때인지, sig: 이 값이 같으면 보정 전 그림도 같다, draw(): 보정 전을 view의 box 자리에 그리기
    lay({on,box,dpr,W,H,sig,photo,draw}){
      const m=on?mode:''; stage.dataset.cmp=m; was.hidden=!m; line.hidden=m!=='line'; for(const t of tags) t.hidden=!m; if(!m){ if(was.width>1) was.width=was.height=1; key=''; src=null; return; }
      const [ox,oy]=off, w=m==='pair'&&ox?ox:W, h=m==='pair'&&oy?oy:H, k=JSON.stringify([m,box,W,H,ox,oy,sig]);
      if(k!==key||photo!==src){ draw(); was.width=w; was.height=h; was.getContext('2d').drawImage(view,ox,oy,w,h,0,0,w,h); was.style.width=w/dpr+'px'; was.style.height=h/dpr+'px'; key=k; src=photo; }
      const l=Math.max(ox,box.x)/dpr, r=Math.min(W,box.x+box.w)/dpr, t=Math.max(oy,box.y)/dpr, b=Math.min(H,box.y+box.h)/dpr;
      tags[0].style.left=l-ox/dpr+8+'px'; tags[0].style.top=t-oy/dpr+8+'px'; tags[1].style.top=t+8+'px';
      if(m==='line'){ span=[l,r]; line.style.top=t+'px'; line.style.height=b-t+'px'; tags[1].style.left='auto'; tags[1].style.right=W/dpr-r+8+'px'; place(); }
      else { was.style.clipPath=''; tags[1].style.right='auto'; tags[1].style.left=l+8+'px'; for(const g of tags) g.style.visibility=''; }
    },
  };
};
}

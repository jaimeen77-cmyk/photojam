// 확대 비율: 지금 원본의 몇 %로 보고 있는지 보여 주고 고르게 한다. 적용한 보정 위의 줄과 사진 위의 작은 칸(#zoomChip)이 같은 값을 보여 준다
// const z=PhotojamZoom(go); go(비율): 1이 100%, 0이면 화면에 맞춤. z.show(비율, 맞춤인지, 못 바꿀 때인지)
{
const STEPS=[6,12,25,33,50,66,100,200,300,400,800,1600];
self.PhotojamZoom=go=>{
  const picks=[...document.querySelectorAll('.zoomNow')], btns=[...document.querySelectorAll('.zoomBar button')]; let was='';
  for(const s of picks){
    // 목록에 없는 비율(예: 47%)은 숨긴 칸에 적어서 보여 준다
    const now=new Option('–','now'), steps=STEPS.map(n=>new Option(n+'%',n/100)), line=()=>document.createElement('hr');
    now.hidden=true; s.replaceChildren(now,new Option('맞춤','0'),line(),...steps.slice(0,6),line(),steps[6],line(),...steps.slice(7));
    s.onchange=()=>{ const z=+s.value; was=''; s.blur(); go(z); }; // 초점이 남으면 스페이스바 같은 글쇠가 이 칸으로 간다
  }
  for(const b of btns) b.onclick=()=>go(+b.dataset.z);
  return { show(z,fit,off){
    const p=z*100, t=(p<10?+p.toFixed(1):Math.round(p))+'%', step=STEPS.find(n=>Math.abs(p/n-1)<1e-4), key=[t,step,fit,off].join(); if(key===was) return; was=key;
    for(const s of picks){ s.disabled=off; s.options[0].textContent=t; s.value=!fit&&step?String(step/100):'now'; }
    for(const b of btns){ const n=+b.dataset.z; b.disabled=off; b.setAttribute('aria-pressed',n?!!step&&step===n*100:fit); }
  } };
};
}

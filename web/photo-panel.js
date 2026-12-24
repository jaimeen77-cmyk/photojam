// 고른 사진의 상세 정보(오른쪽)와 찍은 곳(왼쪽 위치 칸), 별점 단추
self.PhotojamPanel=({info,picture,open,rate,map})=>{
const $=id=>document.getElementById(id); let photo=null;
const list=(host,rows)=>host.replaceChildren(...rows.flatMap(([k,v])=>{ const t=document.createElement('dt'), d=document.createElement('dd'); t.textContent=k; d.textContent=v||'정보 없음'; if(!v) d.className='none'; return [t,d]; }));
for(let i=1;i<=5;i++){ const b=document.createElement('button'); b.type='button'; b.textContent='★'; b.dataset.v=i; b.title=b.ariaLabel='별 '+i+'개'; b.onclick=()=>photo&&rate(photo,info.stars(photo)===i?0:i); $('infoStars').append(b); }
function draw(){
  const p=photo, m=p&&info.get(p); $('infoBody').hidden=!p; $('infoNone').hidden=!!p;
  if(p){ const n=info.stars(p), u=picture(p); for(const b of $('infoStars').children){ b.classList.toggle('on',b.dataset.v<=n); b.setAttribute('aria-pressed',+b.dataset.v===n); }
    $('infoOpen').textContent=PhotojamSynology.plays(p.name)?'재생':'보정하기'; $('infoName').textContent=p.name; $('infoImg').hidden=!u; if(u&&$('infoImg').getAttribute('src')!==u) $('infoImg').src=u;
    $('infoNote').textContent=m===undefined?'촬영 정보를 읽는 중이에요':m===null?'촬영 정보를 읽지 못했어요.':!m.cam&&!m.day?'이 파일에는 카메라가 적은 촬영 정보가 없어요.':'';
    list($('infoFacts'),PhotojamInfo.facts(p,m||{}).map(([k,v])=>[k,v||(m===undefined?'…':'')])); $('infoPath').textContent=p.ref.path; }
  const here=m&&m.lat!==undefined; $('placeName').textContent=p?p.name:''; $('placeGo').hidden=!here;
  $('placeNote').textContent=!p?'사진을 고르면 찍은 곳의 GPS 좌표가 나와요.':m===undefined?'위치를 읽는 중이에요':here?'':'이 사진에는 GPS 정보가 없어요.';
  list($('placeFacts'),here?[['위도',m.lat.toFixed(6)],['경도',m.lon.toFixed(6)],...(m.alt===undefined?[]:[['고도',m.alt+' m']])]:[]); $('placeCopy').textContent='좌표 복사';
}
const spot=()=>info.get(photo);
$('placeCopy').onclick=()=>(navigator.clipboard?navigator.clipboard.writeText(spot().lat+', '+spot().lon):Promise.reject()).then(()=>{ $('placeCopy').textContent='복사했어요'; },()=>{ $('placeCopy').textContent='복사하지 못했어요'; });
for(const b of document.querySelectorAll('[data-map]')) b.onclick=()=>map(b.dataset.map,spot().lat,spot().lon);
$('infoOpen').onclick=()=>photo&&open(photo);
return { draw, show(p){ const other=p?.key!==photo?.key; photo=p; draw(); if(other){ $('info').scrollTop=0; document.dispatchEvent(new CustomEvent('photojam-photo',{detail:p})); }
    if(p&&info.get(p)===undefined) info.load(p).catch(()=>null).then(()=>{ if(photo===p){ draw(); if(info.get(p)===undefined&&$('infoNote').textContent) $('infoNote').textContent=$('placeNote').textContent='촬영 정보를 읽지 못했어요. 연결을 확인하고 다시 눌러 주세요.'; } }); } };
};

// 라이트룸 클래식(윈도우)의 단축키를 포토잼의 기능에 맞춘 것. 이 표가 글쇠를 듣는 일과 단축키 정리 화면(help.js)을 함께 맡는다.
//   한 줄: [글쇠, 하는 일, 쓰는 곳, 할 일, 옵션]. 할 일이 없는 줄은 app.js, library.js, masks.js가 이미 듣는 글쇠라서 보여 주기만 한다
//   글쇠: 'Ctrl+Shift+E' 꼴이거나 그 배열, 또는 {show: 보여 줄 글, keys: [...]}. 글자의 자리(e.code)로 찾으므로 한글 자판에서도 된다
//   쓰는 곳: g 사진 목록, e 보정 화면, c 자르기, m 마스크. 여러 글자를 이어 쓴다
//   할 일이 false를 돌려주면 듣지 않은 것으로 하고 넘긴다. 이미 쓰던 글쇠와 겹치면 쓰던 것을 그대로 둔다
//   옵션: own 라이트룸과 다른 포토잼의 글쇠, again 누르고 있으면 되풀이, free 연 사진이 없어도 됨, app 브라우저가 먼저 쓰는 글쇠라 설치한 앱에서만
{
const $=id=>document.getElementById(id), body=document.body;
const CODE={'[':'BracketLeft',']':'BracketRight','\\':'Backslash','/':'Slash','.':'Period',',':'Comma',';':'Semicolon','=':'Equal','-':'Minus','←':'ArrowLeft','→':'ArrowRight','↑':'ArrowUp','↓':'ArrowDown'};
const code=k=>CODE[k]||(/^[A-Z]$/.test(k)?'Key'+k:/^\d$/.test(k)?'Digit'+k:k), sign=(c,a,s,k)=>(c?'C':'')+(a?'A':'')+(s?'S':'')+':'+k;
const parse=t=>{ const l=t.split('+'), k=l.pop(); return sign(l.includes('Ctrl'),l.includes('Alt'),l.includes('Shift'),code(k)); };
const PAD={NumpadAdd:'Equal',NumpadSubtract:'Minus',NumpadDivide:'Slash'};
const digits=(a,b,pre='')=>({show:pre+a+' ~ '+b,keys:Array.from({length:b-a+1},(_,i)=>pre+(a+i))});

// app: {lib, web: 브라우저인지, ready(): 사진이 열려 있는지, go(탭), enter(다음에 할 일): 고른 사진을 보정 화면에 열기, zoom, crop, guide, aim(), mask(종류), previous(), help(쪽)}
self.PhotojamKeys=app=>{
  const lib=app.lib, grid=()=>body.classList.contains('gridOn'), tab=()=>body.dataset.tab, on=c=>body.classList.contains(c), press=id=>{ if(!$(id).disabled) $(id).click(); };
  let tipT=0; const tip=t=>{ clearTimeout(tipT); $('keyTip').textContent=t; $('keyTip').hidden=!t; tipT=setTimeout(()=>{ $('keyTip').hidden=true; },2200); };
  const enter=fn=>app.enter(fn)||tip('사진을 먼저 골라 주세요'), into=fn=>()=>grid()?enter(fn):fn(), flip=t=>app.go(tab()===t?'edit':t);

  /* 화면의 칸 숨기기와 불 끄기. 앱을 다시 켜면 모두 보인다 */
  const HIDE={offTop:['위쪽 줄','F5'],offFilm:['사진 띠','F6'],offLeft:['왼쪽 칸','F7'],offRight:['오른쪽 칸','F8'],offTools:['사진 아래 단추','T']};
  const hide=c=>()=>{ const [t,k]=HIDE[c]; tip(body.classList.toggle(c)?t+' 숨김. '+k+(/[678]$/.test(k)?'을':'를')+' 다시 누르면 나와요':t+' 보임'); };
  const show=c=>body.classList.remove(c,'solo'); // 숨긴 칸의 것을 글쇠로 열면 그 칸을 다시 보여 준다
  async function solo(){ const v=body.classList.toggle('solo'); tip(v?'사진만 보기. F나 Esc를 누르면 돌아가요':''); try{ if(v) await document.documentElement.requestFullscreen?.(); else if(document.fullscreenElement) await document.exitFullscreen(); }catch{} }
  document.addEventListener('fullscreenchange',()=>{ if(!document.fullscreenElement) body.classList.remove('solo'); }); // Esc로 나왔을 때
  function lights(){ const n=on('dim2')?0:on('dim1')?2:1; body.classList.toggle('dim1',n===1); body.classList.toggle('dim2',n===2); tip(n?(n===1?'주변을 어둡게':'주변을 까맣게')+'. L로 바꿔요':''); }

  /* 사진 목록의 크기 */
  let was='mid'; const sizes=()=>[...$('gridSize').children], size=()=>sizes().find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.v, look=v=>sizes().find(b=>b.dataset.v===v)?.click();
  const loupe=v=>{ const now=size(); if(v&&now==='fit') return; if(now==='fit') return look(was); was=now; look('fit'); lib.see(); };
  const scale=d=>()=>{ const l=sizes().filter(b=>b.dataset.v!=='fit'), i=l.findIndex(b=>b.dataset.v===size()); (i<0?d<0&&l.at(-1):l[i+d])?.click?.(); };
  const page=d=>()=>size()==='fit'?lib.leap(d):$('grid').scrollBy({top:d*$('grid').clientHeight*.9});
  const find=()=>{ if($('find').hidden) $('findBtn').click(); $('findText').focus(); $('findText').select(); };
  const star=(n,next)=>{ const s=lib?.star(n,next); if(s===undefined) return false; if(!grid()) tip(s?'별 '+s+'개':'별점 없음'); };
  const flag=(v,next)=>{ if(!grid()&&tab()==='crop') return false; const s=lib?.flag(v,next); if(s===undefined) return false; if(!grid()) tip(s>0?'고름':s<0?'버림':'표시 지움'); }; // 자르기에서 X는 가로와 세로 바꾸기다
  const info=()=>{ if(getComputedStyle($('info')).display!=='none') return $('infoClose').click(); body.classList.remove('infoOff'); if(lib.now()) body.classList.add('picked'); };
  // 버튼에 초점이 있어도 마우스로 눌러 남은 것이면 듣고, Tab으로 고른 단추면 그 단추를 누르게 둔다
  let tabbed=false; addEventListener('keydown',e=>{ if(e.key==='Tab') tabbed=true; },true); addEventListener('pointerdown',()=>{ tabbed=false; },true);
  const space=fn=>e=>tabbed&&e.target!==body||e.target.matches?.('input,#cmpLine,#split')?false:fn();
  const pano=()=>{ if($('gridPick').hidden||$('pickMake').disabled) return tip('사진을 두 장 넘게 골라 주세요'); try{ localStorage.setItem('photojam-make','pano'); }catch{} press('pickMake'); };

  /* 보정 막대: 쉼표와 마침표로 고르고 +, -로 움직인다. 누르고 있는 동안의 변화는 실행 취소 한 번으로 되돌아간다 */
  let bar=null, moved=null; const bars=()=>[...document.querySelectorAll('.pane:not([hidden]) .s input[type=range]')].filter(r=>!r.disabled&&!r.closest('[hidden]'));
  const flush=()=>{ const r=moved; moved=null; r?.dispatchEvent(new Event('change',{bubbles:true})); }; addEventListener('keyup',flush); addEventListener('blur',flush);
  const say=r=>tip(r.closest('.s').querySelector('label').textContent.trim()+' '+(+(+r.value).toFixed(2)));
  const mine=l=>l.includes(document.activeElement)?document.activeElement:l.includes(bar)?bar:null;
  function choose(d){ if(tab()==='edit'&&!bars().length) section('basic',true); const l=bars(); if(!l.length) return false; const i=l.indexOf(mine(l)); bar=l[i<0?d>0?0:l.length-1:(i+d+l.length)%l.length]; bar.focus({preventScroll:true}); bar.scrollIntoView({block:'nearest'}); say(bar); }
  function nudge(d,big){ const r=mine(bars()); if(!r) return choose(1); bar=r; const w=r.max-r.min, one=Math.max(+r.step||1,w<=10?.1:w>=150?5:Math.round(w/25)), v=+r.value+d*one*(big?4:1); if(moved!==r) flush(); r.value=v; r.dispatchEvent(new Event('input',{bubbles:true})); moved=r; say(r); }
  const clear=()=>{ const r=mine(bars()); if(!r) return false; r.dispatchEvent(new MouseEvent('dblclick')); say(r); };
  const feather=d=>()=>{ const r=['t_brush_fe','t_radial_fe'].map($).find(r=>r&&!r.closest('[hidden]')); if(!r) return false; if(moved!==r) flush(); r.value=+r.value+d*5; r.dispatchEvent(new Event('input',{bubbles:true})); moved=r; say(r); };
  function section(k,open){ if(tab()!=='edit'){ app.go('edit'); open=true; } const b=document.querySelector(`.acc[data-s=${k}] .fold`), was=b.getAttribute('aria-expanded')==='true'; if(!open||!was) b.click(); if(open||!was) show('offRight'); }
  const aim=(k,id,by)=>()=>{ const b=$(id), again=b.classList.contains('on')&&(!by||$('mixBy').value===by); if(again) return app.aim()?.stop(); section(k,true); app.aim()?.stop(); if(by){ $('mixBy').value=by; $('mixBy').dispatchEvent(new Event('change')); } b.click(); };
  const wb=()=>{ if(tab()!=='edit'||!$('wbPick').classList.contains('on')) section('basic',true); $('wbPick').click(); };
  const pins=()=>tip(body.classList.toggle('noPins')?'마스크 손잡이 숨김. H를 다시 누르면 나와요':'마스크 손잡이 보임'); document.addEventListener('photojam-tab',()=>body.classList.remove('noPins'));
  const sync=()=>{ if(grid()) return $('gridPick').hidden?tip('붙여넣을 사진을 여러 장 골라 주세요'):press('pickSync'); if($('stripPick').hidden||$('stripSync').disabled) return tip('아래 사진 띠에서 Ctrl을 누른 채 붙여넣을 사진을 골라 주세요'); press('stripSync'); };
  // 마스크 탭에서는 고른 마스크를 지우는 글쇠다
  const trash=()=>{ if(tab()==='mask'||!lib) return false; lib.trash(); };
  const rail=r=>()=>{ show('offLeft'); document.querySelector(`#rail [data-r=${r}]`).click(); };

  const TABLE=[
    ['화면 오가기',[
      ['G','사진 목록과 보정 화면 오가기','ge'],
      ['D','고른 사진 보정하기, 보정 탭','ge',()=>grid()?enter():false],
      ['Enter','고른 사진 보정하기 (라이트룸은 크게 보기)','g',null,{own:1}],
      ['Ctrl+Alt+1','사진 목록','ge',()=>{ if(!grid()) $('libBtn').click(); },{free:1}], ['Ctrl+Alt+2','보정 화면','g',()=>enter()], ['Ctrl+Alt+3','찍은 곳','ge',()=>lib?rail('place')():false,{free:1}],
      [['←','→'],'앞 사진, 다음 사진','ge'], [['Ctrl+←','Ctrl+→'],'앞 사진, 다음 사진 (막대를 고른 채로도 됨)','ge',(e,i)=>{ const d=i?1:-1; if(!lib) return false; grid()?lib.leap(d):PhotojamSettings.pass(e)&&lib.step(d); },{again:1}],
      [['F','Ctrl+Shift+F'],'사진만 전체 화면으로','ge',()=>{ solo(); },{free:1}], ['F11','창을 전체 화면으로 (라이트룸은 보조 창)','ge',null,{own:1}],
      ['L','주변 어둡게, 까맣게, 원래대로','ge',lights,{free:1}],
      ['F5','위쪽 줄 숨기기','ge',hide('offTop'),{free:1,app:1}], ['F6','사진 띠 숨기기','ge',()=>grid()&&size()!=='fit'?false:hide('offFilm')(),{free:1}], ['F7','왼쪽 칸 숨기기','ge',hide('offLeft'),{free:1}], ['F8','오른쪽 칸 숨기기','ge',hide('offRight'),{free:1}], ['T','사진 아래 단추 숨기기','e',hide('offTools'),{free:1}],
      ['F1','설명서','ge',()=>app.help('guide'),{free:1}], ['Ctrl+/','단축키 정리','ge',()=>app.help('keys'),{free:1}], ['Ctrl+,','설정','ge'],
    ]],
    ['사진 목록',[
      ['E','한 장씩 크게 보기 (화면 맞춤)','g',()=>loupe(true),{free:1}], [['Space','Z'],'크게 보기와 여러 장 보기 오가기','g',(e,i)=>i?loupe():space(loupe)(e),{free:1}],
      [['=','-'],'사진 크게, 작게','g',(e,i)=>scale(i?-1:1)(),{free:1}],
      ['Shift+←, Shift+→','범위로 고르기','g'], ['Ctrl+A','모두 고르기','g'], ['Ctrl+D','고르기 해제','g',()=>press('pickNone'),{free:1}], ['Ctrl+Shift+D','지금 사진만 남기기','g',()=>lib.only(),{free:1}], ['Esc','지금 사진만 남기기','g',null,{own:1}], ['/','지금 사진을 고른 것에서 빼기','g',()=>lib.unpick(),{free:1}],
      [['Home','End'],'첫 사진, 마지막 사진','g',(e,i)=>lib.leap(i?'last':'first'),{free:1}], [['PageUp','PageDown'],'한 화면씩 넘기기','g',(e,i)=>page(i?1:-1)(),{free:1,again:1}],
      [['Ctrl+F','\\'],'검색 열기','g',(e,i)=>i?$('findBtn').click():find(),{free:1}], ['I','상세 정보 숨기기','g',info,{free:1}],
      ['Delete','휴지통으로 (먼저 물어봄)','g'], ['Backspace','휴지통으로 (먼저 물어봄)','g',()=>{ const b=document.querySelector('#infoDo [data-do=trash]'); if(!b.hidden&&!b.disabled) b.click(); },{free:1}],
      [['Delete','Backspace'],'연 사진이나 사진 띠에서 고른 사진을 휴지통으로 (먼저 물어봄)','e',trash],
      ['Ctrl+M','고른 사진으로 파노라마','g',pano,{free:1}], ['Ctrl+R','보고 있는 폴더를 탐색기로 열기','ge',()=>press('gridTidy'),{free:1,app:1}],
    ]],
    ['별점',[
      [digits(0,5),'별점 매기기','g'], [digits(0,5),'별점 매기기','e',(e,i)=>star(i)], [digits(0,5,'Shift+'),'별점 매기고 다음 사진으로','ge',(e,i)=>star(i,true)], [['[',']'],'별 하나 빼기, 더하기','ge',(e,i)=>!grid()&&['mask','erase'].includes(tab())?false:star(i?'+':'-')],
    ]],
    ['사진 고르기',[
      [['P','X'],'고름, 버림 표시','ge',(e,i)=>flag(i?-1:1)], ['U','고름, 버림 표시 지우기','ge',()=>flag(0)], ['Ctrl+Z','마지막 표시 되돌리기','g'], [['Shift+P','Shift+X'],'표시하고 다음 사진으로','ge',(e,i)=>flag(i?-1:1,true)], ['S','연사 묶음 접기, 펴기','g',()=>lib.fold()],
    ]],
    ['보기와 비교',[
      ['Z','100%와 화면 맞춤 오가기','e',()=>press('zoom')], ['Space','100%와 화면 맞춤 오가기','e',e=>tab()==='mask'?false:space(()=>press('zoom'))(e)], ['Ctrl+Alt+0','100%로 보기','e',()=>app.zoom(0)], [['Ctrl+=','Ctrl+-'],'확대, 축소','e',(e,i)=>app.zoom(i?-1:1),{again:1}],
      ['\\','누르는 동안 보정 전 보기','e'], ['Y','보정 전후 나란히','e'], ['Shift+Y','보정 전후 비교선','e'], ['Ctrl+0','히스토그램 숨기기','e',()=>{ body.classList.toggle('noHist'); show('offRight'); }],
    ]],
    ['보정',[
      ['Ctrl+U','자동 보정','e',()=>press('auto')], ['Ctrl+Shift+U','흰색 균형 자동','e',()=>{ $('wb').value='auto'; $('wb').dispatchEvent(new Event('change')); }], ['W','흰색 균형을 사진에서 고르기','ge',into(wb)], ['V','흑백','e',()=>press('bw')],
      [['.',','],'다음 막대, 앞 막대 고르기','e',(e,i)=>choose(i?-1:1),{again:1}], [['=','-'],'고른 막대 올리기, 내리기 (+, -)','e',(e,i)=>nudge(i?-1:1),{again:1}], [['Shift+=','Shift+-'],'고른 막대 크게 올리기, 내리기','e',(e,i)=>nudge(i?-1:1,true),{again:1}], [';','고른 막대 초기화','e',clear],
      ['Ctrl+1','기본 펴기, 접기','e',()=>section('basic')], ['Ctrl+2','곡선','e',()=>section('curve')], ['Ctrl+3','색상 혼합','e',()=>section('mix')], ['Ctrl+4','색 보정 (색상환)','e',()=>section('grade')], ['Ctrl+5','세부 사항','e',()=>section('detail')], ['Ctrl+6','광학','e',()=>section('optics')], ['Ctrl+7','수평과 원근 (자르기 탭)','e',()=>{ show('offRight'); flip('crop'); }], ['Ctrl+8','효과','e',()=>section('effect')], ['Ctrl+9','색 보정 (원색)','e',()=>section('calib')],
      ['Ctrl+Shift+1','프리셋','e',()=>{ show('offRight'); flip('preset'); }], ['Ctrl+Shift+3','적용한 작업','e',()=>lib?rail('work')():press('appliedBtn')], ['Ctrl+Shift+N','지금 보정을 프리셋으로 저장','e',()=>press('presetSave'),{app:1}],
      ['Ctrl+Alt+Shift+T','사진에서 끌어 곡선 바꾸기','e',aim('curve','curveAim')], ['Ctrl+Alt+Shift+H','사진에서 끌어 색조 바꾸기','e',aim('mix','mixAim','hue')], ['Ctrl+Alt+Shift+S','사진에서 끌어 채도 바꾸기','e',aim('mix','mixAim','sa')], ['Ctrl+Alt+Shift+L','사진에서 끌어 광도 바꾸기','e',aim('mix','mixAim','lu')], ['Ctrl+Alt+Shift+N','사진에서 끌기 그만두기','e',()=>app.aim()?.stop()],
      ['Ctrl+Z','실행 취소','e'], [['Ctrl+Shift+Z','Ctrl+Y'],'다시 실행','e'], ['Ctrl+Shift+R','모든 보정 초기화','e',()=>press('resetAll')],
    ]],
    ['여러 장에 옮기기',[
      [['Ctrl+Shift+C','Ctrl+Shift+V'],'보정 복사, 붙여넣기','e'], ['Ctrl+Shift+V','고른 사진 모두에 붙여넣기','g',null,{own:1}], ['Ctrl+Alt+V','바로 앞에 연 사진의 보정 붙여넣기','e',()=>app.previous()||tip('앞에 연 사진이 없어요')], ['Ctrl+Shift+S','고른 사진에 보정 동기화','ge',sync,{free:1}],
      ['Ctrl+A','사진 띠에서 모두 고르기','e',()=>on('filmOn')?press('stripAll'):false], ['Ctrl+D','사진 띠에서 고르기 해제','e',()=>{ if(on('stripOn')) $('stripBtn').click(); }],
    ]],
    ['자르기와 회전',[
      ['R','자르기','ge',()=>grid()?enter(()=>app.go('crop')):false], ['Enter','자르기 끝내기','c'], ['A','지금 비율로 고정, 풀기','c',()=>tip(app.crop('lock')?'비율 고정':'비율 자유')], ['X','가로와 세로 바꾸기','c',()=>app.crop('turn')], ['O','다음 구도 안내선','c'], ['Shift+O','구도 안내선 돌리기','c'],
      ['Shift+T','안내선을 그어 수평 맞추기','e',()=>{ if(tab()!=='crop') app.go('crop'); app.guide(); }], ['Ctrl+Alt+R','자르기 초기화','e',()=>document.querySelector('[data-reset=crop]').click()], ['Ctrl+Alt+Shift+R','원본 비율로 자르기','e',()=>{ if(tab()!=='crop') app.go('crop'); app.crop('orig'); }],
      [['Ctrl+[','Ctrl+]'],'왼쪽, 오른쪽으로 90도 회전','e',(e,i)=>press(i?'rotR':'rotL')],
    ]],
    ['마스크와 지우기',[
      ['M','마스크 (라이트룸은 선형 그라디언트)','ge',()=>grid()?enter(()=>app.go('mask')):false,{own:1}], ['Shift+W','마스크','ge',()=>grid()?enter(()=>app.go('mask')):flip('mask')],
      ['K','브러시 마스크','ge',into(()=>app.mask('brush'))], ['Shift+M','방사형 그라디언트','ge',into(()=>app.mask('radial'))], ['Shift+J','색상 범위','ge',into(()=>app.mask('color'))], ['Shift+Q','밝기 범위','ge',into(()=>app.mask('lum'))],
      ['O','고른 영역을 빨갛게 표시','m'], ['H','마스크 손잡이 숨기기','m',pins], ['Alt','누르는 동안 붓으로 지우기','m'], ['Delete','고른 마스크 지우기','m'],
      ['Q','지우기','ge',()=>grid()?enter(()=>app.go('erase')):flip('erase')], ['E','지우기 (라이트룸은 크게 보기)','e',null,{own:1}],
      [['[',']'],'붓 작게, 크게 (마스크, 지우기)','e'], [['Shift+[','Shift+]'],'붓 가장자리 또렷하게, 부드럽게','m',(e,i)=>feather(i?1:-1)(),{again:1}],
    ]],
    ['파일',[
      ['Ctrl+O','사진 열기 (라이트룸은 카탈로그 열기)','ge',null,{own:1}], ['Ctrl+Shift+E','내보내기','ge',()=>press('save'),{free:1}], ['Ctrl+S','내보내기 (라이트룸은 정보 저장)','ge',null,{own:1}],
    ]],
  ];
  // 라이트룸에는 있지만 넣지 않은 것과 까닭. 설명서의 맨 아래에 나온다
  const MISSING=[
    ['포토잼에 없는 기능',['6 ~ 9 색 라벨','C, N 비교 보기와 여러 장 비교','B, Ctrl+B 빠른 모음, Ctrl+N 모음','Ctrl+G 직접 묶는 스택','Ctrl+K 키워드','Ctrl+\' 가상본, Ctrl+N 스냅샷','J 밝은 곳과 어두운 곳 경고','Ctrl+H HDR 병합','Ctrl+E 포토샵에서 편집','Ctrl+P 인쇄, Ctrl+Enter 슬라이드 쇼','Shift+R 참조 보기, Shift+H HDR','Ctrl+T, F12 카메라 연결 촬영','지도, 책, 슬라이드 쇼, 인쇄, 웹 화면']],
    ['쓰던 글쇠를 지키려고 뺀 것',['Tab: 단추 사이를 옮기는 데 써요. 양쪽 칸은 F7과 F8로 숨기고, 사진만 보려면 F를 누르세요','E(보정 화면): 지우기예요. 크게 보기는 사진 목록에서 E를 누르세요','M: 마스크 탭이에요. 선형 그라디언트는 마스크 탭에서 골라요','Ctrl+S: 내보내기예요']],
  ];

  const find1=new Map(); for(const [,rows] of TABLE) for(const [k,,where,run,o={}] of rows) if(run&&!(o.app&&app.web)) (k.show?k.keys:[k].flat()).forEach((s,i)=>{ const q=parse(s); if(!find1.has(q)) find1.set(q,[]); find1.get(q).push({where,run,i,o}); });
  const here=w=>grid()?w.includes('g'):w.includes('e')||w.includes('c')&&tab()==='crop'||w.includes('m')&&tab()==='mask';
  // 글자를 쓰는 칸에서는 듣지 않는다. 숫자 칸과 고르는 칸에서는 Ctrl과 함께 누른 것만, 글자를 고치는 데 쓰지 않는 것만 듣는다
  const typing=(e,m)=>{ const t=e.target; if(t.matches?.('input[type=number],select')) return !m||/^(KeyA|KeyC|KeyV|KeyX|KeyZ|Arrow.*|Backspace|Home|End)$/.test(e.code)&&!e.shiftKey&&!e.altKey; return !!t.matches?.('textarea,[contenteditable],input:not([type=range],[type=checkbox])'); };
  addEventListener('keydown',e=>{ if(e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]')||!$('ctx').hidden||on('dragging')||document.documentElement.dataset.nas==='web'&&!document.documentElement.classList.contains('in')) return;
    if(e.key==='Escape'&&on('solo')){ e.preventDefault(); e.stopPropagation(); return void solo(); }
    const m=e.ctrlKey||e.metaKey; if(typing(e,m)) return; const k=PAD[e.code]||(/^\d$/.test(e.key)?e.code.replace('Numpad','Digit'):e.code), l=find1.get(sign(m,e.altKey,e.shiftKey,k))?.filter(x=>here(x.where)); if(!l?.length) return;
    for(const {run,i,o} of l){ if(!e.repeat&&!o.again) flush(); const go=(!e.repeat||o.again)&&(o.free||grid()||app.ready()); if(go&&run(e,i)===false) continue; e.preventDefault(); e.stopPropagation(); return; } },true);

  return { tip, missing:MISSING, table:TABLE.map(([t,rows])=>[t,rows.filter(r=>!(r[4]?.app&&app.web)).map(([k,what,where,,o={}])=>({keys:k.show?[k.show]:[k].flat(),what,where,own:!!o.own}))]) };
};
}

// 포토잼 이름 옆의 ! 단추: 설명서와 단축키 정리. 단축키는 keys.js의 표를 그대로 보여 주므로, 글쇠를 더하면 여기에도 저절로 나온다
{
const $=id=>document.getElementById(id), make=(tag,text,cls)=>{ const e=document.createElement(tag); if(text!==undefined) e.textContent=text; if(cls) e.className=cls; return e; };
// 설명서: [제목, [한 일씩]]. 단추 이름은 화면에 보이는 그대로 적는다
const GUIDE=[
  ['처음 시작하기',['사진 한 장만 보정하려면 위쪽의 "열기"를 누르세요. 윈도우에서는 그 사진의 폴더가 왼쪽에 추가되고, 폴더의 사진이 모두 아래에 나와요.','폴더째 쓰려면 왼쪽 "폴더"에서 추가를 누르세요. 하위 폴더의 사진까지 모두 목록에 나와요. 폴더는 여러 개를 켜고 끌 수 있어요.','시놀로지 사진은 설정의 "시놀로지 (나스)"에 주소, 계정, 비밀번호, 경로를 넣으면 왼쪽 폴더 목록에 나와요.','원본 파일은 바뀌지 않아요. 보정값은 이 기기에 기억하고, 다시 열면 이어서 할 수 있어요.','시놀로지 폴더의 사진은 보정값과 별점이 시놀로지에도 저장돼요. 같은 계정으로 연결한 PC, 휴대폰, 웹에서 이어서 보정하세요.']],
  ['사진 목록',['한 번 누르면 촬영 정보가 나오고, 두 번 누르면 보정 화면으로 가요.','여러 장은 Ctrl이나 Shift를 누른 채 고르고, 휴대폰에서는 길게 눌러 고르기 시작해요.','고른 사진은 내보내기, 폴더 이동, 삭제를 한꺼번에 할 수 있어요. 왼쪽 폴더로 끌어도 옮겨져요.','"검색"에서 이름, 별점, 카메라, 렌즈, 날짜로 찾아요.']],
  ['사진 고르기',['사진 목록에서 "사진 고르기"를 누르면 비슷한 연사를 한 묶음으로 모으고, 흔들린 사진과 눈 감은 사진을 찾아요. 이 기기 안에서만 계산해요.','묶음마다 잘 나온 한 장에 "추천"이 붙어요. "추천대로 나누기"를 누르면 추천은 고름, 나머지는 버림으로 표시해요. 사진을 지우지는 않고, 바로 되돌릴 수 있어요.','직접 나눌 때는 P로 고르고 X로 버려요. 표시하면 다음 사진으로 넘어가요. 잘못 눌렀으면 Ctrl+Z나 "되돌리기"로 하나씩 취소해요. 휴대폰에서는 사진을 누르면 나오는 단추를 쓰세요.','"휴지통으로"는 버림으로 표시한 사진이 모두 몇 장인지 보여 주고, 먼저 물어본 뒤에 지워요.','포토잼으로 내보낸 사진은 연사로 묶지 않아요.','흔들림과 눈 감음은 틀릴 수 있어요. 지우기 전에 "버림"을 눌러 한 번 훑어보세요.']],
  ['보정하기',['"자동"을 누르면 사진에 맞게 빛과 색을 맞춰요. 거기서부터 고치면 빨라요.','막대의 이름이나 손잡이를 두 번 누르면 그 항목만 처음으로 돌아가요.','"프리셋"은 고른 뒤 적용 강도를 0~200%로 조절할 수 있어요. 라이트룸 사전 설정(.xmp)도 불러와요.','왼쪽 "작업"(휴대폰은 "적용한 보정")에 한 일이 쌓이고, ×로 하나만 지울 수 있어요.']],
  ['확대해서 보기',['왼쪽 "적용한 보정" 위의 숫자가 원본의 몇 %로 보고 있는지예요. 눌러서 6%부터 1600%까지 고를 수 있어요.','마우스 휠이나 두 손가락으로도 확대하고, 사진을 두 번 누르면 확대와 맞춤을 오가요.']],
  ['보정 전후 비교',['"원본 비교"를 누르고 있으면 보정 전이 보여요.','"비교선"은 선을 끌어서, "나란히"는 두 장으로 비교해요.']],
  ['자르기',['비율을 고르고 상자의 모서리를 끌어요. 상자 안을 끌면 자리가 옮겨져요.','기운 사진은 "수평 맞추기"의 자동을 누르거나 안내선을 그어 맞춰요.','구도 안내선은 볼 때만 나오고 저장한 사진에는 들어가지 않아요.']],
  ['지우기',['지울 곳을 넉넉하게 칠하고 "지우기"를 눌러요.','일반 지우기는 사진의 다른 곳을 옮겨 오고, 생성형 지우기는 AI가 새로 그려요.']],
  ['마스크: 일부만 보정',['피사체, 하늘, 배경, 인물은 누르면 AI가 골라 줘요. 브러시와 그라디언트로 직접 고를 수도 있어요.','고른 뒤 "이 마스크의 보정"에서 그 부분만 밝기와 색을 바꿔요.','"더하기", "빼기", "교차"로 여러 영역을 합쳐요.']],
  ['인물수정',['얼굴과 피부를 찾아 피부, 눈, 머리, 화장, 몸매, 옷을 보정해요.','자연스럽게, 화사하게, 프로필 사진은 하나만 골라 막대로 강도를 정해요. 흐린 막대를 누르면 그쪽으로 바뀌어요.','얼굴을 잘못 찾았으면 "위치 맞추기"로 고쳐요.']],
  ['여러 장에 같은 보정',['보정한 사진에서 "보정 복사"를 누르고 다른 사진에서 "붙여넣기"를 눌러요.','아래 사진 띠나 사진 목록에서 여러 장을 고르고 "보정 동기화"를 누르면 한꺼번에 들어가요. 바로 되돌릴 수 있어요.','사진 하나를 우클릭해 "보정 복사"를 누르고, 여러 장을 골라 우클릭해 "보정 동기화"를 눌러도 돼요. AI 설정이 들어 있으면 지금 모두 계산할지, 사진을 열 때마다 할지 물어봐요.']],
  ['GIF, 영상, 파노라마 만들기',['사진 목록에서 두 장 이상 고르고 "만들기"를 눌러요.','초점 합성, HDR(밝기를 다르게 찍은 사진 합치기), 파노라마도 같은 창에 있어요. 만든 파일은 첫 사진이 있는 폴더에 들어가요.']],
  ['내보내기',['"내보내기"에서 형식, 품질, 크기, 저장할 곳을 정해요.','촬영 정보가 든 프레임이나 잡지 표지를 두를 수도 있어요.','카메라, 렌즈, 날짜 같은 촬영 정보와 찍은 위치가 새 사진에도 들어가요. 설정(톱니바퀴)에서 없앨 수 있어요.']],
];
const NAME={PageUp:'Page Up',PageDown:'Page Down',Space:'스페이스바',Backspace:'Backspace'};
// 'Ctrl+Shift+E'를 글쇠 모양으로. 쉼표로 이은 것과 '1 ~ 5'도 그대로 나눠 보여 준다
const caps=t=>t.split(/(, | ~ )/).flatMap(p=>p===', '||p===' ~ '?[make('span',p.trim())]:p.split('+').map(k=>make('kbd',NAME[k]||k)));

self.PhotojamHelp=keys=>{
  const box=$('helpBox'), pages={guide:$('helpGuide'), keys:$('helpKeys')}, find=$('helpFind'); let built=false;
  function build(){ if(built) return; built=true;
    GUIDE.forEach(([t,l],i)=>{ const d=make('details'), u=make('ul'); d.open=i<3; d.append(make('summary',t),u); for(const x of l) u.append(make('li',x)); pages.guide.append(d); });
    for(const [t,rows] of keys.table){ const s=make('section'), dl=make('dl'); s.append(make('h3',t),dl);
      for(const r of rows){ const d=make('div'), dt=make('dt'), dd=make('dd',r.what); r.keys.forEach((k,i)=>{ if(i) dt.append(make('span',',')); dt.append(...caps(k)); }); if(r.own) dd.append(make('small','포토잼')); d.dataset.t=(t+' '+r.keys.join(' ')+' '+r.what).toLowerCase(); d.append(dt,dd); dl.append(d); } $('helpList').append(s); }
    for(const [t,l] of keys.missing){ const u=make('ul'); for(const x of l) u.append(make('li',x)); $('helpMissing').append(make('h3',t),u); } }
  function sift(){ const l=find.value.trim().toLowerCase().split(/\s+/).filter(Boolean); let n=0; for(const s of $('helpList').children){ let some=0; for(const d of s.lastChild.children){ d.hidden=!l.every(w=>d.dataset.t.includes(w)); some+=!d.hidden; } s.hidden=!some; n+=some; } $('helpNone').hidden=n>0; $('helpMissing').parentNode.hidden=l.length>0; }
  function turn(k){ for(const b of $('helpTabs').children) b.setAttribute('aria-pressed',b.dataset.k===k); for(const p in pages) pages[p].hidden=p!==k; $('helpBody').scrollTop=0; }
  function open(k='guide'){ if(!box.open&&document.querySelector('dialog[open]')) return; build(); find.value=''; sift(); turn(k); if(!box.open) box.showModal(); }
  for(const b of $('helpTabs').children) b.onclick=()=>turn(b.dataset.k); find.oninput=sift; $('helpBtn').onclick=()=>open(); $('helpClose').onclick=()=>box.close();
  box.addEventListener('keydown',e=>{ const k=e.key==='F1'?'guide':(e.ctrlKey||e.metaKey)&&e.code==='Slash'?'keys':''; if(k){ e.preventDefault(); turn(k); } });
  return { open, close(){ if(!box.open) return false; box.close(); return true; } };
};
}

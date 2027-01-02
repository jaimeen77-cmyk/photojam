// 포토잼 화면: 파일 열기, 슬라이더, 자르기, 실행 취소, 내보내기
{
const $=id=>document.getElementById(id), body=document.body;
const TINTS=['빨강','주황','노랑','녹색','바다색','파랑','자주','자홍'], ZONES=['어두운 영역','중간 톤','밝은 영역','전체'];
const DEF={basic:[['temp','색온도'],['tint','색조'],['exp','노출',-4,4,.05],['con','대비'],['hi','밝은 영역'],['sh','어두운 영역'],['wh','흰색 계열'],['bl','검정 계열'],['tex','텍스처'],['cla','부분 대비'],['dhz','디헤이즈'],['vib','생동감'],['sat','채도']],
  curve:[['cvh','밝은 영역'],['cvl','밝음'],['cvd','어두움'],['cvs','어두운 영역'],['cv1','어두운 쪽 경계',5,90,1,25],['cv2','가운데 경계',10,95,1,50],['cv3','밝은 쪽 경계',15,95,1,75],['crs','채도 미세 조정',0,100,1,100]],
  mix:TINTS.flatMap((t,i)=>[['hue'+i,t+' 색조',-100,100,1,0,i],['sa'+i,t+' 채도',-100,100,1,0,i],['lu'+i,t+' 휘도',-100,100,1,0,i]]),
  grade:[...ZONES.flatMap((t,i)=>[[`g${i}h`,t+' 색조',0,360,1,0,i],[`g${i}s`,t+' 채도',0,100,1,0,i],[`g${i}l`,t+' 휘도',-100,100,1,0,i]]),['gbl','혼합',0,100,1,50],['gbal','균형']],
  calib:[['cst','색조'],...['빨강','녹색','파랑'].flatMap((t,i)=>[[`c${i}h`,'색조'],[`c${i}s`,'채도']])],
  effect:[['vig','비네팅'],['vmid','중간점',0,100,1,50],['vrnd','원형률'],['vfe','페더',0,100,1,50],['vhl','밝은 영역',0,100,1],['grain','그레인',0,100,1],['gsz','크기',0,100,1,25],['gfr','거칠기',0,100,1,50],
    ['glow','광선',0,100,1],['gls','스타일',0,4,1,1,,['확산','블룸','헐레이션','모션','스트릭']],['glr','퍼짐',0,100,1,50],['glt','범위',0,100,1,50],['glw','따뜻함'],['gld','방향',-180,180],['glf','부드럽게',0,100,1,30],
    ['ss','수퍼샤프',0,100,1],['sra','태양광선',0,100,1],['sro','전체 모습',0,100,1,50],['srl','길이',0,100,1,50],['srf','번짐',0,100,1,50],['srn','광선 수',0,100,1,50],['srs','해 크기',0,100,1,40],['srk','침투',0,100,1,30],['srw','따뜻함',-100,100,1,30],
    ['tw','트와일라이트 인핸서',0,100,1],['twt','따뜻함'],['atm','대기 (안개)',0,100,1],['att','종류',0,3,1,0,,['안개','층안개','옅은 안개','연무']],['atd','거리',0,100,1,50],['atb','밝기',0,100,1,60],
    ['ml','매직라이트',0,100,1],['mls','크기',0,100,1,40],['mln','빛줄기 수',4,16,2,8],['mlr','회전'],['mlf','부드럽게',0,100,1,30],['mlw','따뜻함',-100,100,1,20],['my','신비로운 효과',0,100,1],['mys','어두운 곳'],['myw','따뜻함'],
    ['lga','글로우',0,100,1],['lgt','종류',0,3,1,0,,['소프트 포커스','글로우','오톤','소프트 오톤']],['lgs','부드럽게',0,100,1,50],['lgb','밝기'],['lgc','대비'],['lgw','따뜻함']],
  detail:[['ais','AI 선명 세기',0,100,1],['shp','선명하게',0,100,1],['srad','반경',.5,3,.1,1],['sdet','세부 사항',0,100,1,25],['smask','마스크',0,100,1],['ai','양',0,100,1],['nl','광도',0,100,1],['nd','질감 남기기',0,100,1,50],['nc','색상',0,100,1]].filter(d=>photoAI.fix||d[0]!=='ai'&&d[0]!=='ais'),
  optics:[['fp','보라색',0,100,1],['fg','녹색',0,100,1],['dist','왜곡'],['lvig','주변부 밝기']],
  crop:[['angle','기울기',-20,20,.1],['pv','세로 원근',-100,100,.5],['ph','가로 원근',-100,100,.5]]}; // 이름, 표시, 최소, 최대, 단위, 기본값, 색이나 영역 번호, 막대 대신 고를 이름들(값은 순서)
// 막대에 딸려서 접혀 있는 막대들
const SUBS={shp:['srad','sdet','smask'],nl:['nd'],vig:['vmid','vrnd','vfe','vhl'],grain:['gsz','gfr'],glow:['gls','glr','glt','glw','gld','glf'],sra:['sro','srl','srf','srn','srs','srk','srw'],tw:['twt'],atm:['atd','atb'],ml:['mls','mln','mlr','mlf','mlw'],my:['mys','myw'],lga:['lgs','lgb','lgc','lgw']};
const ALL=Object.values(DEF).flat(), GEO=['rot','flip','angle','crop','pv','ph','pf','lens','dist'];
const KEEP=[...GEO,'lvig','ca','fp','fg','srad','sdet','smask','nl','nd','nc','ai','ais','sr','rd','rda','cam','erase','eyes','person']; // 기본 사전 설정을 골라도 그대로 두는 값
// 보정을 복사하거나 사전 설정으로 저장할 때 고르는 묶음: 이름, 표시, 값, 처음에 켤지
const names=s=>DEF[s].map(d=>d[0]), PARTS=[['light','빛 (노출, 대비, 밝은 영역…)',['exp','con','hi','sh','wh','bl'],true],['curve','곡선',['curve',...names('curve')],true],['wb','색온도와 색조',['temp','tint'],true],
  ['color','색 (생동감, 채도, 흑백, 색상 혼합, 색 보정)',['vib','sat','bw','cam','pts',...names('mix'),...names('grade'),...names('calib')],true],['effect','텍스처, 부분 대비, 디헤이즈와 효과',['tex','cla','dhz','sun',...names('effect')],true],['detail','세부 사항 (선명하게, 노이즈 감소)',['sr',...names('detail').filter(k=>k!=='ai'&&k!=='ais')],true],...(photoAI.fix?[['ai','AI 노이즈 제거와 양',['ai'],true],['ais','AI 선명과 세기',['ais'],true]]:[]),['optics','광학',['lens','ca',...names('optics')],true],['mask','마스크',['masks'],true],['crop','자르기와 수평',['rot','flip','angle','crop','pv','ph','pf'],false]];
// 지난번에 고른 묶음. AI 노이즈 제거는 0.6.71까지, AI 선명은 0.7.4까지 세부 사항에 들어 있었으므로, 그때 기억한 것은 세부 사항을 따른다
const PICKS={get(m){ try{ const s=localStorage.getItem('photojam-parts-'+m); if(s===null) return null; const l=s.split(','); return l.includes('v3')||!l.includes('detail')?l:[...l,'ais',...(l.includes('v2')?[]:['ai'])]; }catch{ return null; } },put(m,l){ try{ localStorage.setItem('photojam-parts-'+m,[...l,'v3'].join()); }catch{} }};
const ZERO=()=>({...Object.fromEntries(ALL.map(d=>[d[0],d[5]||0])),rot:0,flip:0,pf:0,lens:0,ca:0,bw:0,sr:0,rd:0,rda:0,cam:'',curve:null,pts:[],sun:null,crop:{x:0,y:0,w:1,h:1},masks:[],erase:[],eyes:[],person:null,pre:null,log:[]}); // rda: RAW 세부 정보가 함께 켜진 것인지 (commit), pre: 고른 프리셋과 적용 강도 (strength.js), log: 적용한 순서 (applied.js)
const PRESETS=[['원본',{}],['선명한 풍경',{con:14,hi:-35,sh:28,vib:38,cla:28,shp:30}],['따뜻한 오후',{exp:.15,temp:28,tint:5,hi:-25,sh:15,vib:15,vig:-15}],
  ['맑고 투명',{exp:.35,con:-8,hi:-20,sh:30,wh:15,temp:-8,vib:18}],['필름',{con:-10,hi:-30,bl:35,temp:10,tint:-6,sat:-18,grain:35,vig:-12}],
  ['차분한 톤',{con:-12,hi:-20,sh:18,sat:-32,temp:-6,bl:15}],['깊은 밤',{exp:-.4,con:22,temp:-24,hi:-20,sat:-8,vig:-38}],['흑백',{sat:-100,con:22,cla:22,hi:-15,grain:18}]];
const RATIOS=[['자유',0],['원본',-1],['1:1',1],['4:5',4/5],['3:2',3/2],['16:9',16/9]];
const RAW=/\.(dng|cr2|cr3|crw|nef|nrw|arw|sr2|srf|raf|orf|rw2|pef|srw|x3f|3fr|iiq|rwl|erf|mrw)$/i;
const cap=self.Capacitor?.isNativePlatform?.()?self.Capacitor:null; // 설치형 앱 안에서만 있다
document.body.classList.toggle('app',!!cap);
const pc=self.photojamPC||null; // PC 앱 안에서만 있다 (desktop/preload.js)
const phone=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform));
let E, P=ZERO(), hist=[], at=0, name='', file=null, loaded=false, note='';
let cropping=false, ratio=0, before=false, view={z:0,x:0,y:0}, box={x:0,y:0,w:1,h:1}, dpr=1, seq=0, pane={x:0,y:0,w:0,h:0}, opens=0; // pane: 사진을 놓은 칸, opens: 사진을 연 횟수
const clone=p=>({...p,crop:{...p.crop},masks:PhotojamMasks.copy(p.masks)}), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const say=(t,ms)=>{ $('msg').textContent=t; clearTimeout(say.t); if(ms) say.t=setTimeout(()=>$('msg').textContent='',ms); };

// 이 브라우저에만 마지막 작업을 기억한다
const db=new Promise(r=>{ try{ const q=indexedDB.open('photojam'+photojamNS,1); q.onupgradeneeded=()=>q.result.createObjectStore('s'); q.onsuccess=()=>r(q.result); q.onerror=()=>r(null); }catch{ r(null); } });
const keepIn=async(k,v)=>{ try{ (await db)?.transaction('s','readwrite').objectStore('s').put(v,k); }catch{} };
const drop=async k=>{ try{ (await db)?.transaction('s','readwrite').objectStore('s').delete(k); }catch{} };
// 보정값이 바뀌면 이어 쓰기(relay.js)에도 알린다. soft: 사람이 고친 것이 아니라 열면서 정리된 값. 알리지 않을 때는 keepIn과 drop을 쓴다
let relay=null; const put=(k,v,soft)=>{ if(k.startsWith('edit:')) relay?.touch(k.slice(5),'edit',v,v.size,soft); return keepIn(k,v); }, del=k=>{ if(k.startsWith('edit:')) relay?.touch(k.slice(5),'edit',null); return drop(k); };
const keys=async()=>{ const d=await db; if(!d) return []; return new Promise(r=>{ try{ const q=d.transaction('s').objectStore('s').getAllKeys(); q.onsuccess=()=>r(q.result); q.onerror=()=>r([]); }catch{ r([]); } }); };
const get=async k=>{ const d=await db; if(!d) return; return new Promise(r=>{ try{ const q=d.transaction('s').objectStore('s').get(k); q.onsuccess=()=>r(q.result); q.onerror=()=>r(); }catch{ r(); } }); };

const disk=PhotojamDisk({get,put,del,limit:()=>PhotojamSettings.disk*2**30}); let setBox=null; // 디스크 캐시(disk-cache.js), 설정 창(settings.js)

/* 그리기 */
let queued=false, histT;
const paint=()=>{ if(!queued){ queued=true; requestAnimationFrame(()=>{ queued=false; draw(); }); } };
// 지금 연 사진의 처음 모습. RAW는 설정에서 정한 기본 프리셋을 적용한 채로 시작한다(rawStart). find: 아직 사진에서 자리를 찾지 못한 프리셋의 마스크
let first={p:ZERO(),find:null}; const base=()=>clone(first.p), alike=(a,b)=>same({...a,log:0},{...b,log:0}), clean=()=>alike(P,base()); // clean: 처음 그대로인지. 적용한 순서는 달라도 된다
const plain=()=>{ const z=ZERO(); for(const k of GEO) z[k]=P[k]; return z; }, shown=()=>before?plain():P;
let real=1; const zoomer=PhotojamZoom(z=>z?zoomTo(z*real,...mid(),true):toFit()); // 확대 비율 표시(zoom.js)
const compare=PhotoCompare({stage:$('stage'),view:$('view'),paint});
function draw(){
  const s=$('stage'), c=$('view'); dpr=Math.min(3,devicePixelRatio||1);
  const W=Math.round(s.clientWidth*dpr), H=Math.round(s.clientHeight*dpr);
  if(!W||!H) return; if(c.width!==W||c.height!==H){ c.width=W; c.height=H; }
  if(!loaded) return E.draw(P,{x:0,y:0,w:1,h:1});
  const o=E.outSize(P,cropping), side=(cropping?28:12)*dpr, bot=66*dpr;
  const q=compare.room(W,H,o,side,bot,!cropping), fit=Math.min((q.w-2*side)/o.w,(q.h-side-q.bot)/o.h), k=cropping||!view.z?fit:Math.max(view.z,Math.min(fit,view.z));
  const w=Math.max(1,Math.round(o.w*k)), h=Math.max(1,Math.round(o.h*k));
  const mx=Math.max(0,(w-q.w)/2), my=Math.max(0,(h-q.h)/2);
  if(k===fit){ view.x=view.y=0; } view.x=Math.max(-mx,Math.min(mx,view.x)); view.y=Math.max(-my,Math.min(my,view.y));
  const cy=h>q.h-side-q.bot?q.h/2:side+(q.h-side-q.bot)/2;
  box={x:q.x+Math.round((q.w-w)/2+view.x),y:q.y+Math.round(cy-h/2+view.y),w,h,k,fit}; pane=q;
  compare.lay({on:!cropping,box,dpr,W,H,sig:[shape(),opens],photo:E.src,draw(){ retouch?.before(true); E.draw(plain(),box,false,-1); retouch?.before(before); }});
  E.draw(before?shown():{...P,ptShow:panel?.ptShow},box,cropping,before?-1:M.overlay()); layCrop(); M.lay(); retouch?.lay(); eyes?.lay(); person?.lay(); applied?.lay();
  $('zoom').textContent=view.z&&k!==fit?'화면 맞춤':Math.round(full()/real*100)+'%'; zoomer.show(k/real,k===fit,cropping);
  clearTimeout(histT); histT=setTimeout(drawHist,90);
}
function drawHist(){
  if(!loaded) return; const o=E.outSize(P), f=200/Math.max(o.w,o.h), w=Math.max(1,Math.round(o.w*f)), h=Math.max(1,Math.round(o.h*f));
  const px=E.read(shown(),w,h), b=[0,1,2].map(()=>new Float32Array(128));
  for(let i=0;i<px.length;i+=4) for(let c=0;c<3;c++) b[c][px[i+c]>>1]++;
  const c=$('hist'), x=c.getContext('2d'), top=b.flatMap(a=>[...a.slice(1,127)]).sort((p,q)=>q-p)[6]||1;
  x.globalCompositeOperation='source-over'; x.fillStyle='#111'; x.fillRect(0,0,512,120); x.globalCompositeOperation='lighter';
  if(panel?.isOpen('curve')){ const Q=PhotoEngine.curved(P)?E.read({...P,curve:null,cvs:0,cvd:0,cvl:0,cvh:0},w,h):px, l=new Float32Array(86); for(let i=0;i<Q.length;i+=4) l[Math.round((Q[i]*.2126+Q[i+1]*.7152+Q[i+2]*.0722)/3)]++; const m=[...l.slice(1,85)].sort((p,q)=>q-p)[3]||1; drawCurve.hist([...l].map(v=>Math.min(1,v/m)*.9)); }
  ['#b8403c','#3d9a4a','#3f6fc4'].forEach((s,i)=>{ x.fillStyle=s; x.beginPath(); x.moveTo(0,120);
    b[i].forEach((v,j)=>x.lineTo(j*512/127,120-Math.min(1,v/top)*112)); x.lineTo(512,120); x.fill(); });
}
function drawPresets(){
  if(!loaded) return; const o=E.outSize(P), f=150/Math.min(o.w,o.h), w=Math.round(o.w*f), h=Math.round(o.h*f);
  if(Math.max(w,h)>1200) return;
  if(body.dataset.tab!=='preset') return; // 프리셋 탭을 열 때 그린다
  const one=(b,p)=>{ const c=b.querySelector('canvas'); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(E.read(p,w,h),w,h),0,0); }, keep=()=>Object.fromEntries(KEEP.map(k=>[k,P[k]]));
  document.querySelectorAll('#presets button').forEach((b,i)=>one(b,{...ZERO(),...PRESETS[i][1],masks:P.masks,...keep()}));
  // 불러온 사전 설정은 많을 수 있어 화면이 멈추지 않게 몇 개씩 나눠 그린다. 자르기, 렌즈, 노이즈는 작은 그림에 넣지 않는다
  const l=presets.tiles(), me=drawPresets.turn=(drawPresets.turn||0)+1, more=()=>{ if(me!==drawPresets.turn||!loaded) return; for(const [b,q] of l.splice(0,3)) one(b,{...ZERO(),...q.v,masks:P.masks,...keep()}); if(l.length) requestAnimationFrame(more); }; requestAnimationFrame(more);
}
// 고른 사전 설정의 값이 지금 값과 같으면 표시한다
function markPresets(){ const cur=presets.cur, on=!!cur&&Object.entries(cur.v).every(([k,v])=>same(v,P[k])); for(const [b,q] of presets.tiles()){ const me=on&&q===cur||strength.is(P,q.id); b.classList.toggle('on',me); b.setAttribute('aria-pressed',me); } }

/* 보정값과 기록 */
function sync(){
  for(const [k] of ALL){ $(k).value=P[k]; if($(k+'N')) $(k+'N').value=+P[k].toFixed(2); }
  $('lens').checked=!!P.lens; $('ca').checked=!!P.ca; cams.sync();
  retouch?.sync(); undoable(); $('redo').disabled=at>=hist.length-1;
  document.querySelectorAll('#presets button').forEach((b,i)=>{ const q={...ZERO(),...PRESETS[i][1]}; const on=!P.curve&&!P.pts.length&&!P.bw&&ALL.every(([k])=>KEEP.includes(k)||q[k]===P[k])||strength.is(P,'기본|'+PRESETS[i][0]); b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  document.querySelectorAll('#ratios button').forEach((b,i)=>b.classList.toggle('on',RATIOS[i][1]===ratio));
  for(const c of document.querySelectorAll('.chips button')) c.classList.toggle('dot',c.dataset.g>=0&&DEF[c.dataset.s].some(d=>d[6]===+c.dataset.g&&P[d[0]]!==(d[5]||0)));
  M.sync(); drawCurve(); markPresets(); syncStrength(); eyes?.sync(); person?.sync(); panel?.sync(); sharp?.sync(); $('sr').checked=!!P.sr; $('rd').checked=!!P.rd; $('rd').disabled=!E?.isRaw||phone; redo(); marks(); applied?.sync(); paint();
}
const shape=()=>JSON.stringify(GEO.map(k=>P[k]));
// AI 노이즈 제거나 슈퍼 해상도를 켜면(k: 방금 만진 값) 라이트룸처럼 RAW 세부 정보도 함께 켠다. 함께 켜진 것은 둘 다 끄면 같이 꺼지고, 직접 켠 것은 남는다
function pair(k){ if((k==='ai'||k==='sr')&&P[k]&&!hist[at][k]&&!P.rd&&E.isRaw&&!phone) P.rd=P.rda=1; if(P.rda&&!P.ai&&!P.sr) P.rd=0; if(!P.rd) P.rda=0; }
function commit(k){ pair(k); if(P.pre&&!strength.any(P)) P.pre=null; if(applied) P.log=applied.order(hist[at].log,P); if(!same(P,hist[at])){ hist=hist.slice(Math.max(0,at-99),at+1); hist.push(clone(P)); at=hist.length-1; remember(); } sync(); }
function step(d){ const n=at+d; if(n<0||n>=hist.length) return; const g=shape(); at=n; P=clone(hist[at]); remember(); sync(); if(g!==shape()) drawPresets(); if(clean()) seek(); }

// 지우개와 AI 노이즈 제거 (retouch.js)
let retouch=null, eyes=null, person=null, sharp=null, panel=null, applied=null;
const undoable=()=>{ $('undo').disabled=at<1&&!retouch?.canBack; };
// AI 결과를 기억하는 이름. RAW 세부 정보를 켠 것과 끈 것은 픽셀이 달라서 따로 둔다
const aiKey=(k,fine)=>k+(fine?'|fine':'');
// 따로 두기 전(0.6.59까지)에는 한 이름에 함께 두었다. 어느 쪽의 결과인지는 읽는 쪽이 sig로 확인한다
// 저장하는 중인 결과는 끝나기를 기다렸다가 쓴다. 계산이 끝나자마자 다른 사진으로 넘기고 내보내도 다시 계산하지 않는다
const aiSaves=new Map(), aiHold=(k,p)=>{ aiSaves.set(k,p); p.catch(()=>{}).then(()=>{ if(aiSaves.get(k)===p) aiSaves.delete(k); }); return p; };
const aiGet=async k=>{ await aiSaves.get(k)?.catch(()=>{}); disk.touch(k); return await get(k)||(k.endsWith('|fine')?get(k.slice(0,-5)):undefined); };
// 지금 연 사진에서 찾은 AI 마스크의 자리. 이름은 openFile이 정한다
let spotId='', spotSig=''; const spotSize=v=>JSON.stringify(v).length, findSpot=(k,asking)=>PhotojamAiMask.recall(k,E,ZERO(),{get:aiGet,async put(at,v){ await put(at,v); await disk.kept(at,spotSize(v)); },id:spotId,sig:spotSig+JSON.stringify(P.erase),asking});
const startRetouch=()=>{ retouch=PhotoRetouch({E,phone,say,get:()=>P,store:{get:aiGet,put,del,kept:disk.kept,hold:aiHold},place:()=>({box,dpr,crop:cropping?{x:0,y:0,w:1,h:1}:P.crop}),
  active:()=>loaded,edit:(f,k)=>{ f(P); commit(k); },marked:undoable,waits:()=>reopen(),
  changed:()=>{ paint(); drawPresets(); if(src&&!same(P,ZERO())){ clearTimeout(stampT); stampT=setTimeout(stamp,700); } }});
  eyes=PhotoRedEye({E,say,get:()=>P,place:()=>({box,dpr}),loaded:()=>loaded,paint,commit});
  person=PhotoPerson({E,say,store:{get:aiGet,put,kept:disk.kept,hold:aiHold},get:()=>P,zero:ZERO,place:()=>({box,dpr}),loaded:()=>loaded,shot:()=>seq,paint,commit,
    changed:()=>{ paint(); drawPresets(); if(src&&!same(P,ZERO())){ clearTimeout(stampT); stampT=setTimeout(stamp,700); } }});
  applied=PhotoApplied({E,get:()=>P,zero:ZERO,defs:DEF,subs:SUBS,unturn:p=>{ while(p.rot) spin(p,true); },flip:mirror,camera:n=>PhotoProfile.label(n),person,place:()=>({box,dpr,crop:cropping?FULL:P.crop}),loaded:()=>loaded,
    opened:()=>lib?.rail(),commit(){ if(same(P.crop,FULL)) ratio=0; commit(); drawPresets(); }});
  sharp=PhotoSharpenPanel({E,phone,say,get:()=>P,store:{get:aiGet,put,del,kept:disk.kept,hold:aiHold},active:()=>loaded,edit:f=>{ f(P); commit(); },changed:()=>paint()});
  panel=PhotoEditPanel({E:()=>E,P:()=>P,stage:$('stage'),place:()=>({box,dpr}),loaded:()=>loaded,say,paint,commit,curve:drawCurve,subs:SUBS,
    live(){ for(const [k] of ALL) if(+$(k).value!==P[k]){ $(k).value=P[k]; if($(k+'N')) $(k+'N').value=P[k]; } panel.sync(); paint(); },
    opened(k){ if(k==='curve') drawHist(); },
    changed:k=>k==='curve'&&!!P.curve||k==='mix'&&P.pts.length>0||(MORE[k]||[]).some(q=>P[q])||DEF[k].some(d=>P[d[0]]!==(d[5]||0))}); };
const MORE={basic:['bw'],detail:['sr','rd'],optics:['lens','ca'],effect:['sun']}; // 막대가 아닌 값들

// NAS에서 연 사진은 보정값과 작은 그림을 사진마다 기억해 두고, 다시 열면 이어서 한다. 원본 파일은 건드리지 않는다
let src=null, stampT=0; // src: {key, path, size, img}
// "열기"로 연 사진은 자리를 모르므로 내용으로 만든 이름(file:…)으로 보정값만 기억한다
let own=''; const ownKey=async f=>'file:'+await raws.id(f);
// 실행 취소 기록도 사진마다 기억해서, 다른 사진에 갔다 오거나 앱을 다시 켜도 되돌릴 수 있게 한다. 최근에 고친 300장의 것만 둔다
let histSaveT=0, histLine=Promise.resolve();
function keepHist(){ if(!histSaveT) return; clearTimeout(histSaveT); histSaveT=0; const k=src?.key||own; if(!k||!file) return; put('hist:'+k,{size:src?src.size:file.size,list:hist,at,start:base()});
  histLine=histLine.then(async()=>{ const l=[k,...(await get('hists')||[]).filter(x=>x!==k)]; for(const x of l.splice(300)) await del('hist:'+x); await put('hists',l); }); }
addEventListener('pagehide',keepHist); document.addEventListener('visibilitychange',()=>{ if(document.hidden) keepHist(); });
// 기억해 둔 기록을 지금 보정값(P)에 잇는다. 그 사이 밖에서 바뀌었으면(여러 장에 붙여넣기 등) 바뀌기 전의 기록 뒤에 지금 값을 한 단계로 더한다. was: 붙여넣기 전의 값
// 기록 속의 처음 모습(start)은 지금의 처음 모습으로 바꾼다. RAW 기본 프리셋을 바꿨거나 그 AI 마스크를 다시 찾아야 할 수 있다
function pastHist(h,was){ const s={...ZERO(),...h.start}, l=h.list.map(p=>({...ZERO(),...p})).map(p=>alike(p,s)?base():p); if(alike(l[h.at],P)){ l[h.at]=clone(P); return [l,h.at]; }
  const out=l.slice(0,h.at+1), w=was&&{...ZERO(),...was}; if(w&&!alike(out.at(-1),w)) out.push(w); out.push(clone(P)); return [out,out.length-1]; }
const kept=()=>clean()&&(!src?.find||src.auto)?null:P; // null: 처음 그대로. 다시 켰을 때 그때의 처음 모습으로 연다
function remember(soft){ put('params',kept()); clearTimeout(histSaveT); histSaveT=setTimeout(keepHist,1000); if(!src){ if(own) clean()?del('edit:'+own):put('edit:'+own,{p:clone(P),size:file.size}); return; } const s=src; clearTimeout(stampT); stampT=0;
  if(clean()&&(!s.find||s.auto)){ s.img=null; del('edit:'+s.key); lib?.edited(s.key,false); return; }
  put('edit:'+s.key,{p:clone(P),size:s.size,img:s.img,...(s.find&&{find:s.find})},soft===true); stampT=setTimeout(stamp,700); }
function stamp(){ if(!stampT) return; clearTimeout(stampT); stampT=0; const s=src, p=clone(P), o=E.outSize(p), f=Math.min(1,1080/Math.max(o.w,o.h)), w=Math.max(1,Math.round(o.w*f)), h=Math.max(1,Math.round(o.h*f));
  const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(E.read(p,w,h),w,h),0,0);
  const me=s.turn=(s.turn||0)+1; c.toBlob(b=>{ if(!b||me!==s.turn||(src===s&&clean()&&(!s.find||s.auto))) return; s.img=b; put('edit:'+s.key,{p,size:s.size,img:b,...(s.find&&{find:s.find})},true); lib?.edited(s.key,true); },'image/jpeg',.85); }

/* 조절 막대 만들기 */
for(const [sec,list] of Object.entries(DEF)){
  const host=document.querySelector(`[data-s=${sec}] .sliders`);
  for(const [k,label,min=-100,max=100,st=1,def=0,g,opts] of list){
    const d=document.createElement('div'); d.className='s'; if(g!==undefined){ d.dataset.g=g; d.hidden=g>0; }
    if(opts){ d.className='s pick'; d.innerHTML=`<label for="${k}">${label}</label><select id="${k}">${opts.map((t,i)=>`<option value="${i}">${t}</option>`).join('')}</select>`; host.append(d); $(k).onchange=()=>{ P[k]=+$(k).value; commit(); }; continue; }
    d.innerHTML=`<label for="${k}">${label}</label><input id="${k}N" type="number" aria-label="${label} 값" min="${min}" max="${max}" step="${st}" inputmode="${phone&&min<0?'text':'decimal'}"><input id="${k}" type="range" min="${min}" max="${max}" step="${st}">`;
    host.append(d); const r=$(k), n=$(k+'N');
    r.oninput=()=>{ let v=+r.value; if(Math.abs(v-def)<(max-min)*.008) v=def; P[k]=v; n.value=v; paint(); };
    r.onchange=()=>commit(k);
    n.onchange=()=>{ const v=Math.max(min,Math.min(max,parseFloat(n.value)||0)); P[k]=v; commit(k); };
    n.onfocus=()=>n.select();
    PhotoSlider(d,r,()=>{ P[k]=def; commit(); });
  }
}
// 사진의 라이트룸 화면처럼 줄을 나누고, 묶음에 넣을 막대를 옮긴다
const rowOf=k=>$(k).closest('.s'); for(const k of ['exp','hi','tex','vib','shp','gbl','ss','crs']) rowOf(k).classList.add('gap');
if(photoAI.fix) $('aiSlot').append(rowOf('ai')); $('noise').append(rowOf('nl'),rowOf('nd'),rowOf('nc')); $('fringe').append(rowOf('fp'),rowOf('fg')); $('lensHand').append(rowOf('dist'),rowOf('lvig'));
{ const t=(k,x)=>{ const h=document.createElement('h3'); h.textContent=x; rowOf(k).before(h); }; t('cst','어두운 영역'); t('c0h','빨강 기본'); t('c1h','녹색 기본'); t('c2h','파랑 기본'); }
{ const b=document.createElement('button'), i=document.createElement('p'); b.type='button'; b.id='sunPick'; b.className='wide'; b.textContent='사진에서 해의 자리 고르기'; b.setAttribute('aria-pressed',false); rowOf('srl').before(b); i.id='mlInfo'; i.className='hint'; rowOf('my').before(i); }
// 색이나 영역을 고르는 단추. 누르면 할 일은 edit-panel.js가 정한다
for(const [s,l] of [['mix',TINTS.map((t,g)=>[t,g])],['grade',[['세 영역 함께',-1],...ZONES.map((t,g)=>[t,g])]]]) for(const [t,g] of l){ const b=document.createElement('button'); b.type='button'; b.dataset.s=s; b.dataset.g=g; b.title=t; b.setAttribute('aria-label',t); document.querySelector(`[data-s=${s}] .chips`).append(b); }
document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{ const s=b.dataset.reset; for(const d of DEF[s]) P[d[0]]=d[5]||0; if(s==='optics') P.lens=P.ca=0; for(const k of MORE[s]||[]) P[k]=ZERO()[k]; if(s==='curve') P.curve=null; if(s==='mix') P.pts=[];
  if(s==='crop'){ P.rot=P.flip=P.pf=0; P.crop=ZERO().crop; ratio=0; guide(false); } commit(); if(s==='crop'||s==='optics') drawPresets(); });
$('licBtn').onclick=async()=>{ $('licBox').showModal(); $('licText').textContent||=await fetch('vendor/LICENSES.txt').then(r=>r.text()).catch(()=>'앱 폴더의 vendor/LICENSES.txt에 있어요.'); };
$('resetAll').onclick=()=>{ P=base(); ratio=0; commit(); drawPresets(); seek(); };
PRESETS.forEach(([t,v])=>{ const b=document.createElement('button'); b.append(document.createElement('canvas'),t); $('presets').append(b);
  b.onclick=()=>{ const q={...ZERO(),...v,masks:P.masks}; for(const k of KEEP) q[k]=P[k]; if(t!=='원본') q.pre=strength.start(P,Object.fromEntries(Object.entries(q).filter(([k])=>!KEEP.includes(k))),[],'기본|'+t,t); P=q; commit(); }; });

/* 프리셋 적용 강도 (strength.js) */
// 딸린 막대(크기, 종류, 방향)와 곡선의 경계처럼 세기가 아닌 값은 섞지 않는다
const strength=PhotoStrength({zero:ZERO,limit:Object.fromEntries(ALL.map(([k,,a=-100,b=100,st=1])=>[k,[a,b,st]])),fixed:[...Object.values(SUBS).flat(),'att','lgt','cv1','cv2','cv3','crs','gbl','gbal','bw','cam','sun'],skip:[...GEO,'lvig','ca','sr','rd','rda']});
function syncStrength(){ const p=P.pre, r=$('presetAmt'), n=$('presetAmtN'); r.disabled=n.disabled=!p; r.value=n.value=p?p.amt:100; $('presetAmtOf').textContent=p?p.name:''; $('presetAmtRow').classList.toggle('off',!p); }
{ const r=$('presetAmt'), n=$('presetAmtN'), set=(v,done)=>{ const was=hist[at]; if(!was?.pre) return; Object.assign(P,strength.set(clone(was),v)); if(!done){ n.value=v; return paint(); } if(v===was.pre.amt) P.pre=was.pre; commit(); };
  r.oninput=()=>{ if(Math.abs(r.value-100)<3&&(r.matches(':active')||$('presetAmtRow').classList.contains('drag'))) r.value=100; set(+r.value); }; r.onchange=()=>set(+r.value,true); n.onchange=()=>set(Math.max(0,Math.min(200,Math.round(parseFloat(n.value))||0)),true); n.onfocus=()=>n.select(); PhotoSlider($('presetAmtRow'),r,()=>set(100,true)); }

/* 사전 설정과 보정 복사 (xmp.js, presets.js) */
const drawCurve=PhotoCurve({get:()=>P,paint,commit});
const LIMIT=Object.fromEntries(ALL.map(([k,,a=-100,b=100])=>[k,[a,b]]));
// AI 마스크는 지금 사진에서 다시 찾는다. 찾지 못한 조각은 빼고 무엇을 뺐는지 알린다
async function refit(list){ const found=refit.shot===seq?refit.found:(refit.shot=seq,refit.found={}), lost=new Set(), out=[], T={subject:'피사체',sky:'하늘',person:'사람'};
  for(const m of PhotojamMasks.copy(list)){ m.id=uid(); const n=m.parts.length; let dead=false;
    for(const p of [...m.parts]){ p.id=uid(); if(p.kind!=='ai') continue; const k=p.what==='back'?'subject':p.what;
      if(!(k in found)){ const me=seq, d=await findSpot(k,async()=>{ if(me!==seq) throw new DOMException('취소','AbortError'); say('마스크를 넣을 곳을 찾고 있어요: '+T[k]); await new Promise(r=>setTimeout(r,60)); if(me!==seq) throw new DOMException('취소','AbortError'); }).catch(e=>{ if(me!==seq) return null; throw e; }); if(me!==seq) return null; found[k]=d; }
      if(found[k]) p.data=found[k]; else { lost.add(T[k]); if(p.op==='int') dead=true; m.parts=m.parts.filter(q=>q!==p); } }
    if(!dead&&m.parts.length&&(m.parts[0].op==='add')) out.push(m); }
  return {out,lost:[...lost]}; }
const uid=()=>Math.random().toString(36).slice(2,10); let applying=false;
const steep=u=>Math.abs(u.angle)>6||Math.abs(u.pv)>15||Math.abs(u.ph)>15; // 많이 기울이는 결과는 잘못 짚었을 때가 많다
// whole: 붙여넣기. 복사한 사진의 마스크로 바꾼다. 사전 설정은 직접 만든 마스크를 두고 사전 설정이 넣은 것만 바꾼다
async function applySet(p,whole){ if(applying||!loaded) return false; applying=true; const shot=seq;
  try{ let r=null, fail=false; if(p.masks?.length){ if(cropping) go('edit'); try{ r=await refit(p.masks); if(!r) return false; }catch(e){ console.error(e); if(shot!==seq) return false; fail=true; } if(shot!==seq) return false; }
    const g=shape(), was=clone(P), v=structuredClone(p.v); Object.assign(P,v); if(p.wb){ const w=PhotoAutoWB(E,P); Object.assign(P,w); Object.assign(v,w); }
    const up=p.up&&UP[p.up](), far=!!up&&steep(up); if(up&&!far) Object.assign(P,up);
    if(whole&&p.masks&&!fail) P.masks=r?r.out:[]; else if(r) P.masks=[...P.masks.filter(m=>!m.pre),...r.out.map(m=>({...m,pre:true}))].slice(0,16);
    P.pre=whole?null:strength.start(was,v,r?P.masks.filter(m=>m.pre):[],p.id,p.name); commit(); if(g!==shape()) drawPresets();
    say((whole?'보정을 붙여넣었어요.':'')+(fail?' 마스크는 만들지 못했어요.':r?.lost.length?' 이 사진에서 찾지 못해 마스크를 뺐어요: '+r.lost.join(', ')+'.':'')+(far?' 자동 수평은 사진이 많이 바뀌어서 넣지 않았어요.':''),fail||far||r?.lost.length?7000:whole?2500:0); return true; }
  finally{ applying=false; } }
const presets=PhotojamPresets({loaded:()=>loaded,P:()=>P,parts:PARTS,picks:PICKS,apply:applySet,store:{get,put},say,tell:t=>syncer.say(t),name:()=>name,key:()=>src?.key||'',mark:()=>markPresets(),basic:PRESETS.slice(1).map(([name,v])=>({id:'기본|'+name,name,group:'기본',v,masks:[]})),drawn:()=>{ markPresets(); drawPresets(); },
  fit:p=>{ for(const k in p.v) if(LIMIT[k]) p.v[k]=Math.max(LIMIT[k][0],Math.min(LIMIT[k][1],p.v[k])); return p; }});

// 여러 장에 한꺼번에 붙여넣은 보정(sync.js)을 그 사진을 처음 열 때 마무리한다: 붙여넣기 전으로 실행 취소할 수 있게 하고, AI 마스크의 자리를 찾고, 작은 그림을 다시 만든다
const low=async b=>{ const i=b&&await createImageBitmap(b).catch(()=>null); if(!i) return false; const r=Math.max(i.width,i.height)<=320; i.close(); return r; }; // 0.6.32까지는 목록의 그림을 320px로 남겼다. 다시 열면 선명한 것으로 바꾼다
// auto: 설정의 RAW 기본 프리셋에 든 마스크라는 표시. 찾은 것을 사진의 처음 모습에도 넣고, 보정한 것으로 치지 않는다
let loose={}; // "열기"로 연 사진은 src가 없어서 여기에 둔다
async function finish(was){ const s=src||loose, shot=seq; if(was&&!at){ hist=[{...ZERO(),...was},clone(P)]; at=1; sync(); } if(!s.find){ if(!src) return; if(s.rough||await low(s.img)){ if(src!==s) return; s.rough=false; stampT=setTimeout(stamp,700); } return; }
  while(applying){ await new Promise(r=>setTimeout(r,50)); if(shot!==seq||!s.find) return; } applying=true; // 앞 사진의 자리를 찾는 일이 덜 끝났으면 기다린다. 그냥 두면 이 사진에는 마스크가 들어가지 않는다
  try{ const r=await refit(s.find); if(!r||shot!==seq) return; s.find=null; s.rough=false; if(s.auto){ s.auto=false; const was=base(), out=r.out.map(m=>({...m,pre:true})), {id,name}=first, add=p=>{ const q={...p,masks:[...PhotojamMasks.copy(out),...p.masks].slice(0,16)}; if(out.length&&(!p.pre||p.pre.key===id)) q.pre={key:id,name,amt:100,from:{},to:{},...p.pre,masks:Object.fromEntries(out.map(m=>[m.id,m.amt]))}; q.log=applied.order(p.log,q); return q; };
      hist=hist.map((h,i)=>i===at||alike(h,was)?add(h):h); P=clone(hist[at]); first={...first,p:add(was),find:null}; if(!clean()) remember(true); }
    else { P.masks=[...r.out,...P.masks].slice(0,16); P.log=applied.order(P.log,P); hist[at]=clone(P); remember(true); } if(src) put('src',s); sync(); say(r.lost.length?'이 사진에서 찾지 못해 마스크를 뺐어요: '+r.lost.join(', ')+'.':'',7000); }
  catch(e){ console.error(e); if(shot===seq) say('붙여넣은 AI 마스크를 만들지 못했어요. 사진을 다시 열면 한 번 더 해 볼게요.',7000); } finally{ applying=false; } }
/* RAW 기본 프리셋 (settings.js): 아직 보정하지 않은 RAW는 고른 프리셋을 적용한 상태로 시작한다 */
const starts=p=>PhotojamSettings.anyRaw&&RAW.test(p.name);
// RAW의 처음 모습 {p: 보정값, find: 사진에서 자리를 찾아 넣을 마스크}. E에는 그 사진과 카메라 프로필이 들어 있어야 한다
async function rawStart(E,camera){ const s=await presets.at(PhotojamSettings.raw(camera)), z=ZERO(); if(!s){ if(E.profs?.start){ z.cam=E.profs.start; z.log=applied.order([],z); } return {p:z,find:null,camera}; } // 고른 프리셋이 없으면 카메라가 만든 JPG와 비슷한 색으로 시작한다
  const v=structuredClone(s.v), p={...z,...v}, m=s.masks||[], ai=m.some(q=>q.parts.some(o=>o.kind==='ai')); if(s.wb){ const w=PhotoAutoWB(E,p); Object.assign(p,w); Object.assign(v,w); }
  const up=s.up&&PhotoUpright.find(E,p,s.up); if(up&&!steep(up)) Object.assign(p,up); if(!ai) p.masks=PhotojamMasks.copy(m).map(q=>({...q,pre:true}));
  p.pre=strength.start(z,v,ai?[]:p.masks,s.id,s.name); p.log=applied.order([],p); return {p,find:ai?m:null,camera,id:s.id,name:s.name}; }
// 연 적이 없는 사진의 보정값. e: 붙여넣어 둔 것(sync.js)이 있으면 처음 모습 위에 그 값들만 얹는다. e.fresh가 true인 것은 값의 이름을 적지 않던 옛 버전에서 붙여넣은 것
function onto(s,e){ if(!e) return {p:clone(s.p),find:s.find}; const Z=ZERO(), l=Array.isArray(e.fresh)?e.fresh:Object.keys(Z).filter(k=>!same(e.p[k]??Z[k],Z[k])||k==='masks'&&e.find), q=clone(s.p); for(const k of l) if(k in e.p&&k!=='pre'&&k!=='log') q[k]=structuredClone(e.p[k]);
  q.log=applied.order(s.p.log,q); return {p:q,find:l.includes('masks')?e.find||null:s.find}; }
// 처음 모습으로 돌아갔는데 프리셋의 마스크를 아직 찾지 않았으면 찾는다
function seek(){ if(!first.find) return; Object.assign(src||loose,{find:first.find,auto:true}); finish(); }
// 설정에서 프리셋을 바꾸면, 지금 연 RAW가 처음 그대로일 때 바로 새 프리셋으로 바꾼다
async function restart(){ if(!loaded||!E.isRaw) return; const shot=seq, me=restart.turn=(restart.turn||0)+1, s=await rawStart(E,first.camera); if(shot!==seq||me!==restart.turn) return; const same0=clean(), old=base(); first=s; hist=hist.map(h=>alike(h,old)?base():h); if(!same0) return;
  P=base(); hist[at]=clone(P); ratio=0; const h=src||loose; h.find=null; h.auto=false; put('params',null); presets.opened(P.pre?.key); sync(); drawPresets(); seek(); }

const syncer=PhotojamSync({store:{get,put,del},parts:PARTS,picks:PICKS,zero:ZERO,same,order:(l,p)=>applied.order(l,p),clip:()=>presets.clip,take:(p,k)=>presets.take(p,k),cut:(c,k)=>presets.cut(c,k),
  live:()=>loaded&&src?{key:src.key,name,P,plain:clean()}:null,apply:p=>applySet(p,true),starts:p=>starts(p),reset(p){ P=p?clone({...ZERO(),...p}):base(); if(src) src.find=null; commit(); drawPresets(); if(!p) seek(); },edited:(k,on)=>lib?.edited(k,on),thumb:(p,n)=>lib.thumb(p,n),
  async settle(tell){ await retouch.settle(tell); await sharp.settle(tell); },has:k=>disk.has(k),auto:()=>autoNow(),shots:()=>newShots(),many:()=>phone||mem<=4?1:Math.max(1,Math.min(3,(navigator.hardwareConcurrency||2)>>1))}); // many: 자동 보정에서 함께 현상할 장수. a1 II 한 장에 메모리를 400MB쯤 쓴다
// 우클릭 메뉴(context.js): 사진 목록, 사진 띠, 보정 화면의 사진에서 똑같이 나온다. t: lib.targets()와 같은 모양, null이면 지금 연 사진
// 사진 목록과 사진 띠에서는 만들기 창의 종류와 삭제도 바로 고른다. 만들기는 두 장부터 된다
// 맨 위는 한 장이면 보정 복사, 여러 장이면 보정 동기화다. 방금 복사한 것이 있으면 창을 거치지 않고 그것을 붙여넣는다
const MAKES=[['stack','초점 합성'],['hdr','HDR 만들기'],['gif','GIF 만들기'],['video','영상 만들기'],['pano','파노라마 만들기']];
// 열지 않은 사진은 기억해 둔 보정에서 복사한다. p가 없으면 지금 연 사진
async function copyFrom(p){ if(!p||loaded&&src?.key===p.key) return presets.copy({P,name,key:src?.key||''}); const e=await get('edit:'+p.key); if(e?.size!==p.size) return syncer.say('‘'+p.name+'’에는 복사할 보정이 없어요. 먼저 보정한 다음 복사해 주세요.');
  presets.copy({P:{...ZERO(),...e.p,masks:[...e.find||[],...e.p.masks||[]]},name:p.name,key:p.key}); }
const menu=PhotojamMenu(), menuAt=(e,t)=>{ const l=t?.list, n=l?l.length+(t.cur?1:0):1, all=t?.all, can=all?.length?lib.acts(all):null;
  menu.open(e,all?all.length===1?all[0].name:all.length+'장 선택함':name,[all?.length>1?['보정 동기화',()=>syncer.quick(can.stills,body.classList.contains('gridOn')).catch(console.error),!can.stills.length]:['보정 복사',()=>copyFrom(all?.[0]).catch(console.error),!!all&&!n],['내보내기',()=>openSave(t),!n],['자동 보정',()=>!l||l.length===1&&src?.key===l[0].key&&loaded?autoNow():syncer.auto(l).catch(console.error),l&&!l.length],
    ...can?[...MAKES.map(([k,t])=>[t+(all.length<2?' (두 장부터)':''),()=>can.make(k),!can.make]),['삭제',can.trash,!can.trash,'danger']]:[]]); };
$('stage').addEventListener('pointerdown',e=>{ if(e.button===2&&e.pointerType==='mouse') e.stopPropagation(); },true); // 오른쪽 단추로는 칠하거나 끌지 않는다
$('stage').addEventListener('contextmenu',e=>{ if(e.pointerType==='touch'||!loaded||body.classList.contains('wait')||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; e.preventDefault(); menuAt(e,lib?.targets()||null); });

/* 자동 보정과 광학 */
const autoNow=$('auto').onclick=()=>{ if(!loaded) return; Object.assign(P,PhotoAuto(E,P)); if(E.lens?.d){ P.lens=1; P.ca=1; } commit(); drawPresets(); };
$('sr').onchange=()=>{ P.sr=+$('sr').checked; commit('sr'); }; $('rd').onchange=()=>{ P.rd=+$('rd').checked; P.rda=0; commit(); }; $('srInfo').textContent='슈퍼 해상도는 내보낼 때 가로세로를 두 배로 키워요. 원본 크기로 내보낼 때만 쓰고, 시간이 더 걸려요.';
$('lens').onchange=()=>{ P.lens=+$('lens').checked; commit(); drawPresets(); }; $('ca').onchange=()=>{ P.ca=+$('ca').checked; commit(); };
function lensInfo(){ const l=E.lens, ok=!!(l&&(l.d||l.v)); $('lens').disabled=!ok; $('lensInfo').textContent=ok?(l.name||'렌즈')+(l.v?' (왜곡, 주변부 밝기)':' (왜곡)'):E.isRaw?'이 RAW에는 렌즈 교정 정보가 없어요. 아래 막대로 맞출 수 있어요.':'카메라가 만든 JPEG는 대개 이미 교정되어 있어요. 남은 왜곡은 아래 막대로 맞출 수 있어요.'; }

/* 카메라 프로필. PC에서는 깔려 있는 라이트룸에서 찾고, 직접 넣은 파일은 이 기기에 기억한다 */
const cams={
  raw:'', list:[], seen:new Map(), lent:'', from:null, // raw: 지금 사진을 찍은 카메라, list: 쓸 수 있는 프로필 {name, model, ev, buf}, lent: 프로필을 빌려 온 카메라, from: JPEG에 입혀져 있다고 보는 프로필
  async of(camera){ // 이 카메라의 프로필을 모은다
    const m=PhotoProfile.key(camera); if(!m) return []; if(this.seen.has(m)) return this.seen.get(m); const all=[], add=b=>{ try{ const p=PhotoProfile.head(b); if(PhotoProfile.key(p.model)===m&&!all.some(q=>q.name===p.name)) all.push(p); }catch(e){ console.error(e); } };
    for(const k of await keys()) if(String(k).startsWith('dcp:'+m+':')){ const b=await get(k); if(b) add(b); }
    for(const b of await pc?.profiles(camera).catch(e=>{ console.error(e); return []; })||[]) add(new Uint8Array(b).buffer);
    if(all.length) this.seen.set(m,all); return all;
  },
  start(d,camera){ this.d=d; this.raw=camera; this.list=[]; this.lent=''; this.from=null; this.need=false; return this.turn={}; },
  async load(d){
    const me=this.start(d,d?.cam?d.camera:''); if(!this.raw){ E.setProfiles(null); return; }
    const all=await this.of(this.raw); if(me!==this.turn) return; this.list=d.look?[{name:PhotoProfile.LOOK},...all]:all; E.setProfiles(this.raws(all,d));
  },
  // start: 처음 여는 RAW에 쓸 프로필. 라이트룸 프로필이 있는 카메라는 전처럼 포토잼 기본으로 시작한다
  raws(all,d){ const lift=PhotoProfile.lift(all), m=new Map(all.map(p=>[p.name,()=>PhotoProfile.develop(PhotoProfile.parse(p.buf),d.cam,lift)])); if(d.look){ m.set(PhotoProfile.LOOK,()=>({...d.look})); if(!all.length&&d.look.fit) m.start=PhotoProfile.LOOK; } return m; },
  swaps(list,from){ return new Map(list.map(p=>[p.name,()=>PhotoProfile.swap(PhotoProfile.parse(from.p.buf),PhotoProfile.parse(p.buf))])); },
  // 화면에 열지 않은 사진의 프로필을 다른 엔진(shots.js)에 준다. d: RAW의 현상 결과나 사진 파일
  async lend(E,d){ if(d instanceof Blob){ const {src,list}=await this.mix(d); E.setProfiles(src.p?this.swaps(list,src):null); } else E.setProfiles(d.cam?this.raws(await this.of(d.camera),d):null); },
  // RAW가 아닌 사진: 이미 입혀진 색을 풀고 고른 프로필을 입힌다. 자기 카메라에 없는 프로필은 소니 a1 II(없으면 기기에 넣어 둔 다른 카메라)의 것을 빌린다
  async mix(f){
    const {camera,look}=PhotoLook.read(await f.slice(0,262144).arrayBuffer()), style=l=>l.filter(p=>/^Camera /.test(p.name)); // Adobe 표준은 RAW의 색을 처음 만드는 프로필이라 뺀다
    const own=style(await this.of(camera)), kept=(await keys()).filter(k=>String(k).startsWith('dcp:')).map(k=>k.split(':')[1]); let more=[]; for(const c of ['Sony ILCE-1M2',...kept]) if((more=style(await this.of(c))).length) break;
    return {camera,own,more,src:PhotoLook.from(own.length?own:more,look),list:[...own,...more.filter(p=>!PhotoProfile.find(own,p.name))]};
  },
  async photo(f){
    const me=this.start(f,''), {camera,own,more,src,list}=await this.mix(f);
    if(me!==this.turn) return; this.raw=camera; if(!src.p){ this.need=own.length+more.length>0; return E.setProfiles(null); }
    this.list=list; this.lent=list.length>own.length?more[0].model:''; this.from=src; E.setProfiles(this.swaps(list,src));
  },
  async add(files){
    const got=[]; let bad=0; for(const f of files) try{ const b=await f.arrayBuffer(), p=PhotoProfile.head(b); await put('dcp:'+PhotoProfile.key(p.model)+':'+p.name,b); got.push(p); }catch{ bad++; }
    if(!got.length) return say('카메라 프로필(.dcp)로 읽을 수 없는 파일이에요.',6000); this.seen.clear(); const here=got.filter(p=>PhotoProfile.key(p.model)===PhotoProfile.key(this.raw)).length;
    if(this.d) await (this.d instanceof Blob?this.photo(this.d):this.load(this.d)); sync(); drawPresets(); say('프로필 '+got.length+'개를 넣었어요.'+(bad?' 읽을 수 없는 파일 '+bad+'개는 뺐어요.':'')+(this.d?.cam&&!here?' 지금 사진의 카메라('+this.raw+')용은 아니에요.':''),6000);
  },
  sync(){
    const s=$('cam'), L=PhotoProfile, now=E&&P.cam?L.find(this.list,P.cam):null, pair=n=>n.replace(/ v\d+$/,''), show=this.list.filter(p=>p===now||!this.list.some(q=>q!==p&&q!==now&&pair(q.name)===pair(p.name)&&q.name>p.name)&&!(now&&pair(now.name)===pair(p.name)));
    const lost=P.cam&&!now&&loaded, rank=n=>n===L.LOOK?-1:/^Camera /.test(n)?0:/^Adobe/.test(n)?1:2;
    s.replaceChildren(new Option(E&&!E.isRaw&&loaded?'원래 색':'포토잼 기본',''),...show.sort((a,b)=>rank(a.name)-rank(b.name)||a.name.localeCompare(b.name)).map(p=>new Option(L.label(p.name),p.name))); if(lost) s.append(new Option(L.label(P.cam)+' (없음)',P.cam));
    $('cam2').replaceChildren(...[...s.options].map(o=>new Option(o.text,o.value))); s.value=now?now.name:P.cam; $('cam2').value=s.value; $('cam2').disabled=s.disabled=!this.list.length&&!lost;
    $('camInfo').textContent=!loaded?'':lost?(!E.isRaw&&/^Adobe /.test(P.cam)?'"'+L.label(P.cam)+'"은 RAW 사진에만 쓸 수 있어서 적용하지 않았어요.':'이 '+(E.isRaw?'카메라에는':'사진에 쓸')+' "'+L.label(P.cam)+'" 프로필이 없어서 '+(E.isRaw?'포토잼 기본 색으로':'원래 색으로')+' 보여요.')
      :this.list.some(p=>p.buf)&&!(now?.name===L.LOOK)?E.isRaw?'':this.about():now?.name===L.LOOK?this.d.look.fit?'카메라가 RAW 안에 넣어 둔 JPG에 색과 밝기를 맞췄어요. 카메라에서 고른 색 설정도 따라와요.':'이 RAW에는 견줄 카메라 JPG가 없어서 밝기만 보통 사진처럼 맞췄어요.':this.need?'RAW가 아닌 사진에 쓰려면 표준 프로필(Camera ST 또는 Camera Standard)도 추가해 주세요.':pc?'이 PC의 라이트룸에서 '+(E.isRaw?'이 카메라':'소니 카메라')+'의 프로필을 찾지 못했어요.':'라이트룸이 깔린 PC에서 '+(E.isRaw?'이 카메라':'소니 카메라')+'의 프로필 파일(.dcp)을 옮겨 와 추가해 주세요.';
  },
  // JPEG에 쓸 때 RAW와 다른 점을 알린다
  about(){
    const {p,sure,mono}=this.from, n='"'+PhotoProfile.label(p.name)+'"'; return (mono?'흑백으로 찍은 사진이라 색은 되살릴 수 없어요. ':'')
      +(sure?n+'로 찍은 사진이라, 그 색을 풀고 고른 프로필을 입혀요.':'찍을 때의 색 설정을 '+(mono?'':'알 수 없어서 ')+n+'로 보고 바꿔요.')+' RAW에 쓴 것과 비슷하지만 똑같지는 않고, 하얗게 날아간 곳은 되살아나지 않아요.'
      +(this.lent?' 이 카메라에 없는 프로필은 '+this.lent.replace(/^Sony ILCE-1M2$/,'소니 a1 II')+'의 것을 써요.':'');
  },
};
$('cam').onchange=$('cam2').onchange=e=>{ P.cam=e.target.value; commit(); drawPresets(); }; $('camGo').onclick=()=>go('profile');
$('camAdd').onclick=()=>$('camFile').click(); if(/Android/i.test(navigator.userAgent)) $('camFile').accept='*/*';
$('camFile').onchange=e=>{ const f=[...e.target.files]; e.target.value=''; if(f.length) cams.add(f).catch(x=>{ console.error(x); say('프로필을 넣지 못했어요.',6000); }); };

/* 자르기 */
const pr=()=>{ const f=E.frame(P); return f.w/f.h; };
RATIOS.forEach(([t,r])=>{ const b=document.createElement('button'); b.textContent=t; $('ratios').append(b);
  b.onclick=()=>{ ratio=r; if(r){ fitRatio(); } commit(); }; });
const compose=PhotoCompose({box:$('cropBox'),list:$('compose'),turns:$('composeTurn')});
function want(){ return ratio>0?ratio:ratio<0?(P.rot%2?E.h/E.w:E.w/E.h):0; }
function fitRatio(){ const a=want()/pr(); const c=P.crop, cx=c.x+c.w/2, cy=c.y+c.h/2; let w=1,h=1; if(a>1) h=1/a; else w=a;
  P.crop={w,h,x:Math.max(0,Math.min(1-w,cx-w/2)),y:Math.max(0,Math.min(1-h,cy-h/2))}; }
const M=PhotojamMasks({E:()=>E,P:()=>P,box:()=>box,dpr:()=>dpr,loaded:()=>loaded,shot:()=>seq,zero:ZERO,paint,sync,commit,say,leave:()=>go('edit'),aim:()=>panel?.aim});
function setCrop(on){ if(cropping===on) return; cropping=on; body.classList.toggle('crop',on); $('cropBox').hidden=!on; guide(false); view={z:0,x:0,y:0}; if(!on) drawPresets(); paint(); }
function layCrop(){ if(!cropping) return; layGuides(); const s=$('cropBox').style,c=P.crop,d=dpr; s.left=(box.x+c.x*box.w)/d+'px'; s.top=(box.y+c.y*box.h)/d+'px'; s.width=c.w*box.w/d+'px'; s.height=c.h*box.h/d+'px'; compose.lay(c.w*box.w/d,c.h*box.h/d); }
function spin(P,cw){ const c=P.crop, n=cw?1:3; P.rot=(P.rot+(P.flip?4-n:n))%4;
  P.crop=cw?{x:1-c.y-c.h,y:c.x,w:c.h,h:c.w}:{x:c.y,y:1-c.x-c.w,w:c.h,h:c.w}; [P.pv,P.ph]=cw?[-P.ph||0,P.pv]:[P.ph,-P.pv||0]; if(ratio>0) ratio=0; }
const mirror=P=>{ P.flip^=1; P.angle=-P.angle||0; P.ph=-P.ph||0; P.crop={...P.crop,x:1-P.crop.x-P.crop.w}; };
const rotate=cw=>{ spin(P,cw); commit(); drawPresets(); };
$('rotR').onclick=()=>rotate(true); $('rotL').onclick=()=>rotate(false);
$('flip').onclick=()=>{ mirror(P); commit(); drawPresets(); };
$('cropBox').onpointerdown=e=>{ e.preventDefault(); e.stopPropagation(); const el=$('cropBox'), h=e.target.dataset.h, c={...P.crop}, sx=e.clientX, sy=e.clientY, W=box.w/dpr, H=box.h/dpr, m=.05;
  el.setPointerCapture(e.pointerId);
  el.onpointermove=v=>{ if(v.pointerId!==e.pointerId) return; const dx=(v.clientX-sx)/W, dy=(v.clientY-sy)/H, cl=(a,b,t)=>Math.max(a,Math.min(b,t));
    if(!h){ P.crop={...c,x:cl(0,1-c.w,c.x+dx),y:cl(0,1-c.h,c.y+dy)}; }
    else{ const L=h[1]==='w', T=h[0]==='n', ax=L?c.x+c.w:c.x, ay=T?c.y+c.h:c.y, mw=L?ax:1-ax, mh=T?ay:1-ay;
      let w=cl(Math.min(m,mw),mw,c.w+(L?-dx:dx)), k=cl(Math.min(m,mh),mh,c.h+(T?-dy:dy)); const a=want()/pr();
      if(a){ w=Math.max(w,k*a); w=Math.min(w,mw,mh*a); k=w/a; }
      P.crop={x:L?ax-w:ax,y:T?ay-k:ay,w,h:k}; }
    layCrop(); };
  el.onpointerup=el.onpointercancel=v=>{ if(v.pointerId!==e.pointerId) return; el.onpointermove=el.onpointerup=el.onpointercancel=null; commit(); }; };
// 수평 맞추기. 안내선은 원본 좌표로 두어서 사진이 바뀌어도 따라간다
let guiding=false, guides=[];
const UP={off:()=>({angle:0,pv:0,ph:0,pf:0}),...Object.fromEntries(['auto','level','vertical','full'].map(m=>[m,()=>PhotoUpright.find(E,P,m)]))};
document.querySelectorAll('#upright button').forEach(b=>b.onclick=()=>{ if(!loaded) return; const m=b.dataset.m; if(m==='guide') return guide(!guiding); guide(false);
  const r=UP[m](); if(!r) return say(m==='vertical'?'기준으로 삼을 세로선을 찾지 못했어요. 안내선으로 직접 그어 보세요.':'기준으로 삼을 곧은 선을 찾지 못했어요. 안내선으로 직접 그어 보세요.',5000); Object.assign(P,r); commit(); drawPresets(); });
function guide(on){ if(guiding===on) return; guiding=on; guides=[]; $('guides').toggleAttribute('hidden',!on); $('cropBox').hidden=on||!cropping; document.querySelector('[data-m=guide]').classList.toggle('on',on); if(on) say('똑바로 서거나 누워야 할 선을 따라 그어 주세요. 네 개까지 그을 수 있어요.',6000); layGuides(); }
const FULL={x:0,y:0,w:1,h:1}, spot=e=>{ const r=$('stage').getBoundingClientRect(); return E.toSrc(P,((e.clientX-r.left)*dpr-box.x)/box.w,((e.clientY-r.top)*dpr-box.y)/box.h,FULL); };
function layGuides(){ if(!guiding) return; $('guides').innerHTML=guides.map(g=>{ const [a,b]=E.fromSrc(P,g[0],g[1],FULL),[c,d]=E.fromSrc(P,g[2],g[3],FULL), X=v=>((box.x+v*box.w)/dpr).toFixed(1), Y=v=>((box.y+v*box.h)/dpr).toFixed(1); return `<path d="M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}"/><circle cx="${X(a)}" cy="${Y(b)}" r="5"/><circle cx="${X(c)}" cy="${Y(d)}" r="5"/>`; }).join(''); }
$('guides').onpointerdown=e=>{ e.preventDefault(); if(guides.length>3) return say('안내선은 네 개까지예요. 안내선을 다시 누르면 새로 그을 수 있어요.',4000); const el=$('guides'), g=[...spot(e),...spot(e)], x=e.clientX, y=e.clientY; if(g.some(isNaN)) return; el.setPointerCapture(e.pointerId); guides.push(g);
  el.onpointermove=v=>{ if(v.pointerId!==e.pointerId) return; const q=spot(v); if(!q.some(isNaN)){ g[2]=q[0]; g[3]=q[1]; layGuides(); } };
  el.onpointerup=el.onpointercancel=v=>{ if(v.pointerId!==e.pointerId) return; el.onpointermove=el.onpointerup=el.onpointercancel=null;
    if(v.type==='pointercancel'||Math.hypot(v.clientX-x,v.clientY-y)<24){ guides=guides.filter(k=>k!==g); return layGuides(); }
    const r=PhotoUpright.guided(E,P,guides); if(r) Object.assign(P,r); commit(); drawPresets(); }; };
$('cropDone').onclick=$('cropOk').onclick=()=>go('edit');

/* 확대와 이동 */
const pts=new Map(); let pinch=null;
// real: 연 사진의 점 하나가 원본의 몇 점인지(한쪽 길이). 휴대폰이 RAW를 절반 크기로 열면 2다. 그래서 box.k/real이 원본에서의 비율이다
// any: 화면에 맞춘 것보다 작게도 줄인다. 이미 작으면 거기서부터 이어서 키운다
function zoomTo(k,cx,cy,any){ if(!loaded||cropping) return; k=Math.max(any?0:Math.min(box.fit,box.k),Math.min(Math.max(16*real,box.fit*4),k)); if(Math.abs(k/box.fit-1)<1e-6) return toFit();
  const r=$('stage').getBoundingClientRect(), [X,Y]=compare.over((cx-r.left)*dpr,(cy-r.top)*dpr), px=X-(box.x+box.w/2), py=Y-(box.y+box.h/2), q=k/box.k;
  view={z:k,x:view.x+px*(1-q),y:view.y+py*(1-q)}; paint(); }
const mid=()=>{ const r=$('stage').getBoundingClientRect(); return [r.left+(pane.x+pane.w/2)/dpr,r.top+(pane.y+pane.h/2)/dpr]; };
const toFit=()=>{ view={z:0,x:0,y:0}; paint(); }, full=()=>box.fit>=real?box.fit*2:real; // full: 맞춤에서 단추를 누르면 갈 크기. 100%보다 크게 보이는 작은 사진은 두 배로
$('zoom').onclick=()=>view.z?toFit():zoomTo(full(),...mid());
const st=$('stage');
st.addEventListener('wheel',e=>{ e.preventDefault(); zoomTo(box.k*Math.exp(-e.deltaY*(e.deltaMode?.04:.0018)),e.clientX,e.clientY); },{passive:false});
const twice=e=>view.z?toFit():zoomTo(Math.max(real,box.fit*2),e.clientX,e.clientY);
$('view').ondblclick=e=>retouch?.erasing||eyes?.on?0:twice(e);
$('view').onpointerdown=e=>{ $('view').setPointerCapture(e.pointerId); pts.set(e.pointerId,[e.clientX,e.clientY]); pinch=null; retouch?.pointer.down(e,pts.size); eyes?.pointer.down(e,pts.size); };
$('view').onpointermove=e=>drag(e,retouch?.pointer.move(e)||eyes?.pointer.move(e));
function drag(e,busy){ const o=pts.get(e.pointerId); if(!o) return; const n=[e.clientX,e.clientY]; 
  if(pts.size===1&&view.z&&!busy){ view.x+=(n[0]-o[0])*dpr; view.y+=(n[1]-o[1])*dpr; paint(); }
  pts.set(e.pointerId,n);
  if(pts.size===2){ const [a,b]=[...pts.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]), m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    if(pinch){ if(view.z){ view.x+=(m[0]-pinch.m[0])*dpr; view.y+=(m[1]-pinch.m[1])*dpr; } pinch.m=m; zoomTo(pinch.k*d/pinch.d,...m); } else pinch={d,k:box.k,m}; } }
$('view').onpointerup=$('view').onpointercancel=e=>{ retouch?.pointer.up(e); eyes?.pointer.up(e); pts.delete(e.pointerId); pinch=null; };
// 나란히 볼 때 보정 전 칸에서도 끌어서 옮기고 두 손가락으로 확대한다. 칠하기 같은 도구는 보정 후 칸에서만 쓴다
$('was').onpointerdown=e=>{ $('was').setPointerCapture(e.pointerId); pts.set(e.pointerId,[e.clientX,e.clientY]); pinch=null; }; $('was').onpointermove=e=>drag(e,false); $('was').onpointerup=$('was').onpointercancel=e=>{ pts.delete(e.pointerId); pinch=null; }; $('was').ondblclick=e=>twice(e);
const hold=on=>{ if(before!==on){ before=on; retouch?.before(on); $('before').classList.toggle('on',on); paint(); } };
$('before').onpointerdown=e=>{ $('before').setPointerCapture(e.pointerId); hold(true); }; $('before').onpointerup=$('before').onpointercancel=()=>hold(false);
$('before').onkeydown=e=>{ if(e.key===' '||e.key==='Enter') hold(true); }; $('before').onkeyup=$('before').onblur=()=>hold(false); $('before').oncontextmenu=e=>e.preventDefault();

/* 탭 */
PhotoPager($('panel'),$('pager'));
const TOOLS=['crop','erase','redeye','mask'], KEYS={KeyD:'edit',KeyR:'crop',KeyE:'erase',KeyM:'mask'}; // TOOLS: 사진 위에서 쓰는 도구가 있는 탭
const narrow=matchMedia('(max-width:699px)'), tabBtns=[...document.querySelectorAll('#tabs button')], panes=[...document.querySelectorAll('.pane')];
// 다른 탭으로 옮긴다. 옮긴 뒤 document에 'photojam-tab'(detail: 탭 이름)을 알린다
function go(t){ body.dataset.tab=t; tab(); }
function tools(){ const t=body.dataset.tab; panel?.aim.stop(); setCrop(t==='crop'); M.show(t==='mask'); retouch?.enter(t==='erase'); eyes?.show(t==='redeye'); person?.show(t==='person'); }
function tab(){ const t=body.dataset.tab; for(const p of panes) p.hidden=p.dataset.p!==t;
  for(const b of tabBtns){ const on=b.dataset.t===t; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); if(on&&narrow.matches) b.scrollIntoView({inline:'center',block:'nearest'}); }
  $('panel').scrollTop=0; tools(); if(t==='preset') drawPresets(); document.dispatchEvent(new CustomEvent('photojam-tab',{detail:t})); }
for(const b of tabBtns) b.onclick=()=>go(b.dataset.t);
// 내용이 없는 칸의 탭은 숨긴다
const fill=()=>{ for(const b of tabBtns) b.hidden=!panes.find(p=>p.dataset.p===b.dataset.t)?.childElementCount; }; for(const p of panes) new MutationObserver(fill).observe(p,{childList:true}); fill();
// 손댄 것이 있는 탭에 점을 찍는다
function marks(){ const z=ZERO(), far=l=>l.some(k=>!same(P[k],z[k])), has={edit:!!P.curve||far(['bw','sr','rd','pts',...ALL.map(d=>d[0]).filter(k=>!GEO.includes(k)||k==='dist'),'lens','ca']),crop:far(['rot','flip','angle','crop','pv','ph']),erase:P.erase.length>0,redeye:P.eyes.length>0,profile:!!P.cam,mask:P.masks.length>0,person:!!P.person};
  for(const b of tabBtns) b.classList.toggle('has',!!has[b.dataset.t]); }
narrow.onchange=()=>tab();

/* 열기 */
let worker, wasm, job=null, turn=0;
// 화면 밖에 둘 현상 결과의 양. a1 II 한 장이 약 300MB(휴대폰은 절반 크기로 열어 약 75MB)다. deviceMemory는 GB
const mem=navigator.deviceMemory||(phone?4:8), raws=PhotoRawCache(Math.min(phone?256:2048,mem*(phone?40:128))*1048576,!phone);
// 같은 사진을 이미 현상하고 있으면 그 결과를 기다린다
// early: 미리 해 두는 현상. 메모리가 모자라면 그만두고, 그 사진을 정말 고르면 그때 다시 한다. told: 디스크 캐시에 없어서 정말로 현상할 때 부른다
function develop(id,f,half,fine,early=false,told=()=>{}){
  if(job?.id===id&&job.half===half){ if(job.hard) told(); else job.told.push(told); return job.early&&!early?job.done.catch(()=>develop(id,f,half,fine,false,told)):job.done; }
  const me=job={id,half,early,told:[told]}; me.done=(async()=>{ try{ const my=++turn; let d=await disk.raw(id,half); if(!d) try{ if(my!==turn) throw new Error('old'); me.hard=true; for(const t of me.told) t(); d=await decodeRaw(f,half,fine,my); }catch(e){ if(early||!raws.size||!/memory|alloc/i.test(e.message)) throw e; raws.clear(); d=await decodeRaw(f,half,fine); } // 메모리가 모자라면 갖고 있던 것을 비우고 다시 한다
    d.half=half; raws.put(id,f,d); keepRaw(id,d); return d; } finally{ if(job===me) job=null; } })();
  return me.done;
}
const rawTool=async()=>{ wasm??=fetch('vendor/libraw.wasm').then(r=>{ if(!r.ok) throw new Error('wasm'); return r.arrayBuffer(); }); try{ return await wasm; }catch(e){ wasm=null; throw new Error('raw-tool'); } };
const askRaw=async(w,m)=>{ try{ return await new Promise((ok,no)=>{ w.onmessage=e=>e.data.error?no(Object.assign(new Error(e.data.error),{say:e.data.say})):ok(e.data); w.onerror=e=>no(new Error(e.message||'worker')); w.postMessage(m,[m.file]); }); } finally{ w.terminate(); } };
async function decodeRaw(f,half,fine,me=++turn){
  const bin=await rawTool(), buf=await f.arrayBuffer(); if(me!==turn) throw new Error('old'); worker?.terminate(); // 그 사이 다른 사진을 열었으면 그 작업을 끊지 않는다
  return askRaw(worker=new Worker('raw-worker.js'),{wasm:bin,file:buf,half,fine});
}
// 화면에 여는 것과 따로 도는 현상. 여럿을 함께 해도 되고, 멈추면 stop 신호로 끝낸다
async function apartRaw(f,o,stop){ const bin=await rawTool(), buf=await f.arrayBuffer(); stop?.throwIfAborted(); const w=new Worker('raw-worker.js'); let off;
  try{ return await Promise.race([askRaw(w,{wasm:bin,file:buf,...o}),new Promise((_,no)=>{ off=()=>{ w.terminate(); no(stop.reason); }; stop?.addEventListener('abort',off); })]); } finally{ stop?.removeEventListener('abort',off); } }
// 센서 값 그대로. 픽셀시프트 합치기가 쓴다
const sensorRaw=(f,stop)=>apartRaw(f,{cfa:true},stop);
// 자동 보정이 재는 데 쓸 현상. 절반 크기로 하되 목록의 그림(800px)보다 작아지지는 않게 한다. 원본 크기로 여는 것과 섞이지 않게 RAW 보관함에는 넣지 않는다
async function quickRaw(f,stop){ const d=raws.get(await raws.id(f))?.d; if(d) return d; const go=()=>apartRaw(f,{half:phone||1000},stop);
  try{ return await go(); }catch(e){ if(!raws.size||!/memory|alloc/i.test(e?.message)) throw e; raws.clear(); return go(); } }
async function bitmap(f){ try{ return await createImageBitmap(f); }catch{ const u=URL.createObjectURL(f); try{ const i=new Image(); i.src=u; await i.decode(); const c=document.createElement('canvas'); c.width=i.naturalWidth; c.height=i.naturalHeight; c.getContext('2d').drawImage(i,0,0); return c; } finally{ URL.revokeObjectURL(u); } } }
// 다음 사진 미리 열기: PC는 두 장, 휴대폰과 메모리가 적은 PC는 한 장. 아주 큰 사진은 파일만 읽어 둔다
const ahead=PhotojamAhead({read:p=>readPhoto(p),isRaw:f=>isRaw(f),has:at=>raws.has(at),
  async decode(f){ if(f.size>(phone?20:80)*1048576) return null; const b=await bitmap(f); if(b.width*b.height<=(phone?5e7:1e8)) return b; b.close?.(); return null; },
  async develop(p,f,i,live){ const e=await get('edit:'+p.key), fine=+!!(e?.size===p.size&&e.p?.rd&&!phone), id=await raws.id(f)+(fine?'|fine':''); if(!live()) return;
    if(!raws.has(id)){ if(!raws.fits(i+2)) return; await develop(id,f,phone,fine,true); } raws.link(id,ahead.at(p)); }}); // 지금 사진까지 들어갈 자리가 있을 때만
const planAhead=()=>ahead.plan(()=>body.classList.contains('gridOn')?[]:lib?.next(phone||mem<=4?1:2)||[]);
// 한 번 현상한 RAW는 모두 디스크 캐시에 둔다. 사진을 넘기는 동안 느려지지 않게, 잠깐 멈췄을 때 그때까지의 것을 함께 쓴다
let keepT=0, fresh=null; const unsaved=new Set(); // unsaved: 아직 쓰지 않은 것의 이름, fresh: 마지막 것. 앞의 것들은 메모리 한도를 지키려고 RAW 보관함에 남아 있을 때만 쓴다
function keepRaw(id,d){ unsaved.add(id); fresh={id,d}; clearTimeout(keepT); keepT=setTimeout(saveRaws,3000); }
function saveRaws(){ clearTimeout(keepT); const ids=[...unsaved], last=fresh; unsaved.clear(); fresh=null;
  return (async()=>{ for(const id of ids){ const d=last?.id===id?last.d:raws.peek(id); if(d) await disk.keep(id,d.half,d).catch(()=>{}); } })(); }
// 확장자가 없는 RAW도 알아보도록 TIFF 계열 머리글을 확인한다
async function isRaw(f){
  if(RAW.test(f.name||'')) return true; if(/\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i.test(f.name||'')) return false;
  const b=new Uint8Array(await f.slice(0,4).arrayBuffer()); return (b[0]===0x49&&b[1]===0x49&&(b[2]===0x2a||b[2]===0x55))||(b[0]===0x4d&&b[1]===0x4d&&b[3]===0x2a);
}
// 앱: 사진을 조각으로 나눠 갤러리(Pictures/포토잼)에 쓴다
async function saveToGallery(b,n){
  const call=(m,o={})=>cap.nativePromise('PhotoSaver',m,o), {id}=await call('begin',{name:n,mime:b.type});
  try{ const S=1536*1024; for(let i=0;i<b.size;i+=S){
      const data=await new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1)); r.onerror=()=>no(r.error); r.readAsDataURL(b.slice(i,i+S)); });
      await call('append',{id,data}); }
    await call('finish',{id}); }
  catch(e){ await call('cancel',{id}).catch(()=>{}); throw e; }
}
// RAW 세부 정보: 색을 채우는 방법(디모자이크)을 더 세밀한 것으로 바꿔 다시 현상한다. 보정과 실행 취소 기록은 그대로 둔다
let fineNow=0, going=0, picking=false, prior=null; // going: 다른 사진을 고른 횟수, picking: 고른 사진을 여는 중(그동안은 지금 사진을 다시 현상하지 않는다. 하면 고른 것이 무시된다), prior: 바로 앞에 연 사진의 보정값
const reopen=()=>loaded&&E.isRaw&&!phone&&(P.rd||0)!==fineNow;
function redo(){ if(picking||redo.on||!reopen()) return; let again=true;
  redo.on=(async()=>{
    // 방금 끝난 AI 결과를 아직 저장하고 있으면 기다린다. 먼저 다시 현상하면 그 결과가 사라져 다음에 또 계산한다
    const s=seq, g=going, n=opens; if(retouch?.saving||sharp?.saving){ say('AI 결과를 저장하고 있어요'); await Promise.all([retouch?.saving,sharp?.saving]); }
    if(s!==seq||g!==going){ again=n!==opens; return; } // 그 사이 다른 사진을 골랐으면 그 사진을 막지 않는다
    if(!reopen()) return say('');
    const keep={hist,at,view,p:P}; await openFile(file,false,P,src,keep); again=keep.bad!==true;
  })().finally(()=>{ redo.on=null; if(again) redo(); }); }
async function openFile(f,keep,params,from=null,again=null,was=null){
  if(nasWeb&&!document.documentElement.classList.contains('in')) return; ahead.stop(); lib?.show(false); if(!from) waiting(null); const me=++seq, raw=await isRaw(f).catch(()=>false); if(me!==seq) return; stamp(); say('사진을 여는 중이에요'); note=''; let mine='', back=false, one=1;
  if(!from&&(keep||params!==undefined)){ mine=await ownKey(f); if(me!==seq) return; if(!params){ const e=await get('edit:'+mine); if(me!==seq) return; if(e?.size===f.size){ params=e.p; back=true; } } }
  const fine=+!!(params?.rd&&!phone), histKey=from?.key||mine; let begun={p:ZERO(),find:null}, past=null;
  if(!again&&histKey){ keepHist(); past=await get('hist:'+histKey); if(me!==seq) return; if(past?.size!==(from?from.size:f.size)||!past.list?.[past.at]) past=null; }
  try{
    if(raw){ const id=await raws.id(f)+(fine?'|fine':''), old=raws.get(id); if(me!==seq) return; if(old) old.file=f; let d=old?old.d:await develop(id,f,phone,fine,false,()=>{ if(me===seq) say('RAW 파일을 현상하고 있어요'); }); if(me!==seq) return; if(from?.at) raws.link(id,from.at);
      try{ E.setRaw16(d.px,d.w,d.h,d.lens,d.cam); if(E.gl.getError()===E.gl.OUT_OF_MEMORY) throw 0; }
      catch(e){ if(d.half) throw new Error('memory'); d=await develop(id,f,true,0); if(me!==seq) return; E.setRaw16(d.px,d.w,d.h,d.lens,d.cam); }
      one=d.halved?d.part||2:1; await cams.load(d); if(me!==seq) return; begun=await rawStart(E,d.camera); if(me!==seq) return; if(d.camera) PhotojamSettings.saw(d.camera); keepRaw(id,d);
      note=(d.camera?d.camera+' ':'')+'RAW, '+d.w+'×'+d.h+(d.halved?' (이 기기에 맞춰 가로세로 '+(d.part>2?'4분의 1':'절반')+' 크기로 열었어요)':'');
    } else { const b=await ahead.image(f)||await bitmap(f); if(me!==seq) return b.close?.(); one=b.width; E.setImage(b); one/=E.w; b.close?.(); await cams.photo(f); if(me!==seq) return; if(E.shrunk) note='이 기기에서 다룰 수 있는 크기인 '+E.w+'×'+E.h+'로 줄여서 열었어요'; }
  }catch(e){ if(me!==seq) return; console.error(e);
    const heic=/\.(heic|heif)$/i.test(f.name||'');
    say(e.message==='raw-tool'?'RAW 해석기를 불러오지 못했어요. 다시 열어 보세요.':heic?'이 브라우저는 HEIC 사진을 열지 못해요. Safari로 열거나 JPEG로 바꿔 주세요.':raw?'이 RAW 파일은 아직 열 수 없어요 ('+e.message+')':'이 파일은 사진으로 열 수 없어요.');
    if(again){ again.bad=true; P.rd=fineNow; commit(); } if(!E.src) loaded=false; return; }
  if(again) Object.assign(again,{hist,at,view,p:P}); // 현상하는 동안 고치거나 실행 취소한 것을 잃지 않는다
  if(loaded&&!again) prior=clone(P); if(back) note=(note?note+'. ':'')+'전에 하던 보정을 이어서 열었어요'; stamp(); if(!again) keepHist(); src=from; own=mine; opens++; lib?.opened(src?.key); file=f; name=f.name||'사진.jpg'; loaded=true; real=one; view={z:0,x:0,y:0}; ratio=0; loose={}; const h=from||loose; if(!again){ first=begun; if(!params||from?.fresh){ const r=onto(first,params?{p:params,find:from?.find,fresh:from?.fresh}:null); h.auto=!!r.find&&r.find===first.find; h.find=r.find; if(params){ params=r.p; from.fresh=false; if(was) was=base(); syncer.opened(from.key,params,r.find); } } }
  P=params?{...ZERO(),...params}:base(); P.log=applied.order(P.log,P); hist=[clone(P)]; at=0; if(past) [hist,at]=pastHist(past,was); fineNow=fine; if(again){ ({hist,at,view}=again); P=clone(again.p); } guide(false); lensInfo(); M.reset();
  $('fileName').textContent=name; say(note,note?6000:0); if(keep){ put('file',f); put('name',name); put('params',kept()); put('src',src); }
  presets.opened(clean()?P.pre?.key:null); for(const m of [retouch,sharp]) m.open(aiKey(src?.key||own||'file',fine),[f.name,f.size].join('|')+(fine?'|fine':'')); { const id=spotId=aiKey(src?.key||own||'file',fine); spotSig=[f.name,f.size,E.w+'x'+E.h].join('|'); person.open([src?.key||'file',f.name,f.size].join('|'),id,PhotojamPerson.tag(f.name,f.size,E)); } tools(); sync(); drawPresets(); if(src) planAhead(); if(!again) finish(was);
}
if(/Android/i.test(navigator.userAgent)) $('file').accept='*/*'; // 안드로이드 파일 선택기는 형식을 제한하면 RAW를 흐리게 막는다
const openPC=f=>{ if(f) return f.item&&lib?openNas(lib.outside(f)):openFile(new File([f.data],f.name),true); };
$('open').onclick=()=>pc?pc.open().then(openPC).catch(e=>{ console.error(e); say('파일을 읽지 못했어요. 파일이 있는 곳에 연결되어 있는지 확인해 주세요.',6000); }):$('file').click();
pc?.onFile(openPC);
// 시놀로지 (설치형 앱): 고른 사진을 받아서 연다
let fetching=0;
const nasWeb=!pc&&!cap&&document.documentElement.dataset.nas==='web'; // 시놀로지에 깔아 브라우저로 여는 웹 버전 (scripts/build.sh nas)
const nasApi=pc?pc.nas:cap?PhotojamNasAndroid(cap):nasWeb?PhotojamNasWeb():null;
const folders=pc?{...pc.local,name:'PC'}:cap?PhotojamFoldersAndroid(cap,nasApi.stage):nasWeb?PhotojamFoldersWeb(phone):null; // 이 기기의 작업 폴더
const readPhoto=async p=>{ const f=await(p.ref.pc?folders.open(p.ref.path):ns.read(p)); return new File([f.data],f.name); };
// 0.7.3까지는 탐색기나 "열기"로 연 사진의 보정을 내용으로 만든 이름으로 기억했다. 처음 한 번 폴더의 사진으로 옮겨 이어서 하게 한다
async function inherit(f,key){ if(await get('edit:'+key)||await get('hist:'+key)) return f; const k=await ownKey(f); if(await get('edit:'+k)) await carry(k,key); return f; }
async function carry(a,b,left){ for(const [t,fine] of [['edit:'],['hist:'],['fix:'],['fix:',1],['poster:']]){ const x=t+aiKey(a,fine), y=t+aiKey(b,fine), v=await get(x); await(v?put(y,v):del(y)); if(!left) await drop(x); }
  if(!left) for(const t of ['ai:','ais:','face:','spot:']) for(const fine of [0,1]){ const x=t+aiKey(a,fine); await aiSaves.get(x)?.catch(()=>{}); await disk.move(x,t+aiKey(b,fine)); } } // AI 결과는 커서 옮길 때만 이름을 바꾼다
let getting=0; // 고른 사진의 크기. 미리 받는 사진의 진행률과 섞이지 않게 한다
async function openNas(p,img=''){
  const key=p.key||p.ref.path||p.ref.ns+':'+p.ref.id, at=p.time?[key,p.size,p.time].join('|'):'', kept=at&&raws.get(at)?.file, local=!!p.ref.pc, me=++fetching, was=seq, mine=()=>me===fetching&&was===seq;
  if(loaded&&src?.key===key&&src.size===p.size){ picking=false; waiting(null); say(''); lib.show(false); planAhead(); redo(); return; }
  going++; picking=true; ahead.stop(); getting=p.size; const soon=kept?null:ahead.file(at), load=()=>readPhoto(p);
  if(cropping) go('edit'); lib.show(false); lib.opened(key); waiting(img); say(kept?'':local?p.name+' 여는 중이에요':'시놀로지에서 '+p.name+' 받는 중이에요');
  // 다른 기기에서 고친 것이 있는지 그 폴더의 기록을 먼저 확인한다. 늦으면 기다리지 않고, 연 뒤에 도착하면 그때 바꾼다
  const fresh=relay?Promise.race([relay.look(key,p.size),new Promise(ok=>setTimeout(ok,1500))]):null; let n=0;
  try{ const got=kept||(soon?soon.catch(load):load()), stored=async()=>{ await fresh; n=came.get(key)||0; return get('edit:'+key); }, [f,e]=p.out?[await inherit(await got,key),await get('edit:'+key)]:await Promise.all([got,stored()]); if(!mine()) return; const old=e?.size===p.size?e:null;
    await openFile(f,true,old?.p,{key,at,path:p.ref.path||'',pc:local,size:p.size,img:old?.img||null,find:old?.find||null,rough:!!old?.rough,fresh:old?.fresh||false},null,old?.was); if((came.get(key)||0)!==n) arrived(key); if(me===fetching){ waiting(null); lib.opened(src?.key); } }
  catch(e){ if(!e.nas) console.error(e); if(mine()){ waiting(null); lib.opened(src?.key); say(e.say?e.message:local?'파일을 읽지 못했어요. 옮겼거나 지워졌으면 새로고침을 눌러 주세요.':'시놀로지에서 사진을 받지 못했어요. '+(e.nas?e.message:''),8000); } }
  finally{ if(me===fetching){ picking=false; redo(); } } }
const ns=nasApi?PhotojamNas(nasApi,p=>{ lib.closeTree(); openNas(p); }):null; // 휴대폰에서 폴더창이 연 사진을 가리지 않게 접는다
const lib=ns?PhotojamLibrary(ns,folders,{open:openNas,peek:img=>waiting(img),menu:(e,t)=>menuAt(e,t),folderMenu:(e,name,items)=>menu.open(e,name,items),sync:(l,grid)=>syncer.open(l,grid).catch(console.error),work:on=>applied?.open(on),ready:p=>ahead.ready(p),make:(l,day,kind)=>{ ahead.stop(); maker.open(l,day,kind).catch(console.error); },save:()=>$('save').click(), play:p=>player.open(p),poster:p=>player.poster(p),picture:async(k,p)=>{ const e=await get('edit:'+k); return e?.img||(e?.rough&&p&&k[0]==='/'?syncer.sketch(p):null); }, read:(dir,r)=>relay?.folder(dir,r.items,r.side), rated:(p,n)=>relay?.touch(p.key,'star',n,p.size),
  // 옮긴 사진의 보정값과 지우개로 채운 그림을 새 자리로 옮긴다
  async moved(a,b,path,onPc,left,size){ keepHist(); if(src?.key===a&&!left){ src.key=b; src.path=path; src.pc=onPc; put('src',src); showTarget(); } await carry(a,b,left); if(!left) relay?.left(a); const n=lib.given.get(b); if(n!==undefined) relay?.touch(b,'star',n,size); },
  phone:phone||!!cap,
  map:(...a)=>pc?pc.map(...a).catch(e=>{ console.error(e); say('지도를 열지 못했어요.',5000); }):open(PhotojamMapUrl(...a),'_blank')}):null;
/* 시놀로지 사진의 보정값과 별점을 다른 기기와 이어 쓰기 (relay.js) */
const came=new Map(); // 다른 기기에서 보정이 온 횟수
if(ns) relay=PhotojamRelay({store:{get,put:keepIn,keys},on:()=>PhotojamSettings.relay==='on',said:()=>setBox?.relay(),api:{list:ns.notes,read:ns.noteRead,write:ns.noteWrite},fields:{
  edit:{...PhotojamRelay.edits(ZERO,LIMIT),async read(k,size){ const e=await get('edit:'+k); return e?.size===size?e:undefined; },
    async write(k,e,size){ came.set(k,(came.get(k)||0)+1); const done=e?keepIn('edit:'+k,{...e,size,img:null,rough:true}):drop('edit:'+k); if(src?.key===k){ clearTimeout(stampT); stampT=0; src.turn=(src.turn||0)+1; arrived(k,e&&{...e,size}).catch(console.error); } await done; lib.edited(k,!!e); }}, // 보고 있는 사진은 기다리지 않고 바로 바꾼다. 그 틈에 고치면 옛 값이 새것으로 적힌다. 그리던 작은 그림은 옛 보정이라 버린다
  star:{...PhotojamRelay.stars,read:async k=>lib.given.get(k),async write(k,n){ lib.starred(k,n||0); }}}});
// 지금 보고 있는 사진을 다른 기기에서 고쳤다. 화면을 그 보정으로 바꾸되, 실행 취소로 돌아갈 수 있게 한 단계로 더한다
async function arrived(key,e){ if(e===undefined||applying){ while(applying) await new Promise(r=>setTimeout(r,300)); e=await get('edit:'+key); } if(src?.key!==key||!loaded||picking) return; const r=e?.size===src.size?e.fresh?onto(first,e):{p:e.p,find:e.find||null}:null, q=r?{...ZERO(),...r.p}:base(); if(alike(q,P)&&!r?.find) return;
  if(cropping) go('edit'); clearTimeout(stampT); stampT=0; Object.assign(src,{img:null,find:r?.find||null,auto:false,rough:!!r}); P=clone(q); P.log=applied.order(P.log,P); hist=[...hist.slice(Math.max(0,at-99),at+1),clone(P)]; at=hist.length-1; ratio=0;
  put('params',kept()); clearTimeout(histSaveT); histSaveT=setTimeout(keepHist,1000); sync(); drawPresets(); say('다른 기기에서 한 보정을 이어서 불러왔어요',4000); finish(); }
if(relay){ addEventListener('focus',()=>relay.again()); addEventListener('online',()=>relay.again()); addEventListener('pagehide',()=>relay.flush()); document.addEventListener('visibilitychange',()=>{ document.hidden?relay.flush():relay.again(); }); setInterval(()=>{ if(!document.hidden) relay.again(false); },60000);
  // 앱을 쓰는 동안에는 보고 있는 사진을 10초, 목록의 폴더를 30초마다 본다. 손을 뗀 지 3분이 지나면 시놀로지의 디스크가 쉴 수 있게 멈춘다
  let used=Date.now(), n=0; for(const t of ['pointerdown','pointermove','keydown','wheel']) addEventListener(t,()=>{ if(Date.now()-used>180000) relay.again(); used=Date.now(); },{passive:true,capture:true}); setInterval(()=>{ if(!document.hidden&&Date.now()-used<180000) relay.watch(src?.key,++n%3?0:12); },10000); } // 뒤의 것은 아직 못 올린 것만
// 고른 사진으로 GIF, 영상 만들기 (make.js). 만든 파일은 첫 사진이 있는 폴더에 넣고 목록을 새로 고친다
const folderOf=p=>p.ref.path.slice(0,p.ref.path.lastIndexOf('/'));
const player=PhotojamPlayer({read:p=>readPhoto(p),store:{get,put}});
let saving=null; const newShots=()=>PhotojamShots({quick:quickRaw,get,aiGet,aiKey,put,async aiKeep(k,v,spare){ const n=v.blob?.size??spotSize(v); if(spare&&!await disk.room(k,n)) return; await put(k,v); await disk.kept(k,n); },read:readPhoto,thumb:(p,n)=>lib.thumb(p,n),isRaw,bitmap,zero:ZERO,same,phone,profiles:(E,d)=>cams.lend(E,d),starts,begin:async(E,camera,e)=>onto(await rawStart(E,camera),e),
  // 내보내기와 만들기에서 현상한 것도 디스크 캐시에 둔다. 앞 사진을 다 쓴 뒤에 다음 사진을 현상해서 메모리에 쌓이지 않게 한다
  async develop(f,fine,told){ await saving; const id=await raws.id(f)+(fine?'|fine':''), d=raws.get(id)?.d||await develop(id,f,phone,fine,false,told); keepRaw(id,d); saving=saveRaws(); return d; }});
const maker=lib&&PhotojamMake({ read:readPhoto, head:p=>(p.ref.pc?folders:ns).part(p.ref.path,0,65536),
  shots:newShots,
  thumb:async p=>(await get('edit:'+p.key))?.img||lib.thumb(p), play:(b,n)=>player.show(b,n), folder:p=>{ const d=folderOf(p); return (p.ref.pc&&folders.label?folders.label(d):d).split('/').pop()||d; },
  async save({blob,name,poster},p){ const dir=folderOf(p), own=!!p.ref.pc; if(own&&folders.readOnly) throw Object.assign(new Error('이 화면에서는 이 기기의 폴더에 바로 저장할 수 없어요.'),{say:true}); if(own) await folders.ready?.(dir);
    const data=pc?await blob.arrayBuffer():blob, n=await(own?folders.save(name,data,dir):ns.save(name,data,dir)), ref={path:dir+'/'+n,...(own?{pc:true}:{sm:true})}, key=(own?'pc:':'')+ref.path;
    if(poster) await put('poster:'+key,poster); lib.made({name:n,size:blob.size,time:Date.now()/1000,ref},dir); return n; },
  // 원본이 있는 폴더에 쓸 수 없을 때
  elsewhere:{ name:cap?'휴대폰 갤러리에 저장':pc?'내보내기 폴더에 저장':'내려받기',
    async save({blob,name}){ if(cap){ await saveToGallery(blob,name); return name+' 파일을 갤러리의 포토잼 앨범에 저장했어요.'; } if(pc){ const n=await pc.save(name,await blob.arrayBuffer()); return n+' 파일을 내보내기 폴더('+await pc.folder()+')에 저장했어요.'; }
      const a=document.createElement('a'), u=URL.createObjectURL(blob); a.href=u; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(u),60000); return name+' 파일을 내려받았어요.'; } }});
if(maker){ PhotojamMakeMovie(maker,{phone}); PhotoCombineKinds(maker,{phone}); if(!phone) PhotojamShift(maker,{isRaw:PhotojamInfo.raw,decode:sensorRaw}); } // 픽셀시프트는 메모리를 많이 써서 PC에서만 된다
// 사람별로 사진 찾기: 사진 목록이 보이는 동안 얼굴을 찾고, 검색 창에 "사람" 줄을 붙인다
const facesBox=document.createElement('div'); facesBox.id='people';
const faces=lib&&PhotojamFaces({box:facesBox,ready:()=>body.classList.contains('gridOn')&&!cull?.running,changed:()=>lib.filterChanged(),near:()=>lib.photos(),
  async look(p){ if(!p.ref.pc) return PhotojamFaces.picture(await ns.thumb(p.ref,true),0); const t=await folders.thumb(p.ref.path,true); if(!t) throw new Error('no thumb'); return t instanceof Blob?PhotojamFaces.picture(t,0):PhotojamFaces.picture(t.data,t.turn); }});
// 사진 고르기: 연사 묶기, 흔들림과 눈 감음 찾기, 추천, 고름과 버림. 이 기기의 사진은 원본에서 재서 더 정확하다
const cull=lib&&PhotojamCull({ready:()=>body.classList.contains('gridOn'),photos:()=>lib.photos(),near:()=>lib.near(),changed:top=>lib.cullChanged(top),trash:l=>lib.trash(l),back:()=>lib.unflag(),facts:async p=>(await lib.facts(p)).m,
  async look(p){ if(!p.ref.pc) return PhotojamFaces.picture(await ns.thumb(p.ref,true),0); const t=await folders.thumb(p.ref.path,true); if(!t) throw new Error('no thumb'); return t instanceof Blob?PhotojamFaces.picture(t,0,2560,4e6):PhotojamFaces.picture(t.data,t.turn,2560,4e6); }});
if(cull) lib.setCull(cull);
if(faces){ lib.addFilter({id:'people',name:'사람',el:facesBox,on:()=>faces.active,test:faces.test,text:faces.text,clear:faces.clear}); lib.onBook(faces.feed); lib.onDrop(faces.drop);
  document.addEventListener('photojam-photo',e=>{ const d=faces.who(e.detail); $('infoMore')?.replaceChildren(...(d?[d]:[])); }); }
if(ns){ $('nasBtn').onclick=()=>ns.open().catch(e=>{ console.error(e); say(e.message,6000); });
  nasApi.onProgress((got,total)=>{ if(total&&!(ahead.reading&&total!==getting)&&/ 받는 중/.test($('msg').textContent)) $('msg').textContent=$('msg').textContent.replace(/ 받는 중.*/,' 받는 중 '+Math.floor(got/total*100)+'%'); }); }
// 받는 동안에는 앞 사진 대신 작은 그림을 보여 주고, 앞 사진을 잘못 보정하거나 저장하지 않게 막는다
function waiting(img){ const on=img!==null; body.classList.toggle('wait',on); document.querySelector('aside').inert=$('tools').inert=on; $('save').disabled=on; $('peek').hidden=!img; if(img) $('peek').src=img; else $('peek').removeAttribute('src'); }
$('file').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; if(f) openFile(f,true); };
const dropped=l=>{ const x=[...l].filter(f=>/\.xmp$/i.test(f.name)); if(x.length) return presets.load(x); if(l[0]) openFile(l[0],true); };
addEventListener('dragover',e=>{ e.preventDefault(); if(!lib?.dragOver(e)) st.classList.add('drop'); }); addEventListener('dragleave',e=>{ if(!e.relatedTarget){ st.classList.remove('drop'); lib?.dragLeave(); } });
addEventListener('drop',e=>{ e.preventDefault(); st.classList.remove('drop'); if(!lib?.drop(e)) dropped(e.dataTransfer.files); });
addEventListener('paste',e=>{ const f=[...(e.clipboardData?.files||[])][0]; if(f) openFile(f,true); });

/* 내보내기 */
let dl=null, out=null, url=null;
self.claude?.use?.('downloads').then(d=>dl=d,()=>{});
const clear=()=>{ out=null; if(url) URL.revokeObjectURL(url); url=null; $('saveImg').hidden=true; $('saveImg').removeAttribute('src'); $('saveInfo').textContent=''; $('saveGo').disabled=false; delete $('saveGo').dataset.done; $('saveGo').textContent=many?.length>1?'사진 '+many.length+'장 내보내기':'내보내기'; $('reveal').hidden=true; };
let goal='pc', toNas=false, goalDir='', many=null, showTarget=()=>{}; // goal: 고른 저장 위치. src는 원본이 있는 시놀로지나 이 기기의 폴더
const srcDir=()=>src?.path&&!(src.pc&&folders?.readOnly)?src.path.slice(0,src.path.lastIndexOf('/')):'';
if(pc||ns){ let pcDir='', nasDir='', ready=false;
  // 원본이 있는 폴더들. 고른 사진이 여러 폴더에 있으면 저마다 제 폴더에 넣는다
  const homes=()=>many?many.some(p=>p.ref.pc&&folders?.readOnly)?[]:[...new Set(many.map(folderOf))]:srcDir()?[srcDir()]:[], own=()=>!!(many?many[0]?.ref.pc:src?.pc);
  const show=showTarget=()=>{ const h=homes(), t=goal==='src'&&!h.length?nasDir?'nas':'pc':goal, d=t==='src'?h.length>1?'사진마다 원본이 있는 폴더 ('+h.length+'곳)':h[0]:t==='nas'?nasDir||'폴더를 골라 주세요':pcDir; toNas=t==='nas'||t==='src'&&!own(); goalDir=d; $('srcOpt').hidden=$('srcOpt').disabled=!h.length; $('dir').textContent=t==='src'&&h.length===1&&!toNas&&folders.label?folders.label(d):d; $('dir').title=d; $('dirRow').hidden=!pc&&t==='pc'; $('dirPick').hidden=!pc&&!toNas||h.length>1&&t==='src'; $('target').value=t; };
  const took=i=>{ relay?.account(i.account,i.ready).catch(console.error); $('nasBtn').hidden=!i.on; nasDir=i.dir; ready=i.ready; goal=i.target==='nas'&&!i.dir?'pc':i.target; show(); }, oops=e=>{ console.error(e); $('saveInfo').textContent=e.nas?e.message:'내보낼 곳을 바꾸지 못했어요.'; show(); };
  const pickNas=async()=>{ const d=await ns.pick($('target').value==='src'&&!own()?{dir:homes()[0]}:{}); if(d){ clear(); took(await ns.target('nas',d)); } else took(await ns.info()); }; // 고르지 않고 닫으면 그대로 둔다
  if(cap) $('here').textContent='휴대폰 갤러리'; if(nasWeb) $('here').textContent='이 기기로 내려받기'; show(); pc?.folder().then(d=>{ pcDir=d; show(); });
  $('dirPick').onclick=()=>toNas?pickNas().catch(oops):pc.chooseFolder().then(async d=>{ if(d!==pcDir){ clear(); pcDir=d; if(goal==='src') return took(await ns.target('pc')); } show(); }).catch(oops);
  if(ns){ $('targetRow').hidden=false; ns.info().then(took).catch(oops); ns.onChange(i=>{ took(i); lib.info(i); }); ns.onDir(lib.addNas); lib.onTarget(took);
    $('target').onchange=()=>{ clear(); const t=$('target').value; (t==='nas'&&!(nasDir&&ready)?pickNas():ns.target(t).then(took)).catch(oops); }; }
  if(pc) $('reveal').onclick=()=>pc.reveal(); }
// 한 장이면 지금 연 사진이거나 고른 사진, 여러 장이면 고른 사진 모두(export.js). many가 null이면 지금 연 사진
const fileInfo=(o,r)=>r.canvas.width+'×'+r.canvas.height+', '+(o.b.size/1048576).toFixed(1)+'MB'+(r.reduced?' (기기 한계로 줄였어요)':'')+(r.small?' (이 기기에서는 슈퍼 해상도를 쓰지 못해 원래 크기로 만들었어요)':'')+(o.bare?' (촬영 정보를 읽지 못해 뺐어요)':'');
// 지금 연 사진을 보정한 모습으로 만든다
async function shoot(size,tell){ while(redo.on){ tell('RAW 세부 정보를 적용하고 있어요'); await redo.on.catch(()=>{}); } await retouch.settle((t,p)=>tell(t+(p==null?'':Math.round(p*100)+'%'))); await person.settle(tell); await sharp.settle((t,p)=>tell(t+Math.round(p*100)+'%'));
  const r=await E.render(clone(P),size,p=>tell('만드는 중 '+Math.round(p*100)+'%')); if(P.sr&&!size) await PhotojamExport.grow(r,phone,tell); return r; }
// 다 만든 파일을 넣고 새 이름을 돌려준다. at: {nas:true,dir}, {near:true,dir}: 이 기기의 폴더, {}: PC의 내보낼 폴더, 휴대폰 갤러리, 브라우저의 내려받기
async function store(o,at={}){ const data=async()=>pc?await o.b.arrayBuffer():o.b, add=(n,ref)=>lib.added({name:n,size:o.b.size,time:Date.now()/1000,ref:{path:at.dir+'/'+n,...ref}},at.dir);
  if(at.nas){ const n=await ns.save(o.n,await data(),at.dir); add(n,{sm:true}); return n; }
  if(at.near){ const n=await folders.save(o.n,await data(),at.dir); add(n,{pc:true}); return n; }
  if(cap){ await saveToGallery(o.b,o.n); return o.n; } if(pc) return pc.save(o.n,await data());
  const u=URL.createObjectURL(o.b), a=document.createElement('a'); a.href=u; a.download=o.n; a.click(); setTimeout(()=>URL.revokeObjectURL(u),60000); return o.n; }
// 프레임과 잡지 표지. 미리보기는 작게 만든 사진으로 그린다
let peek=null; const isOpen=p=>!p||loaded&&src?.key===p.key;
const decor=PhotojamDecor({phone,changed:()=>clear(),size:()=>+$('size').value,
  async picture(p,n){ if(isOpen(p)){ const r=await shoot(n,()=>{}), o=E.outSize(P); paint(); r.canvas.full=Math.min(E.max,Math.max(o.w,o.h))*(P.sr?2:1); return r.canvas; } ahead.stop(); return (peek??=newShots()).frame(p,n); },
  async facts(p){ if(p&&!isOpen(p)||p&&lib) return lib.facts(p); const f=file, m=await PhotojamInfo.read(async(at,n)=>new Uint8Array(await f.slice(at,at+n).arrayBuffer()),f.size); return {m,day:m.day||PhotojamInfo.local((f.lastModified||Date.now())/1000)}; }});
// 내보낸 파일에 넣을 촬영 정보. p가 없으면 지금 연 사진
const shotInfo=async p=>{ if(PhotojamSettings.meta==='drop') return null; const f=file; return p?PhotojamExportInfo.read((at,n)=>(p.ref.pc?folders:ns).part(p.ref.path,at,n),p.size):PhotojamExportInfo.read(async(at,n)=>new Uint8Array(await f.slice(at,at+n).arrayBuffer()),f.size); };
const exporter=lib&&PhotojamExport({shots:newShots,edit:p=>get('edit:'+p.key),open:p=>loaded&&src?.key===p.key?shoot:null,store,phone,decor,info:shotInfo});
const settings=()=>({fmt:{type:$('fmt').value,q:+$('quality').value/100},size:+$('size').value});
try{ for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem('photojam-export'))||{})) if([...$(k).options].some(o=>o.value===v)) $(k).value=v; }catch{}
// 파일 이름. 여러 장이면 적은 이름 뒤에 화면에 놓인 순서대로 1번부터 붙인다. nums: 사진 → 번호. 남은 사진만 다시 할 때도 처음 번호를 쓴다
let nums=new Map(); const plainName=n=>n.replace(/\.[^.]+$/,''), ownName=n=>plainName(n)+'_포토잼';
const nameOf=p=>{ const s=PhotojamExport.clean($('saveName').value,p?'포토잼':ownName(name)); return !p?s:nums.size<2?PhotojamExport.clean($('saveName').value,ownName(p.name)):$('naming').value==='own'?ownName(p.name):s+'_'+nums.get(p.key); };
function sample(){ const l=many, x='.'+$('fmt').value, own=nums.size>1&&$('naming').value==='own'; $('qualityRow').hidden=$('fmt').value==='png'; $('naming').hidden=!l||nums.size<2; $('saveName').hidden=own;
  $('saveSample').textContent=l&&!l.length?'':'예: '+nameOf(l?.[0])+x+(l?.length>1?' ~ '+nameOf(l.at(-1))+x:''); if(!running&&!$('saveGo').dataset.done) $('saveGo').textContent=l?.length>1?'사진 '+l.length+'장 내보내기':'내보내기'; }
let picks=null, running=null; // picks: lib.targets()의 값, running: 여러 장을 내보내는 중이면 {halt}
function what(){ if(picks) many=picks.cur&&$('saveAlso').checked?[picks.cur,...picks.list]:picks.list; const l=many;
  $('saveWhat').textContent=!l?name:l.length>1?'사진 '+l.length+'장을 모두 내보내요.':l.length?l[0].name:'내보낼 사진을 먼저 골라 주세요.'; if(picks?.skip) $('saveWhat').textContent+=' 영상과 GIF '+picks.skip+'개는 빼요.'; $('saveGo').disabled=!!l&&!l.length; nums=new Map(l?.map((p,i)=>[p.key,i+1])); sample(); }
$('save').onclick=()=>openSave(lib?.targets()||null);
function openSave(t){ if($('save').disabled||$('saveBox').open) return; picks=t; many=null;
  if(picks&&!picks.cur&&picks.list.length===1&&loaded&&src?.key===picks.list[0].key) picks=null; if(!picks&&!loaded) return;
  clear(); $('saveAlso').checked=true; $('saveAlsoRow').hidden=!picks?.cur; $('saveAlsoText').textContent=picks?.cur?'지금 보는 사진('+picks.cur.name+')도 함께':''; what();
  const first=many?.[0], d=many?.length>1&&folderOf(first); $('saveName').value=d?(first.ref.pc&&folders.label?folders.label(d):d).split('/').pop()||'포토잼':ownName(first?.name||name); sample();
  if(loaded&&retouch.painted&&(!many||many.some(p=>p.key===src?.key))) $('saveInfo').textContent='지우개로 칠해 두고 아직 지우지 않은 곳이 있어요. 그대로 내보내면 지워지지 않아요.'; showTarget(); $('saveBox').showModal(); decor.photos(many,true); }
$('saveAlso').onchange=()=>{ clear(); what(); showTarget(); decor.photos(many); };
for(const id of ['fmt','quality','size','naming']) $(id).onchange=()=>{ clear(); sample(); decor.redraw(); try{ localStorage.setItem('photojam-export',JSON.stringify(Object.fromEntries(['fmt','quality','size','naming'].map(k=>[k,$(k).value])))); }catch{} }; $('saveName').oninput=()=>{ clear(); sample(); };
$('saveName').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); if(!e.isComposing&&!$('saveGo').disabled) $('saveGo').click(); } };
const halt=()=>{ if(!running) return false; running.halt=true; $('saveCancel').disabled=true; $('saveCancel').textContent='멈추는 중'; return true; };
$('saveCancel').onclick=e=>{ if(halt()) e.preventDefault(); }; $('saveBox').oncancel=e=>{ if(running) e.preventDefault(); }; // 여러 장을 내보내는 동안에는 Esc로 닫히지 않는다
$('saveBox').onclose=()=>{ decor.close(); peek?.close(); peek=null; if(!running&&picks){ picks=many=null; planAhead(); } };
async function saveMany(){
  const info=$('saveInfo'), lock=['fmt','quality','naming','saveName','size','target','dirPick','saveAlso','saveGo'], me=running={halt:false}, l=many, t=ns?$('target').value:'pc', dir=goalDir; let wake=null;
  const to=p=>t==='src'?{[p.ref.pc?'near':'nas']:true,dir:folderOf(p)}:t==='nas'?{nas:true,dir}:{};
  for(const id of lock) $(id).disabled=true; $('saveCancel').textContent='멈춤'; $('reveal').hidden=true; $('saveBar').value=0; $('saveBar').hidden=false; ahead.stop(); decor.lock(true);
  let r=null; try{ if(t==='src'&&folders?.ready) for(const d of new Set(l.filter(p=>p.ref.pc).map(folderOf))) await folders.ready(d); // 웹 버전은 단추를 누른 바로 뒤에만 쓸 허락을 물을 수 있다
    navigator.wakeLock?.request('screen').then(w=>{ if(running===me) wake=w; else w.release(); },()=>{}); // 휴대폰 화면이 꺼지면 계산이 멈춘다
    await decor.idle(); peek?.close(); peek=null; r=await exporter(l,{...settings(),names:nameOf,to,halted:()=>me.halt,tell:(s,q)=>{ info.textContent=s; $('saveBar').value=q; }}); }
  catch(e){ if(!e.say) console.error(e); info.textContent=e.say?e.message:'내보내지 못했어요. 다시 눌러 주세요.'; }
  running=null; decor.lock(false); wake?.release().catch(()=>{}); paint(); for(const id of lock) $(id).disabled=false; $('saveCancel').disabled=false; $('saveCancel').textContent='닫기'; $('saveBar').hidden=true; if(!r) return;
  const where=t==='src'?'원본이 있는 폴더에':t==='nas'?'시놀로지 '+dir+' 폴더에':cap?'갤러리의 포토잼 앨범에':pc?'내보낼 폴더에':'이 기기로';
  info.textContent=PhotojamExport.report(r,l.length,where); $('reveal').hidden=!pc||!r.done||!(t==='pc'||t==='src'&&l.some(p=>p.ref.pc));
  // 못 한 사진이 있으면 그 사진들만 다시 한다
  const rest=[...r.bad.map(b=>b.p),...r.left]; $('saveGo').dataset.done='1'; if(rest.length){ many=rest; picks={list:rest,skip:0,cur:null}; $('saveAlsoRow').hidden=true; sample(); showTarget(); $('saveWhat').textContent='아직 내보내지 않은 사진 '+rest.length+'장'; $('saveGo').textContent=rest.length+'장 다시 내보내기'; decor.photos(rest); } else $('saveGo').textContent='다시 내보내기'; }
$('saveGo').onclick=async()=>{ if(many) return many.length&&!running&&saveMany();
  const info=$('saveInfo'), go=$('saveGo'), near=$('target').value==='src'&&!toNas; go.disabled=true; decor.lock(true); // near: 이 기기에서 원본이 있는 폴더
  try{
    if(near) await folders.ready?.(srcDir());
    if(!out){ const set=settings(), say=t=>info.textContent=t; await decor.idle(); const r=await shoot(decor.need(set.size,null),say), d=await decor.apply(r.canvas,null,set.size,say); r.canvas=d.canvas; r.reduced||=d.cut; const o=await PhotojamExport.pack(r.canvas,settings().fmt,nameOf(),shotInfo); out={...o,t:fileInfo(o,r)}; r.canvas.width=r.canvas.height=0; paint(); }
    info.textContent=out.t;
    if(toNas){ const d=goalDir; info.textContent=out.t+' 시놀로지에 올리는 중이에요.'; const n=await store(out,{nas:true,dir:d}); info.textContent=out.t+' 시놀로지 '+d+' 폴더에 '+n+' 파일로 내보냈어요.'; }
    else if(near){ const n=await store(out,{near:true,dir:srcDir()}); info.textContent=out.t+' 원본이 있는 폴더에 '+n+' 파일로 내보냈어요.'; $('reveal').hidden=!pc; }
    else if(cap){ await store(out); info.textContent=out.t+' 갤러리의 포토잼 앨범에 내보냈어요.'; }
    else if(pc){ const n=await store(out); info.textContent=out.t+' '+n+' 파일로 내보냈어요.'; $('reveal').hidden=false; }
    else if(dl){ await dl.save({filename:out.n,data:out.b}); info.textContent=out.t+' 파일을 내보냈어요.'; }
    else if(self.claude){ url??=URL.createObjectURL(out.b); $('saveImg').src=url; $('saveImg').hidden=false; info.textContent=out.t+' 바로 내보낼 수 없는 화면이에요. 사진을 길게 누르거나 오른쪽 클릭해서 저장해 주세요.'; }
    else { await store(out); info.textContent=out.t+' 파일을 내보냈어요.'; }
  }catch(e){ console.error(e); const c=e?.code;
    info.textContent=e.say?e.message:toNas&&out?'시놀로지로 내보내지 못했어요. '+(['auth','signed-out','cert'].includes(e.nas?.code)?'변경을 눌러 다시 연결해 주세요.':e.nas?e.message:''):(pc||near)&&out?'내보낼 폴더에 쓰지 못했어요. 폴더에 연결되어 있는지, 쓰기 권한과 남은 공간이 있는지 확인해 주세요.':cap?'갤러리로 내보내지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요.':c==='declined'?'내보내기를 취소했어요.':c==='rate_limited'?'잠시 뒤에 다시 눌러 주세요.':c?'이 화면에서는 내보낼 수 없어요. 사진을 길게 누르거나 오른쪽 클릭해서 저장해 주세요.':'사진을 만들지 못했어요. 크기를 줄여서 다시 해 보세요.';
    if(!cap&&!pc&&c&&out&&c!=='declined'&&c!=='rate_limited'){ url??=URL.createObjectURL(out.b); $('saveImg').src=url; $('saveImg').hidden=false; } }
  go.disabled=false; decor.lock(false); if(out) go.textContent='다시 내보내기';
};

// 앱의 뒤로 가기: 열린 창, 자르기 순서로 닫고 마지막에는 앱을 내린다(작업은 남는다)
cap?.addListener?.('App','backButton',()=>{ if(menu.back()) return; if($('autoBox').open) return $('autoStop').click(); if(ns?.back()||faces?.back()) return; if(setBox?.close()||help?.close()) return; if($('licBox').open) $('licBox').close(); else if($('partBox').open) $('partBox').close(); else if(player.close()||maker?.close()||syncer.close()) return; else if($('saveBox').open){ if(!halt()) $('saveBox').close(); } else if(applied?.close()||lib?.closeTree()||lib?.back()) return; else if(TOOLS.includes(body.dataset.tab)&&!body.classList.contains('gridOn')) go('edit'); else if(!body.classList.contains('gridOn')&&compare.close()) return; else if(lib?.show(true)) return; else cap.nativePromise('App','minimizeApp',{}); });
// 라이트룸의 단축키 (keys.js)와 설명서 (help.js)
let help=null;
const keysOn=PhotojamKeys({lib,web:!pc&&!cap,ready:()=>loaded&&!body.classList.contains('wait'),go,aim:()=>panel?.aim,help:k=>help.open(k),
  // 목록에서 고른 사진을 보정 화면에 열고 fn을 한다. 고른 사진이 없으면 연 사진으로 돌아간다
  enter(fn){ const n=lib?.now(), p=n?.p; if(p&&PhotojamSynology.plays(p.name)){ if(!fn) player.open(p); return true; } if(!p&&!loaded) return false;
    if(!p||loaded&&src?.key===p.key){ lib.show(false); fn?.(); return true; } openNas(p,n.img).then(()=>{ if(loaded&&src?.key===p.key&&!body.classList.contains('gridOn')) fn?.(); }); return true; },
  zoom:d=>zoomTo(d?box.k*1.25**d:real,...mid(),!d), guide:()=>guide(!guiding), mask(k){ if(body.dataset.tab!=='mask') go('mask'); M.start(k); },
  // lock: 지금 비율로 고정하거나 풀기, turn: 가로와 세로 바꾸기, orig: 원본 비율
  crop(how){ const now=P.crop.w/P.crop.h*pr(); if(how==='lock') ratio=ratio?0:now; else { const free=!ratio; ratio=how==='orig'?-1:1/now; fitRatio(); if(free&&how==='turn') ratio=0; } commit(); return !!ratio; },
  previous(){ if(!prior) return false; applySet(presets.take(prior,PARTS.filter(p=>p[3]).map(p=>p[0])),true).catch(console.error); return true; }});
help=PhotojamHelp(keysOn);
const undo=()=>retouch?.back()||step(-1); // 칠해 두고 아직 안 지운 획이 있으면 그것부터 뺀다
$('undo').onclick=undo; $('redo').onclick=()=>step(1);
let tabbed=false; addEventListener('keydown',e=>{ if(e.key==='Tab') tabbed=true; },true); addEventListener('pointerdown',()=>{ tabbed=false; },true); // 초점을 Tab으로 옮겼는지
// 위쪽 단추로 연 창을 닫으면 초점이 그 단추로 돌아와 화살표와 별점 글쇠를 가로챈다. Tab으로 고른 단추만 그대로 둔다
document.addEventListener('close',()=>{ const f=document.activeElement; if(!tabbed&&f?.closest('body>header')) f.blur(); },true);
addEventListener('keydown',e=>{ if(document.querySelector('dialog[open]')) return; const m=e.ctrlKey||e.metaKey, k=e.key.toLowerCase(), text=!!e.target.matches?.('textarea,input:not([type=range],[type=checkbox],[type=number])'), inGrid=body.classList.contains('gridOn');
  if(m&&(k==='z'||k==='y')&&(text||inGrid)){ if(!text){ e.preventDefault(); if(k!=='z'||e.shiftKey||!lib?.unflag()) keysOn.tip(k==='z'&&!e.shiftKey?'되돌릴 고름, 버림 표시가 없어요. 보정은 보정 화면에서 되돌려요':'다시 실행은 보정 화면에서 할 수 있어요'); } return; } // 목록에서는 고름과 버림 표시만 되돌린다. 보이지 않는 사진의 보정은 취소하지 않는다
  if(m&&k===','){ e.preventDefault(); setBox?.open(); } else if(m&&k==='z'){ e.preventDefault(); e.shiftKey?step(1):undo(); } else if(m&&k==='y'){ e.preventDefault(); step(1); }
  else if(m&&e.shiftKey&&e.code==='KeyC'){ e.preventDefault(); if(!body.classList.contains('gridOn')) presets.copy(); } else if(m&&e.shiftKey&&e.code==='KeyV'){ e.preventDefault(); if(!body.classList.contains('gridOn')) presets.paste(); else if(lib) syncer.open(lib.picked().filter(p=>!PhotojamSynology.movie(p.name)),true).catch(console.error); }
  else if(m&&k==='o'){ e.preventDefault(); $('open').click(); } else if(m&&k==='s'){ e.preventDefault(); $('save').click(); }
  // 자르기 완료. 방금 누른 단추나 막대에 초점이 남아 있어도 끝낸다. Tab으로 고른 단추만 그 단추를 누른다. 휴대폰 자판의 확인은 숫자만 정한다
  else if(e.key==='Enter'&&cropping&&!m&&!body.classList.contains('gridOn')&&!(tabbed&&e.target.tagName==='BUTTON')&&!(e.target.type==='number'&&matchMedia('(pointer:coarse)').matches)){ e.preventDefault(); if(e.repeat) return; document.activeElement?.blur(); go('edit'); }
  else if(e.target.type==='number'&&!m&&(e.key==='Enter'||e.key==='Escape')) e.target.blur(); // 다음에 누른 글쇠가 숫자로 들어가지 않게 한다
  else if(e.target.type==='number'||text||m) return;
  else if(!cropping&&!body.classList.contains('gridOn')&&retouch?.key(e)) e.preventDefault();
  else if(e.code==='KeyG'&&lib) $('libBtn').click(); else if(body.classList.contains('gridOn')) return;
  else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!/^(INPUT|SELECT)$/.test(e.target.tagName)&&!cropping){ if(!PhotojamSettings.pass(e)) e.preventDefault(); else if(lib?.step(e.key==='ArrowLeft'?-1:1)) e.preventDefault(); }
  else if(e.key==='\\'||e.key==='₩') hold(true); else if(e.code==='KeyY'&&!cropping) compare.set(e.shiftKey?'line':'pair'); else if(KEYS[e.code]) go(body.dataset.tab===KEYS[e.code]?'edit':KEYS[e.code]);
  else if(e.code==='KeyO'&&cropping){ if(e.shiftKey) compose.spin(); else compose.next(); }
  else if(e.key==='Escape'&&panel?.aim.on) panel.aim.stop();
  else if(e.key==='Escape'&&(retouch?.erasing||eyes?.on)) go('edit'); else if(e.key==='Escape') compare.close(); });
addEventListener('keyup',e=>{ if(e.key==='\\'||e.key==='₩') hold(false); });

(async()=>{
  if(nasWeb&&!await ns.enter()) return; // 시놀로지에 로그인해야 열린다
  try{ E=new PhotoEngine($('view')); }catch(e){ console.error(e); say('이 브라우저는 사진 보정에 필요한 그래픽 기능(WebGL 2)을 지원하지 않아요.'); return; }
  $('view').addEventListener('webglcontextlost',e=>{ e.preventDefault(); say('그래픽 메모리가 부족해 화면이 멈췄어요. 새로고침하면 이어서 할 수 있어요.'); });
  new ResizeObserver(paint).observe(st); startRetouch(); setBox=PhotojamSettingsBox({disk,presets,changed:()=>restart().catch(console.error),cameras:()=>lib?.cameras()||[],gl:()=>E.gl,pc,nas:ns,relay}); hist=[clone(P)]; tab(); sync();
  { const l=(await keys()).map(String).filter(k=>k.startsWith('edit:')).map(k=>k.slice(5)); for(const k of l) lib?.edited(k,true,true);
    if(relay){ await lib.ready; await relay.start([...l,...lib.given.keys()]); const i=await ns.info().catch(()=>null); if(i) await relay.account(i.account,i.ready); } }
  const start=await pc?.startFile().catch(()=>null); if(start){ if(start.item) await lib?.start(true); await openPC(start); if(loaded||start.item) return; }
  const f=await get('file'), p=await get('params'), n=await get('name'), s=await get('src'); if(seq) return;
  const home=!!lib&&await lib.start(); if(seq) return; // 작업 폴더가 있으면 사진 목록에서 시작한다
  if(f&&!s){ const k=await ownKey(f); for(const x of [0,1]){ const old='fix:'+aiKey('file',x), to='fix:'+aiKey(k,x), v=await get(old); if(v){ if(!await get(to)) await put(to,v); await del(old); } } if(seq) return; } // 0.6.64까지는 "열기"로 연 사진의 채운 그림을 한 자리에 두었다
  if(f){ await openFile(f instanceof File?f:new File([f],n||'사진.jpg'),false,p,s||null); if(home&&seq===1&&!fetching) lib.show(true); if(loaded) return; }
  if(home) return;
  try{ const r=await fetch('sample.jpg'); if(!r.ok) throw 0; const b=await r.blob(); if(!seq||!loaded) await openFile(new File([b],'예시 사진.jpg',{type:'image/jpeg'}),false); }
  catch{ if(!loaded) say('열기를 눌러 사진을 골라 주세요.'); }
})();
}

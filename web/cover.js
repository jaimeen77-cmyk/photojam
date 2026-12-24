// 잡지 표지: 사진을 4:5나 3:4로 잘라 제호와 문구를 얹는다
//   const {c,k,area}=PhotojamCover.draw(사진 캔버스, 설정, {day}, {spot, person, size, most}); spot: {z: 확대, x, y: 가운데에 둘 자리 0~1}, person: 사람 자리(PhotojamCover.person의 값)
// 자리는 모두 폭을 1000으로 보고 적는다
{
const {line,para,wide,sheet}=PhotojamLettering;
const RATIO={'4:5':.8,'3:4':.75}, BASE={style:'fashion',ratio:'4:5',mast:'PHOTOJAM',head:true,issue:true,when:'',fill:true,title:'',sub:'',s1:'',s2:''};
const MONTH=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const WHITE='#f6f3ee', CREAM='#f1ebdf', DARK='#1b1b1d', SUN='#ffe100';
const F={didone:{face:'didone',w:800},didoneI:{face:'didone',w:400,i:true},thin:{face:'didone',w:500},fat:{face:'fat'},serif:{face:'serif',w:500},bold:{face:'narrow',w:700},mid:{face:'narrow',w:500},slim:{face:'narrow',w:300},sans:{face:'sans',w:600},plain:{face:'sans',w:400},heavy:{face:'sans',w:900}}, gap=(f,g)=>({...f,gap:g});
const up=s=>s.toUpperCase();

/* 그리는 도구. x는 폭 1000의 자리로 맞춰 둔 붓, H는 높이 */
const fade=(x,H,from,to,rgb,a)=>{ const g=x.createLinearGradient(0,from,0,to); g.addColorStop(0,`rgba(${rgb},0)`); g.addColorStop(1,`rgba(${rgb},${a})`); x.fillStyle=g; x.fillRect(0,Math.min(from,to),1000,Math.abs(to-from)); };
const soft=(x,on)=>{ x.shadowColor=on?'rgba(0,0,0,.62)':'transparent'; x.shadowBlur=on?14*x.getTransform().a:0; x.shadowOffsetY=on?2*x.getTransform().a:0; }; // 밝은 사진 위에서도 흰 글자가 읽히게 한다
const turn=(x,cx,cy,deg,fn)=>{ x.save(); x.translate(cx,cy); x.rotate(deg*Math.PI/180); fn(); x.restore(); };
// 제호: 폭에 맞춰 키우되 높이가 most를 넘지 않는다. top은 글자 윗선. 글자 아랫선을 돌려준다
function mast(x,t,f,{l=40,r=960,top,most,al=.5,paint}){ if(!t) return top; const cap=(s)=>{ wide(x,t,f,s); const m=x.measureText(t); return m.actualBoundingBoxAscent; }; let s=100*(r-l)/wide(x,t,f,100); s=Math.min(s,s*most/cap(s)); const y=top+cap(s); paint(x,(c,dx=0,dy=0)=>{ x.fillStyle=c; line(x,t,l+(r-l)*al+dx,y+dy,s,f,{al}); },s); return y; }
// 색칠한 칸 안의 글자
function tag(x,t,cx,y,size,f,ink,back,{al=0,max=900,round=0,padX=.42,padY=.3}={}){ if(!t) return; const w0=wide(x,t,f,size); if(w0+size*padX*2>max) size*=max/(w0+size*padX*2); const w=wide(x,t,f,size)+size*padX*2, h=size*(.74+padY*2), l=cx-w*al; x.fillStyle=back; x.beginPath(); x.roundRect?x.roundRect(l,y,w,h,round*h):x.rect(l,y,w,h); x.fill(); x.fillStyle=ink; line(x,t,l+size*padX,y+h-size*padY,size,f); return {l,w,h,size}; }
// 장식 막대 무늬. 실제로 읽히는 바코드가 아니다
function bars(x,l,y,vol){ x.fillStyle='#fff'; x.fillRect(l,y,140,94); x.fillStyle='#111'; let a=l+12, n=7; while(a<l+126){ n=n*37%101; const w=1.4+n%4*1.1; x.fillRect(a,y+9,Math.min(w,l+128-a),54); a+=w+1.6+n%3; } line(x,vol,l+70,y+84,16,gap(F.mid,.08),{al:.5}); }
const rule=(x,l,y,w,h,c)=>{ x.fillStyle=c; x.fillRect(l,y,w,h); };
const inset=(x,H,d,c)=>{ x.strokeStyle=c; x.lineWidth=2; x.strokeRect(d,d,1000-d*2,H-d*2); };
const sticker=(x,cx,cy,t,f,size,max,ink,deg,lead=1.12)=>turn(x,cx,cy,deg,()=>{ x.fillStyle=ink; const r=para(x,t,0,-9999,size,f,{al:.5,max,n:3,lead}); x.fillStyle=ink; para(x,t,0,r.size*.35-(r.n-1)*r.size*lead/2,size,f,{al:.5,max,n:3,lead}); });

/* 스타일마다: area: 사진이 놓이는 칸 [왼쪽, 위, 폭, 높이(표지 높이의 배수)], words: 기본 문구 [큰 제목, 부제, 작은 제목 1, 2], base: 사진 색과 그늘, mast: 제호, over: 나머지 문구
   d: {mast,title,sub,s1,s2,date,vol,issue} */
const top2=(x,y,a,b,c=WHITE,f=gap(F.bold,.16),s=21)=>{ x.fillStyle=c; line(x,a,40,y,s,f,{max:440}); line(x,b,960,y,s,f,{al:1,max:440}); };
const STYLES=[
{id:'fashion',name:'패션',words:['The New Season','Light, skin & style — the portrait issue','Soft Light Secrets','Skin, the Natural Way'],
  base(x,H){ fade(x,H,H*.2,0,'20,16,14',.3); fade(x,H,H*.55,H,'20,14,10',.6); },
  mast:(x,H,d)=>mast(x,d.mast,F.didone,{top:26,most:150,paint:(x,p)=>p(CREAM)}),
  over(x,H,d,y){ soft(x,1); top2(x,y+44,d.date,d.issue?'SPECIAL ISSUE':'');
    const item=(n,t,at,y,al)=>{ if(!t) return; x.fillStyle='#f0cf8e'; line(x,n,at,y,36,F.didoneI,{al}); x.fillStyle=WHITE; para(x,t,at,y+44,37,F.serif,{al,max:270,n:3,lead:1.12}); }; item('01',d.s1,40,H*.3,0); item('02',d.s2,960,H*.36,1);
    x.fillStyle=WHITE; line(x,d.sub,40,H-52,25,F.sans,{max:d.vol?740:920}); x.fillStyle=CREAM; para(x,d.title,40,H-52-(d.sub?66:0),118,F.didoneI,{max:d.vol?760:800,n:2,lead:1.16,up:true}); soft(x,0); if(d.vol) bars(x,820,H-140,d.vol); }},
{id:'mono',name:'흑백 화보',words:['Black & White','The Monochrome Issue','Light & Shadow','Portraits in Grain'],gray:true,
  base(x,H){ fade(x,H,H*.24,0,'0,0,0',.86); fade(x,H,H*.6,H,'0,0,0',.6); },
  mast:(x,H,d)=>mast(x,d.mast,{face:'didone',w:500,i:true},{l:54,r:946,top:38,most:130,paint:(x,p)=>p(WHITE)}),
  over(x,H,d,y){ inset(x,H,24,'#ffffffb0'); soft(x,1); x.fillStyle=WHITE; const f=gap(F.bold,.14); line(x,d.vol,54,y+42,21,f); line(x,d.date,946,y+42,21,f,{al:1,max:600});
    x.fillStyle=WHITE; const r=para(x,d.s1,54,H*.36,42,F.serif,{max:300,n:2,lead:1.15}); if(d.s1&&d.s2) rule(x,54,r.end+20,64,2.5,WHITE); x.fillStyle='#dedbd6'; para(x,d.s2,54,r.end+(d.s1?56:0),25,F.plain,{max:300,n:2});
    x.fillStyle=WHITE; line(x,up(d.sub),54,H-66,23,gap(F.mid,.26),{max:d.vol?720:890}); para(x,d.title,54,H-66-(d.sub?64:0),94,F.serif,{max:d.vol?730:880,n:2,lead:1.05,up:true}); soft(x,0); if(d.vol) bars(x,806,H-146,d.vol); }},
{id:'retro',name:'레트로',words:['Autumn Special','Style · Selfie · Café Guide','Photo Diary Inside','Big Issue!'],area:[.02,.016,.96,.968],back:CREAM,
  base(x,H){ x.fillStyle='rgba(255,196,110,.2)'; x.fillRect(0,0,1000,H); x.fillStyle='rgba(120,80,60,.12)'; x.fillRect(0,0,1000,H); },
  mast:(x,H,d)=>mast(x,d.mast,F.fat,{l:52,r:d.date?690:948,top:44,most:140,al:0,paint:(x,p,s)=>{ p('#ffd93b',s*.045,s*.045); p('#ef3a36'); }}),
  over(x,H,d){ if(d.date) turn(x,824,76,5,()=>tag(x,up(d.date),0,-24,29,F.sans,DARK,'#ffdf3d',{al:.5,max:250}));
    if(d.s2){ x.fillStyle='#ff7fae'; x.beginPath(); x.arc(152,H*.33,92,0,7); x.fill(); sticker(x,152,H*.33,up(d.s2),F.sans,37,144,'#fff',-8,1.18); }
    let y=H-128; if(d.s1){ tag(x,d.s1,52,y,30,F.sans,DARK,'#ffb9d3'); y-=58; } if(d.sub){ tag(x,d.sub,52,y,33,F.sans,DARK,'#8fe0cb'); y-=8; } if(d.title){ const s=Math.min(84,840*84/wide(x,d.title,F.heavy,84)); tag(x,d.title,52,y-s*1.12-(d.sub?0:-50),s,F.heavy,'#fff','#ef3a36',{padX:.18,padY:.18}); } }},
{id:'minimal',name:'미니멀',words:['Quiet Days','Notes on Light','',''],
  base(x,H){ fade(x,H,H*.24,0,'20,20,22',.34); fade(x,H,H*.62,H,'20,20,22',.5); },
  mast:(x,H,d)=>mast(x,up(d.mast),gap(F.slim,.26),{l:230,r:770,top:48,most:84,paint:(x,p)=>p(WHITE)}),
  over(x,H,d,y){ soft(x,1); x.fillStyle=WHITE; line(x,d.date,500,y+42,20,gap(F.mid,.2),{al:.5,max:600}); const l=[d.s1,d.s2].filter(Boolean).join('  ·  '); let b=H-58; if(l){ line(x,l,500,b,21,gap(F.plain,.06),{al:.5,max:860}); b-=38; } if(d.sub){ line(x,d.sub,500,b,24,gap(F.plain,.08),{al:.5,max:860}); b-=54; } const r=para(x,up(d.title),500,b,54,gap(F.slim,.12),{al:.5,max:860,n:2,lead:1.15,up:true}); if(d.title) rule(x,440,r.top-r.size-14,120,2,WHITE); soft(x,0); }},
{id:'street',name:'스트리트',words:['City Mood','Street portraits after dark','Night Walk','Neon & Rain'],
  base(x,H){ fade(x,H,H*.3,0,'10,10,14',.4); fade(x,H,H*.5,H,'8,8,12',.72); },
  mast:(x,H,d)=>mast(x,up(d.mast),F.bold,{top:28,most:190,paint:(x,p)=>p('#f4f4f4')}),
  over(x,H,d,y){ rule(x,40,y+20,218,12,SUN); soft(x,1); x.fillStyle=WHITE; line(x,d.date,40,y+68,22,gap(F.bold,.14),{max:560}); soft(x,0); if(d.vol) tag(x,d.vol,960,y+16,35,F.bold,DARK,SUN,{al:1});
    soft(x,1); const item=(n,t,y)=>{ if(!t) return; x.fillStyle=SUN; line(x,n,40,y,42,F.bold); x.fillStyle='#f4f4f4'; para(x,up(t),40,y+44,36,F.bold,{max:320,n:2,lead:1.05}); }; item('01',d.s1,H*.43); item('02',d.s2,H*.43+126);
    x.fillStyle='#f4f4f4'; line(x,d.sub,40,H-56,29,F.mid,{max:d.vol?740:920}); para(x,up(d.title),40,H-56-(d.sub?84:44),142,F.bold,{max:d.vol?760:920,n:2,lead:.98,up:true}); soft(x,0); if(d.title) rule(x,40,H-56-(d.sub?50:10),300,10,SUN); if(d.vol) bars(x,820,H-140,d.vol); }},
{id:'beauty',name:'뷰티',words:['Glow','The Skin Issue','Soft Focus','Bare Skin'],
  base(x,H){ x.fillStyle='rgba(255,205,215,.12)'; x.fillRect(0,0,1000,H); fade(x,H,H*.45,H,'247,178,190',.82); fade(x,H,H*.2,0,'60,30,40',.2); },
  mast:(x,H,d)=>mast(x,d.mast,F.didoneI,{l:54,r:946,top:28,most:140,paint:(x,p)=>p(WHITE)}),
  over(x,H,d,y){ soft(x,1); x.fillStyle=WHITE; line(x,d.date,500,y+46,22,gap(F.mid,.18),{al:.5,max:700}); soft(x,0);
    if(d.s2){ x.fillStyle='#fffafa'; x.beginPath(); x.arc(166,H*.5,100,0,7); x.fill(); x.strokeStyle='#f58aa8'; x.lineWidth=3; x.beginPath(); x.arc(166,H*.5,88,0,7); x.stroke(); sticker(x,166,H*.5,up(d.s2),gap(F.plain,.05),30,144,'#ee7597',0,1.25); }
    soft(x,1); x.fillStyle='#fffafa'; line(x,up(d.sub),500,H-66,24,gap(F.sans,.2),{al:.5,max:880}); const r=para(x,d.title,500,H-66-(d.sub?82:0),148,F.didoneI,{al:.5,max:880,n:2,lead:1.05,up:true}); soft(x,0); if(d.s1) tag(x,up(d.s1),500,r.top-(d.title?r.size*1.1+60:40),24,gap(F.sans,.1),'#fff','#f7799d',{al:.5,round:.5,padX:.95}); }},
{id:'life',name:'라이프스타일',words:['Slow Mornings','Light, linen & quiet rooms','Home Notes','Seasonal Table'],area:[0,0,1,.74],back:CREAM,
  base(x,H){ fade(x,H,H*.2,0,'40,34,28',.32); },
  mast:(x,H,d)=>mast(x,up(d.mast),gap(F.thin,.1),{l:150,r:850,top:28,most:110,paint:(x,p)=>p(WHITE)}),
  over(x,H,d){ const t=H*.74, f=gap(F.mid,.14); x.fillStyle='#6b645a'; line(x,d.date,50,t+42,18,f,{max:600}); line(x,d.vol,950,t+42,18,f,{al:1}); x.fillStyle='#2b2723'; line(x,d.title,500,t+(H-t)*.5,94,F.didoneI,{al:.5,max:880}); x.fillStyle='#6b645a'; line(x,up(d.sub),500,t+(H-t)*.67,21,gap(F.plain,.14),{al:.5,max:880});
    rule(x,50,H-72,900,1.5,'#b9b0a2'); x.fillStyle='#2b2723'; line(x,d.s1,50,H-32,28,F.serif,{max:430}); line(x,d.s2,950,H-32,28,F.serif,{al:1,max:430}); }},
{id:'cinema',name:'시네마',words:['Afterglow','','Starring the Afternoon Light','In Theaters This Season'],area:[0,.11,1,.69],back:'#060606',still:true,
  base(x,H){ fade(x,H,H*.5,H*.8,'0,0,0',.55); },
  mast:(x,H,d)=>mast(x,up(d.mast),gap(F.mid,.36),{l:200,r:800,top:H*.055-22,most:44,paint:(x,p)=>p('#f2f2f2')}),
  over(x,H,d){ soft(x,1); x.fillStyle='#f4f1ec'; line(x,up(d.title),500,H*.8-42,172,gap(F.bold,.03),{al:.5,max:880}); soft(x,0); const l=[d.sub||d.fill&&d.mast&&'A '+d.mast+' Picture',d.s1,d.s2].filter(Boolean); x.fillStyle='#dcdcdc'; l.forEach((s,i)=>line(x,up(s),500,H*.8+56+i*36,21,gap(F.bold,.13),{al:.5,max:880})); x.fillStyle='#8d8d8d'; line(x,d.date,500,H-34,19,gap(F.mid,.2),{al:.5,max:700}); }},
{id:'pop',name:'팝',words:['OMG! So Cute','The summer fun issue','Best looks inside','New!'],vivid:true,
  base(x,H){ fade(x,H,H*.6,H,'0,0,0',.28); },
  mast:(x,H,d)=>mast(x,d.mast,F.fat,{l:58,r:930,top:20,most:150,paint:(x,p,s)=>{ p('#ff3f9b',s*.06,s*.05); p('#fff'); }}),
  over(x,H,d,y){ soft(x,1); x.fillStyle='#fff'; line(x,d.date,500,y+46,30,F.sans,{al:.5,max:700}); soft(x,0);
    if(d.s2){ const cx=180, cy=H*.375; x.beginPath(); for(let i=0;i<28;i++){ const a=i*Math.PI/14-.2, r=i%2?90:120; x.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r); } x.closePath(); x.lineJoin='round'; x.fillStyle='#ffec1f'; x.fill(); x.strokeStyle='#111'; x.lineWidth=5; x.stroke(); sticker(x,cx,cy,up(d.s2),F.fat,44,150,'#111',-8); }
    if(d.title) turn(x,54,H-190,-4,()=>{ let s=112; const w=wide(x,d.title,F.fat,s); if(w>860) s*=860/w; wide(x,d.title,F.fat,s); x.textAlign='left'; x.textBaseline='alphabetic'; x.lineJoin='round'; x.strokeStyle='#111'; x.lineWidth=s*.17; x.strokeText(d.title,0,0); x.fillStyle='#fff'; x.fillText(d.title,0,0); });
    if(d.sub) turn(x,60,H-160,2,()=>tag(x,d.sub,0,0,33,F.sans,'#fff','#ff3f9b')); if(d.s1) turn(x,60,H-98,-2,()=>tag(x,d.s1,0,0,33,F.sans,DARK,'#25d5f5')); }},
{id:'travel',name:'여행',words:['Wander','Notes from the road','Travel Issue','City walks & quiet towns'],
  base(x,H){ fade(x,H,H*.26,0,'20,24,30',.36); fade(x,H,H*.58,H,'16,14,12',.6); },
  mast:(x,H,d)=>mast(x,up(d.mast),gap(F.bold,.14),{l:62,r:830,top:50,most:120,al:0,paint:(x,p)=>p(WHITE)}),
  over(x,H,d,y){ inset(x,H,28,'#ffffffb8'); soft(x,1); rule(x,62,y+22,120,3,WHITE); x.fillStyle=WHITE; line(x,[d.vol,up(d.s1)].filter(Boolean).join('  ·  '),62,y+60,21,gap(F.bold,.16),{max:860}); soft(x,0);
    if(d.date) turn(x,182,H*.37,-10,()=>{ x.globalAlpha=.92; x.strokeStyle=WHITE; x.lineWidth=4; x.beginPath(); x.arc(0,0,100,0,7); x.stroke(); x.lineWidth=2; x.beginPath(); x.arc(0,0,88,0,7); x.stroke(); x.fillStyle=WHITE; line(x,'TRAVEL',0,-36,22,gap(F.bold,.18),{al:.5}); line(x,d.date,0,8,27,gap(F.bold,.05),{al:.5,max:158}); rule(x,-62,-22,124,2,WHITE); rule(x,-62,20,124,2,WHITE); line(x,up(d.mast),0,50,19,gap(F.bold,.14),{al:.5,max:118}); x.globalAlpha=1; });
    soft(x,1); x.fillStyle='#e6e1d9'; line(x,d.s2,62,H-68,22,gap(F.plain,.04),{max:870}); x.fillStyle=WHITE; line(x,d.sub,62,H-68-(d.s2?38:0),27,F.sans,{max:870}); para(x,d.title,62,H-68-(d.s2?38:0)-(d.sub?72:0),142,F.thin,{max:870,n:2,lead:1,up:true}); soft(x,0); }},
];

// 표지에 넣을 글. 비워 둔 칸은 기본 문구나 빈칸
function words(o,s,day){ const w=k=>{ const v=(o[k]||'').trim(); return v||(o.fill?s.words[['title','sub','s1','s2'].indexOf(k)]:''); }, [y,m]=(day||'').split('-').map(Number), on=o.issue;
  return {mast:(o.mast||'').trim(),title:w('title'),sub:w('sub'),s1:w('s1'),s2:w('s2'),fill:o.fill,issue:on,date:on?(o.when||'').trim()||(m?MONTH[m-1]+' '+y:''):'',vol:on&&m?'VOL.'+String(m).padStart(2,'0'):''}; }
// 사진에서 쓸 곳. 칸을 채우고 남는 쪽을 자른다. 자동이면 사람을 가운데에, 머리가 제호에 조금만 걸리게 둔다
function crop(w,h,ra,spot,person){ const z=spot?.z||1, cw=Math.min(w,h*ra)/z, ch=cw/ra, b=person?.box, cx=spot?.x??(b?(b[0]+b[2])/2:.5), cy=spot?.y??(b?b[1]+ch/h*.36:.5); return {x:Math.max(0,Math.min(w-cw,cx*w-cw/2)),y:Math.max(0,Math.min(h-ch,cy*h-ch/2)),w:cw,h:ch}; }

function draw(p,o,{day},{spot,person,size=0,most}){
  const s=STYLES.find(s=>s.id===o.style)||STYLES[0], r=RATIO[o.ratio]||.8, a=s.area||[0,0,1,1], ra=r*a[2]/a[3], q=crop(p.width,p.height,ra,spot,person), z=spot?.z||1, W=q.w*z/a[2], full=W/r;
  const {c,x,k}=sheet(W,W/r,size?Math.min(1,size/full):1,most), H=1000/r, u=c.width/1000, d=words(o,s,day); x.fillStyle=s.back||'#000'; x.fillRect(0,0,c.width,c.height); x.setTransform(u,0,0,c.height/H,0,0);
  const A=[a[0]*1000,a[1]*H,a[2]*1000,a[3]*H]; x.save(); x.beginPath(); x.rect(...A); x.clip(); const old=x.filter!==undefined; if(old&&s.gray) x.filter='grayscale(1) contrast(1.12)'; if(old&&s.vivid) x.filter='saturate(1.28) contrast(1.04)'; if(old&&s.id==='retro') x.filter='saturate(.82) contrast(.94)'; x.drawImage(p,q.x,q.y,q.w,q.h,...A); if(old) x.filter='none';
  if(s.gray&&!old){ x.globalCompositeOperation='saturation'; x.fillStyle='#808080'; x.fillRect(...A); x.globalCompositeOperation='source-over'; } s.base(x,H); x.restore();
  // 사람을 제호 앞에: 제호를 쓰기 전 모습을 떠 두었다가 사람 모양으로 덮는다. 제호를 거의 가리면 하지 않는다
  let under=null; const cut=Math.round(Math.min(H*.3,330)*u); if(o.head&&person&&!s.still){ under=document.createElement('canvas'); under.width=c.width; under.height=cut; under.getContext('2d').drawImage(c,0,0); }
  const y=s.mast(x,H,d); let front=false;
  if(under){ const g=under.getContext('2d'), m=person.c, sx=m.width/p.width, sy=m.height/p.height, tmp=document.createElement('canvas'); tmp.width=250; tmp.height=Math.max(1,Math.round(y/4)); const place=(g,f)=>{ g.setTransform(f,0,0,f,0,0); g.beginPath(); g.rect(...A); g.clip(); g.imageSmoothingQuality='high'; g.drawImage(m,q.x*sx,q.y*sy,q.w*sx,q.h*sy,...A); };
    const t=tmp.getContext('2d'); place(t,.25); const px=t.getImageData(0,0,tmp.width,tmp.height).data; let n=0; for(let i=3;i<px.length;i+=4) n+=px[i]; const part=n/255/(tmp.width*tmp.height);
    if(part>.004&&part<.5){ const cover=document.createElement('canvas'); cover.width=under.width; cover.height=cut; place(cover.getContext('2d'),u); g.globalCompositeOperation='destination-in'; g.drawImage(cover,0,0); cover.width=cover.height=0; x.save(); x.setTransform(1,0,0,1,0,0); x.drawImage(under,0,0); x.restore(); front=true; } under.width=under.height=0; }
  s.over(x,H,d,y); return {c,k,w:c.width,h:c.height,crop:q,front}; }

/* 사람 찾기: 앱에 있는 사람 선택(AI 마스크)으로 자리를 찾고, 밝기를 따라 윤곽을 다듬는다. {c: 사람만 불투명한 캔버스, box: [왼쪽, 위, 오른쪽, 아래] 0~1} 또는 null */
async function person(p){
  const f=Math.min(1,900/Math.max(p.width,p.height)), w=Math.max(1,Math.round(p.width*f)), h=Math.max(1,Math.round(p.height*f)), get=(w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(p,0,0,w,h); return x.getImageData(0,0,w,h).data; };
  const m=await PhotojamAiMask.find('person',{read:(_,w,h)=>get(w,h)},{}); if(!m) return null; const low=PhotoEngine.unpack(m);
  const c=document.createElement('canvas'); c.width=m.w; c.height=m.h; const x=c.getContext('2d',{willReadFrequently:true}), d=x.createImageData(m.w,m.h); for(let i=0;i<low.length;i++){ d.data[i*4]=low[i]; d.data[i*4+3]=255; } x.putImageData(d,0,0);
  const o=document.createElement('canvas'); o.width=w; o.height=h; const y=o.getContext('2d',{willReadFrequently:true}); y.imageSmoothingQuality='high'; y.drawImage(c,0,0,w,h); const out=y.getImageData(0,0,w,h), px=get(w,h), I=new Float32Array(w*h), P=new Float32Array(w*h);
  for(let i=0;i<I.length;i++){ I[i]=(px[i*4]*.3+px[i*4+1]*.59+px[i*4+2]*.11)/255; P[i]=out.data[i*4]/255; }
  const R=Math.max(2,Math.round(Math.max(w,h)/110)), box=s=>{ const t=new Float32Array(w*h), o=new Float32Array(w*h); for(let y=0;y<h;y++){ let a=0,n=0; for(let x=0;x<Math.min(w,R);x++){ a+=s[y*w+x]; n++; } for(let x=0;x<w;x++){ if(x+R<w){ a+=s[y*w+x+R]; n++; } if(x-R-1>=0){ a-=s[y*w+x-R-1]; n--; } t[y*w+x]=a/n; } } for(let x=0;x<w;x++){ let a=0,n=0; for(let y=0;y<Math.min(h,R);y++){ a+=t[y*w+x]; n++; } for(let y=0;y<h;y++){ if(y+R<h){ a+=t[(y+R)*w+x]; n++; } if(y-R-1>=0){ a-=t[(y-R-1)*w+x]; n--; } o[y*w+x]=a/n; } } return o; }, mul=(a,b)=>a.map((v,i)=>v*b[i]);
  const mi=box(I), mp=box(P), ip=box(mul(I,P)), ii=box(mul(I,I)), A=new Float32Array(w*h), B=new Float32Array(w*h); for(let i=0;i<A.length;i++){ A[i]=(ip[i]-mi[i]*mp[i])/(ii[i]-mi[i]*mi[i]+8e-4); B[i]=mp[i]-A[i]*mi[i]; } const a=box(A), b=box(B);
  let l=w, t=h, r=0, e=0; for(let i=0;i<I.length;i++){ const v=Math.max(0,Math.min(1,(a[i]*I[i]+b[i]-.32)/.36)), s=v*v*(3-2*v); out.data[i*4]=out.data[i*4+1]=out.data[i*4+2]=255; out.data[i*4+3]=Math.round(s*255); if(P[i]>.6){ const x=i%w, y=i/w|0; if(x<l)l=x; if(x>r)r=x; if(y<t)t=y; if(y>e)e=y; } }
  y.putImageData(out,0,0); return {c:o,box:[l/w,t/h,r/w,e/h]}; }
self.PhotojamCover={draw,person,crop,BASE,STYLES};
}

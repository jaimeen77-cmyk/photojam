// 프레임: 사진을 자르지 않고 둘레에 여백과 촬영 정보를 넣는다
//   const {c,k}=PhotojamFrame.draw(사진 캔버스, 설정, 촬영 정보, {size: 긴 변(0이면 그대로), most: 넓이 한도}); 촬영 정보는 photo-info.js의 값이고, 없는 값은 비워 둔다
{
const {line,sheet}=PhotojamLettering;
const BACK={white:[255,255,255],cream:[241,235,223],black:[22,22,23],gray:[46,47,50]}, INK={black:'#1b1b1d',white:'#f4f4f4',gray:'#85858a',gold:'#b8934a'};
const FONT={sans:[{face:'sans',w:600},{face:'sans',w:400}],serif:[{face:'didone',w:800},{face:'didone',w:500}],narrow:[{face:'narrow',w:700,gap:.02},{face:'narrow',w:500,gap:.02}]};
const RATIO={own:0,'1:1':1,'4:5':.8,'9:16':.5625};
const BASE={style:'white',kind:'bar',ratio:'own',align:'auto',top:false,margin:0,band:11,text:100,back:'white',font:'sans',ink:'auto',cam:true,lens:true,mm:true,f:true,sec:true,iso:true,day:true,dayAs:'dot',title:'',sign:''};
// 누르면 바로 적용되는 모양. 넣을 정보와 적어 둔 글자는 바꾸지 않는다
const STYLES=[['white','화이트 바',{}],['black','블랙 바',{back:'black'}],['classic','크림 클래식',{back:'cream',font:'serif'}],['gallery','갤러리',{kind:'gallery',ratio:'4:5',margin:7.5,band:12,font:'narrow'}],['instant','인스턴트',{kind:'instant',back:'cream',margin:5,band:14}],['edge','블랙 테두리',{kind:'edge',ratio:'4:5',back:'black',margin:5}]]
  .map(([id,name,v])=>{ const {title,sign,cam,lens,mm,f,sec,iso,day,dayAs,...look}=BASE; return {id,name,v:{...look,...v,style:id}}; });

// 제조사는 기종 이름으로 안다. 이름에 이미 들어 있으면 그대로 쓴다
const MAKER=[[/^(ILCE|ILCA|ILME|DSC|ZV|DSLR|SLT|NEX)/,'SONY'],[/^(DMC|DC)-/,'LUMIX'],[/^(X-|X\d|GFX|FinePix)/,'FUJIFILM'],[/^(E-|OM-)/,'OLYMPUS'],[/^SM-/,'Samsung'],[/^iPhone|^iPad/,'Apple']];
const camera=c=>c?(MAKER.find(([r])=>r.test(c))?.[1]||'')+' '+c.replace(/^(DMC|DC)-/,''):'';
const n1=v=>String(+v.toFixed(1)), shutter=s=>s<.3||s<1&&Math.abs(1/s-Math.round(1/s))<.02/s?'1/'+Math.round(1/s)+'s':n1(s)+'s';
const MONTH=['January','February','March','April','May','June','July','August','September','October','November','December'];
const date=(day,as)=>{ const [y,m,d]=day.slice(0,10).split('-'); return as==='long'?MONTH[m-1]+' '+ +d+', '+y:as==='month'?y+'.'+m:as==='year'?y:y+'.'+m+'.'+d; };
const parts=(o,m={})=>({cam:o.cam?camera(m.cam).trim():'',lens:o.lens&&m.lens||'',set:[o.mm&&m.mm&&n1(m.mm)+'mm',o.f&&m.f&&'f/'+n1(m.f),o.sec&&m.sec&&shutter(m.sec),o.iso&&m.iso&&'ISO'+m.iso].filter(Boolean).join('  '),day:o.day&&m.day?date(m.day,o.dayAs):''});
// 사진 전체의 색. 여백으로 쓰게 조금 가라앉힌다
function tint(p){ const c=document.createElement('canvas'); c.width=c.height=16; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(p,0,0,16,16); const d=x.getImageData(0,0,16,16).data, s=[0,0,0]; for(let i=0;i<d.length;i+=4) for(let j=0;j<3;j++) s[j]+=d[i+j]/256; return s.map(v=>Math.round(v*.92)); }

function draw(p,o,info,{size=0,most}){
  const w=p.width, h=p.height, u=Math.min(w,h*2), edge=o.kind==='edge', m=u*o.margin/100, t=parts(o,info), mid=o.kind==='gallery';
  // 글자 줄: [글, 굵은지, 크기]. 테두리만 있는 모양에는 직접 적은 글자만 넣는다
  const bar=o.kind==='bar'&&o.align==='auto', join=(...a)=>a.filter(Boolean).join('  ·  '), rows=(edge?[[o.title,1,1.15],[o.sign,0,.85]]:[[o.title,1,1.2],[join(t.cam,t.lens),1,1],[join(t.set,t.day),0,.8],[o.sign,0,.8]]).filter(r=>r[0]);
  const band=edge?rows.length&&o.margin<4?u*.06:0:u*o.band/100, under=edge?0:o.kind==='bar'?m?m*.4:0:mid?0:m*.4;
  let W=w+m*2, H=h+m+band+(o.kind==='bar'?0:m)+(o.kind==='instant'?under:0); const r=RATIO[o.ratio]; let dx=0, dy=0; if(r){ const W0=W, H0=H; W=Math.max(W0,H0*r); H=W/r; dx=(W-W0)/2; dy=(H-H0)/2; }
  const full=Math.max(W,H), {c,x,k}=sheet(W,H,size?Math.min(1,size/full):1,most), rgb=o.back==='photo'?tint(p):BACK[o.back]||BACK.white; x.fillStyle=`rgb(${rgb})`; x.fillRect(0,0,c.width,c.height); x.setTransform(c.width/W,0,0,c.height/H,0,0);
  const up=o.top&&!edge, px=dx+m, py=dy+m+(up?band-(o.kind==='bar'?m:0):0); x.drawImage(p,px,py,w,h);
  const light=rgb[0]*.3+rgb[1]*.59+rgb[2]*.11>140, ink=INK[o.ink]||(light?INK.black:INK.white), [B,R]=FONT[o.font]||FONT.sans, base=(edge?Math.max(m,band):band)*(edge?.3:mid?.19:.2)*o.text/100;
  const y0=up?(o.kind==='bar'?dy:dy+m*.6):py+h, bh=edge?H-dy-(py+h):band+(o.kind==='instant'?m+under-m*.4:0), pad=Math.max(px,u*.026), left=o.kind==='bar'&&!m?Math.max(px+u*.026,0):pad, right=W-left;
  const put=(l,at,al,max)=>{ // 여러 줄을 칸 가운데에 맞춘다
    const lead=1.42, tall=l.reduce((s,q)=>s+q[2]*lead,0), s=Math.min(base,bh*.9/tall); let y=y0+(bh-tall*s)/2; for(const [text,bold,z] of l){ y+=z*s*lead; x.fillStyle=ink; x.globalAlpha=bold||INK[o.ink]?1:.62; line(x,text,at,y-z*s*.38,z*s,bold?B:R,{al,max}); } x.globalAlpha=1; };
  if(bar){ const a=[[t.cam,1,1],[t.lens,0,.76]].filter(q=>q[0]), b=[[t.set,1,1],[t.day,0,.76]].filter(q=>q[0]), n=[[o.title,1,1.2],[o.sign,0,.8]].filter(q=>q[0]), room=right-left, part=n.length?.34:.48; if(a.length) put(a,left,0,room*part); if(b.length) put(b,right,1,room*part); if(n.length) put(n,a.length||!b.length?b.length?W/2:right:left,a.length&&b.length?.5:a.length?1:b.length?0:.5,room*.28); }
  else if(rows.length){ const al={left:0,center:.5,right:1}[o.align]??(o.kind==='instant'||edge?1:.5); put(rows,al===.5?W/2:al?right:left,al,right-left); }
  return {c,k,w:c.width,h:c.height}; }
self.PhotojamFrame={draw,BASE,STYLES,parts};
}

// 사진 위와 둘레에 글자를 놓는 도구. 프레임(frame.js)과 잡지 표지(cover.js)가 함께 쓴다
//   글꼴은 앱에 든 것(web/fonts, 모두 SIL OFL 1.1)이라 인터넷이 없어도 같다. 영문과 숫자만 들어 있고 한글은 기기의 글꼴로 이어 그린다
{
const HAN='"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif', MYEONG='"Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR","AppleMyungjo","Batang",serif';
const FILES=[['PJ Sans',400],['PJ Sans',600],['PJ Sans',900],['PJ Narrow',300],['PJ Narrow',500],['PJ Narrow',700],['PJ Didone',400,'italic'],['PJ Didone',500],['PJ Didone',800],['PJ Fat',400],['PJ Serif',500]];
const FACE={sans:'"PJ Sans",'+HAN,narrow:'"PJ Narrow",'+HAN,didone:'"PJ Didone",'+MYEONG,fat:'"PJ Fat",'+MYEONG,serif:'"PJ Serif",'+MYEONG};
let ready=null;
// 글꼴을 읽어 둔다. 읽지 못한 글꼴은 기기의 글꼴로 대신한다
const load=()=>ready??=Promise.all(FILES.map(([n,w,s])=>{ const f=new FontFace(n,`url(fonts/${n.slice(3).toLowerCase()}-${w}${s?'i':''}.woff2)`,{weight:String(w),style:s||'normal'}); document.fonts.add(f); return f.load().catch(e=>{ ready=null; console.warn('글꼴을 읽지 못함',n,e.message); }); }));
// f: {face, w: 굵기, i: 기울임, gap: 글자 사이(글자 크기의 배수)}
const set=(x,f,size)=>{ x.font=(f.i?'italic ':'')+(f.w||400)+' '+size+'px '+FACE[f.face]; x.letterSpacing=(f.gap||0)*size+'px'; };
const wide=(x,t,f,size)=>{ set(x,f,size); return x.measureText(t).width-(f.gap||0)*size; };
// 한 줄. at: 가로 자리, y: 글자 밑선, al: 0 왼쪽, .5 가운데, 1 오른쪽, max: 넘으면 글자를 줄인다. 쓴 글자 크기를 돌려준다
function line(x,t,at,y,size,f,{al=0,max=0}={}){ if(!t) return size; let w=wide(x,t,f,size); if(max&&w>max){ size*=max/w; w=wide(x,t,f,size); } x.textAlign='left'; x.textBaseline='alphabetic'; x.fillText(t,at-w*al,y); return size; }
// 낱말 단위로 n줄까지 나눈다. 줄 길이가 max를 넘지 않는 가장 적은 줄 수로, 길이가 비슷하게
function split(x,t,size,f,max,n){ const w=t.split(/\s+/).filter(Boolean); if(!w.length) return []; let best=[w.join(' ')]; const long=l=>Math.max(...l.map(s=>wide(x,s,f,size)));
  const cuts=(from,k)=>k===1?[[w.slice(from).join(' ')]]:Array.from({length:Math.max(0,w.length-from-k+1)},(_,i)=>cuts(from+i+1,k-1).map(r=>[w.slice(from,from+i+1).join(' '),...r])).flat();
  for(let k=2;k<=Math.min(n,w.length)&&w.length<=14&&long(best)>max;k++) for(const c of cuts(0,k)) if(c.length>best.length?long(c)<long(best):long(c)<long(best)) best=c;
  return best; }
// 여러 줄. up이면 y가 마지막 줄의 밑선, 아니면 첫 줄의 밑선. {size, top: 첫 줄의 밑선, end: 마지막 줄의 밑선, n}
function para(x,t,at,y,size,f,{al=0,max,n=2,lead=1.15,up=false}){ const l=split(x,t,size,f,max,n); if(!l.length) return {size,top:y,end:y,n:0}; size*=Math.min(1,max/Math.max(...l.map(s=>wide(x,s,f,size)))); const top=up?y-(l.length-1)*size*lead:y; l.forEach((s,i)=>line(x,s,at,top+i*size*lead,size,f,{al})); return {size,top,end:top+(l.length-1)*size*lead,n:l.length}; }
// 폭 w×h의 캔버스. 기기가 만들지 못하면 줄인다. most: 넓이 한도. {c, x, k: 줄인 배율}
function sheet(w,h,k,most){ k=Math.min(k,Math.sqrt(most/(w*h)));
  for(;;){ const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w*k)); c.height=Math.max(1,Math.round(h*k)); const x=c.getContext('2d'); let ok=false; if(x){ x.fillStyle='#fff'; x.fillRect(c.width-1,c.height-1,1,1); try{ ok=x.getImageData(c.width-1,c.height-1,1,1).data[0]===255; }catch{} }
    if(ok){ x.imageSmoothingQuality='high'; return {c,x,k}; } if(c.width*c.height<1e6) throw new Error('canvas'); c.width=c.height=0; k*=.8; } }
self.PhotojamLettering={load,line,para,wide,sheet};
}

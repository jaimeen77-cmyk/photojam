// HDR: 밝기를 다르게 찍은 사진들에서 자리마다 알맞게 찍힌 것을 골라 하늘과 그늘이 모두 보이는 한 장으로 만든다. combine-worker.js가 부른다.
//   line(작은 사진들): 밝기가 달라도 서로 맞추고, 기준으로 쓸 사진을 고른다
//   Mix: 칸(픽셀 몇 개의 평균)으로 줄인 사진들을 여러 굵기로 나눠 섞는다. 칸보다 잔 무늬는 부르는 쪽이 weight대로 더한다
// 논문을 보고 새로 쓴 코드다: Mertens·Kautz·Van Reeth의 Exposure Fusion(2007), Burt·Adelson의 라플라시안 피라미드(1983)
{
const A=self.PhotoAlign, S=self.PhotoStack;
// 밝기를 순위로 바꾼다. 노출이 달라도 같은 자리의 순위는 거의 같아서 서로 맞출 수 있다
function rank(s){ const g=A.gray(s), n=new Float64Array(1025), {a}=g; for(let i=0;i<a.length;i++) n[Math.min(1023,a[i]*1023+.5|0)]++; let t=0; for(let i=0;i<1024;i++){ const c=n[i]; n[i]=(t+c/2)/a.length; t+=c; } for(let i=0;i<a.length;i++) a[i]=n[Math.min(1023,a[i]*1023+.5|0)]; return g; }
// 결과: {at: 기준의 자리 → 그 사진의 자리(못 맞추면 null), ref: 기준 사진의 번호, spread: 가장 어두운 사진과 밝은 사진의 평균 밝기 차이(0~255)}
function line(l,step){ const look=l.map(({d})=>{ let v=0, ok=0, n=0; for(let i=0;i<d.length;i+=28){ const y=d[i]*.299+d[i+1]*.587+d[i+2]*.114; v+=y; n++; if(y>12&&y<243) ok++; } return {v:v/n,ok:ok/n}; });
  const by=l.map((_,i)=>i).sort((a,b)=>look[a].v-look[b].v||a-b), mid=(l.length-1)/2;
  // 하얗게 날아가거나 까맣게 묻힌 곳이 적은 사진부터 기준으로 삼아 본다. 비슷하면 가운데 밝기. 딴 사진이 기준이 되면 나머지가 다 빠지므로, 절반 넘게 맞을 때까지 다음 사진으로 해 본다
  const good=k=>look[by[k]].ok-Math.abs(k-mid)*.02, sorted=by.map(i=>l[i]), tries=by.map((_,k)=>k).sort((a,b)=>good(b)-good(a)); let best=null;
  for(const m of tries){ const p=S.line(sorted,best?null:step,rank,m), n=p.filter(Boolean).length; if(!best||n>best.n) best={p,m,n}; if(best.n*2>l.length) break; }
  const at=l.map(()=>null); by.forEach((i,k)=>{ at[i]=best.p[k]; }); const v=by.filter(i=>at[i]).map(i=>look[i].v); return {at,ref:by[best.m],spread:v[v.length-1]-v[0]}; }

/* 피라미드. 색 하나짜리 w×h의 숫자들 */
const half=n=>n+1>>1;
function down(a,w,h){ const W=half(w), H=half(h), t=new Float32Array(W*h), o=new Float32Array(W*H);
  for(let y=0;y<h;y++){ const r=y*w; for(let X=0;X<W;X++){ const x=X*2, l=x>0?x-1:0, L=x>1?x-2:0, q=x<w-1?x+1:w-1, Q=x<w-2?x+2:w-1; t[y*W+X]=(a[r+L]+a[r+Q]+4*(a[r+l]+a[r+q])+6*a[r+x])/16; } }
  for(let Y=0;Y<H;Y++){ const y=Y*2, u=(y>0?y-1:0)*W, U=(y>1?y-2:0)*W, v=(y<h-1?y+1:h-1)*W, V=(y<h-2?y+2:h-1)*W, r=y*W; for(let x=0;x<W;x++) o[Y*W+x]=(t[U+x]+t[V+x]+4*(t[u+x]+t[v+x])+6*t[r+x])/16; } return o; }
function up(a,w,h){ const W=half(w), H=half(h), t=new Float32Array(w*H), o=new Float32Array(w*h); // w, h: 키운 뒤의 크기
  for(let Y=0;Y<H;Y++){ const r=Y*W; for(let x=0;x<w;x++){ const X=x>>1, q=X<W-1?X+1:X; t[Y*w+x]=x&1?(a[r+X]+a[r+q])/2:(a[r+(X?X-1:0)]+6*a[r+X]+a[r+q])/8; } }
  for(let y=0;y<h;y++){ const Y=y>>1, r=Y*w, v=(Y<H-1?Y+1:Y)*w, u=(Y?Y-1:0)*w, p=y*w; if(y&1) for(let x=0;x<w;x++) o[p+x]=(t[r+x]+t[v+x])/2; else for(let x=0;x<w;x++) o[p+x]=(t[u+x]+6*t[r+x]+t[v+x])/8; } return o; }
function sizes(w,h){ const l=[[w,h]]; while(Math.min(w,h)>4){ w=half(w); h=half(h); l.push([w,h]); } return l; }

const ease=(v,a,b)=>{ const t=v<=a?0:v>=b?1:(v-a)/(b-a); return t*t*(3-2*t); };
class Mix{
  // l: {번호, 칸마다의 색 W×H×3 (0~255의 256배)}들, ref: 기준 사진이 l에서 몇 번째인지
  constructor(l,ref,w,h){ Object.assign(this,{l,ref,w,h,ghost:null}); }
  // 한 장만 색을 크게 바꿨으면 기준 사진의 색을 먼저 k번 사진의 색에 가깝게 옮긴다(3×3). 그러지 않으면 바뀐 색을 움직인 것으로 잘못 본다. 거의 같으면 그대로 쓴다
  tinted(k){ const r=this.l[this.ref].c, c=this.l[k].c, lin=this.lin??=Float32Array.from({length:65281},(_,i)=>(i/65280)**2.2), step=3*Math.max(1,Math.round(r.length/3/40000)), P=[];
    for(let p=0;p<r.length;p+=step){ let ok=true; for(let q=0;q<3;q++) if(r[p+q]<2560||r[p+q]>62720||c[p+q]<2560||c[p+q]>62720) ok=false; if(ok) P.push(p); } if(P.length<500) return r;
    // 밝기만 다르면 빨강, 초록, 파랑의 비율은 거의 같다. 사진의 4분의 1 넘게 비율이 달라졌을 때만 색을 바꾼 것으로 본다. 움직인 것은 그보다 좁다
    const far=P.map(p=>{ const a=lin[r[p]], b=lin[r[p+1]], d=lin[r[p+2]], A=lin[c[p]], B=lin[c[p+1]], C=lin[c[p+2]], t=a+b+d, T=A+B+C; return Math.abs(a/t-A/T)+Math.abs(b/t-B/T)+Math.abs(d/t-C/T); }).sort((a,b)=>a-b)[P.length*.75|0]; if(far<.06) return r;
    // 드문 색도 넓은 잿빛만큼 중요하게 본다: 비슷한 색끼리 묶어 묶음마다 같은 무게를 준다
    const kind=P.map(p=>{ const a=lin[r[p]], b=lin[r[p+1]], d=lin[r[p+2]], t=a+b+d; return (a/t*12|0)*12+(d/t*12|0); }), many=new Float64Array(200); for(const q of kind) many[q]++; const fair=kind.map(q=>1/(many[q]+P.length*.005));
    const M=[]; for(let q=0;q<3;q++){ let m=null; for(let it=0;it<8;it++){ const X=Float64Array.of(1e-9,0,0,0,1e-9,0,0,0,1e-9), Y=new Float64Array(3); for(let n=0;n<P.length;n++){ const p=P[n], v=[lin[r[p]],lin[r[p+1]],lin[r[p+2]]], y=lin[c[p+q]], e=m?(m[0]*v[0]+m[1]*v[1]+m[2]*v[2]-y)/(y+.02):0, w=fair[n]/((y+.02)**2*(1+(e/.15)**2)); for(let i=0;i<3;i++){ Y[i]+=w*v[i]*y; for(let j=0;j<3;j++) X[i*3+j]+=w*v[i]*v[j]; } } m=A.solve(X,Y,3); if(!m) return r; } const s=m[0]+m[1]+m[2]; if(!(s>1e-4)) return r; M.push([m[0]/s,m[1]/s,m[2]/s]); } // 밝기 차이는 tables가 맞추므로 흰색은 흰색으로 둔다
    if(M.every((m,q)=>Math.abs(m[q]-1)<.15)) return r;
    const o=new Uint16Array(r.length); for(let p=0;p<r.length;p+=3) for(let q=0;q<3;q++){ const m=M[q], v=m[0]*lin[r[p]]+m[1]*lin[r[p+1]]+m[2]*lin[r[p+2]]; o[p+q]=v<=0?0:v>=1?65280:v**(1/2.2)*65280; } return o; }
  // 기준 사진의 색이 k번 사진에서는 어떤 색일지(색마다 256칸). 두 장의 밝기 순위를 견줘서 구한다
  tables(k,r){ const count=c=>[0,1,2].map(q=>{ const n=new Float64Array(256); for(let i=q;i<c.length;i+=3) n[c[i]>>8]++; return n; }), R=count(r), I=count(this.l[k].c);
    return R.map((r,q)=>{ const o=new Float32Array(256), n=I[q]; let s=0, t=0, j=0; for(let v=0;v<256;v++){ const at=s+r[v]/2; s+=r[v]; while(j<255&&t+n[j]<at){ t+=n[j]; j++; } o[v]=Math.min(255,j+(n[j]?Math.min(1,Math.max(0,(at-t)/n[j])):0)); } return o; }); }
  // 사람이나 물결처럼 그 사이 움직인 곳(0~1). 그 자리는 기준 사진의 모습을 k번 사진의 밝기로 바꿔 쓴다. 없으면 null
  moved(k){ if(k===this.ref) return null; const raw=this.l[this.ref].c, a=this.differ(k,raw); if(!a) return a; const t=this.tinted(k), b=t===raw?a:this.differ(k,t); return !b||b.size<a.size?b:a; } // 색을 옮겨 본 것과 그대로인 것 가운데 다른 곳이 적은 쪽
  differ(k,r){ const {w,h}=this, c=this.l[k].c, T=this.tables(k,r), m=new Float32Array(w*h), N=7;
    for(let i=0,p=0;i<m.length;i++,p+=3) for(let q=0;q<3;q++){ const v=r[p+q]>>8, x=c[p+q]/256, lo=v<=N+3?0:T[q][v-N], hi=v>=252-N?255:T[q][v+N], e=x<lo?lo-x:x>hi?x-hi:0; if(e>m[i]) m[i]=e; }
    const z=Math.max(w,h)/1500; S.blur(m,w,h,1.6*z); let on=0; for(let i=0;i<m.length;i++){ m[i]=ease(m[i],9,20); on+=m[i]>.5; } if(on<12*z*z) return null; const size=on;
    S.blur(m,w,h,5*z); for(let i=0;i<m.length;i++) m[i]=ease(m[i],.04,.3); S.blur(m,w,h,1.5*z); return {m,T,r,size}; }
  // k번 사진의 색 셋(0~1)
  planes(k,fix){ const {w,h}=this, c=this.l[k].c, g=fix&&this.ghost[k], r=g?.r; return [0,1,2].map(q=>{ const o=new Float32Array(w*h); for(let i=0,p=q;i<o.length;i++,p+=3){ let v=c[p]/256; const a=g?g.m[i]:0; if(a>.002){ const u=r[p]/256, b=Math.min(254,u|0), t=g.T[q]; v+=(t[b]+(t[b+1]-t[b])*(u-b)-v)*a; } o[i]=v/255; } return o; }); }
  // 얼마나 알맞게 찍혔는지: 밝기가 가운데에 가깝고, 색이 있고, 무늬가 보일수록 크다
  score([R,G,B]){ const {w,h}=this, o=new Float32Array(w*h); for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i++){ const a=R[i], b=G[i], c=B[i], m=(a+b+c)/3, sat=Math.sqrt(((a-m)**2+(b-m)**2+(c-m)**2)/3), l=x?i-1:i, r=x<w-1?i+1:i, u=y?i-w:i, d=y<h-1?i+w:i, L=j=>(R[j]+G[j]+B[j])/3;
      o[i]=(Math.abs(4*m-L(l)-L(r)-L(u)-L(d))+.03)*(sat+.06)*Math.exp(-((a-.5)**2+(b-.5)**2+(c-.5)**2)/.08)+1e-9; } return o; }
  // o: {power: 세기 0~100(0이면 기준 사진 그대로), ghost: 'fix'면 움직인 것을 정리}
  run(o){ const {l,w,h,ref}=this, n=l.length, fix=o.ghost!=='keep', f=(o.power??100)/100; if(fix) this.ghost??=l.map((_,k)=>this.moved(k));
    const W=l.map((_,k)=>this.score(this.planes(k,fix))); for(let i=0;i<w*h;i++){ let t=0; for(let k=0;k<n;k++) t+=W[k][i]; for(let k=0;k<n;k++) W[k][i]=W[k][i]/t*f+(k===ref?1-f:0); }
    const lv=sizes(w,h), sum=[0,1,2].map(()=>lv.map(([a,b])=>new Float32Array(a*b)));
    for(let k=0;k<n;k++){ const P=this.planes(k,fix); let m=W[k]; const ms=[m]; for(let j=0;j<lv.length-1;j++) ms.push(m=down(m,...lv[j]));
      for(let q=0;q<3;q++){ let g=P[q]; for(let j=0;j<lv.length;j++){ const out=sum[q][j], m=ms[j]; if(j===lv.length-1){ for(let i=0;i<g.length;i++) out[i]+=g[i]*m[i]; break; } const d=down(g,...lv[j]), b=up(d,...lv[j]); for(let i=0;i<g.length;i++) out[i]+=(g[i]-b[i])*m[i]; g=d; } } }
    this.out=sum.map(s=>{ let a=s[s.length-1]; for(let j=s.length-2;j>=0;j--){ const b=up(a,...lv[j]), c=s[j]; for(let i=0;i<b.length;i++) b[i]+=c[i]; a=b; } for(let i=0;i<a.length;i++) a[i]*=255; return a; });
    // 섞으면 밝고 어두운 차이가 줄어 뿌옇게 보인다. 가장 어두운 곳과 밝은 곳을 다시 조금 벌린다. 살려 낸 그늘이 도로 묻히지 않게 어두운 쪽은 3분의 1만 내린다
    const n256=new Float64Array(256), [R,G,B]=this.out; for(let i=0;i<w*h;i++) n256[Math.max(0,Math.min(255,R[i]*.299+G[i]*.587+B[i]*.114+.5|0))]++;
    const edge=(from,step)=>{ let t=0, v=from; while(v>0&&v<255&&(t+=n256[v])<w*h*.004) v+=step; return v; }, lo=edge(1,1), hi=edge(254,-1), dark=Math.max(lo*.65,Math.min(lo,16)), g=1+(Math.min(1.25,Math.max(1,(Math.max(hi,242)-dark)/Math.max(1,hi-lo)))-1)*f, sub=(lo-dark/g)*f*(g>1); this.gain=g; if(g>1) for(const a of this.out) for(let i=0;i<a.length;i++) a[i]=(a[i]-sub)*g;
    // 칸보다 잔 무늬를 섞을 비율. 움직인 곳은 기준 사진의 것만 쓴다
    if(fix) for(let k=0;k<n;k++){ const g=this.ghost[k]; if(g) for(let i=0;i<w*h;i++){ const v=W[k][i]*g.m[i]; W[k][i]-=v; W[ref][i]+=v; } } this.weight=W; return this; } }
self.PhotoHdr={rank,line,down,up,sizes,Mix};
}

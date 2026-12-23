// 프리셋의 적용 강도(0~200%). 0은 프리셋을 고르기 전, 100은 프리셋에 적힌 값, 그 위는 기본값에서 더 멀어진 값이다.
// 무엇을 얼마나 옮길지는 P.pre에 둔다: {key, name, amt, from: 고르기 전의 값, to: 프리셋의 값, masks: {마스크 id: 프리셋의 세기}}.
// 프리셋을 고른 뒤에 손으로 고친 값은 강도를 바꿔도 그대로 둔다
{
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b), LINE=[[0,0],[255,255]], RAD=Math.PI/180, zoneOf=k=>/^g\d[hs]$/.test(k)?k.slice(0,2):null; // 색 보정의 색조와 채도는 함께 움직인다

// limit: {막대: [최소, 최대, 단위]}, zero: 기본값, fixed: 세기가 아니라서 섞지 않는 값(크기, 종류, 흑백), skip: 강도와 상관없는 값(자르기, 렌즈)
self.PhotoStrength=({limit,zero,fixed,skip})=>{
  const Z=zero(), FIX=new Set(fixed), SKIP=new Set([...skip,'masks','log','pre','erase','eyes','person']);
  const fit=(k,v)=>{ const [a,b,st]=limit[k]; return +Math.max(a,Math.min(b,Math.round(v/st)*st)).toFixed(2)||0; };
  function curve(a,b,n){
    const out={}; for(const c of 'mrgb'){ if(!a?.[c]&&!b?.[c]) continue; const p=a?.[c]||LINE, q=b?.[c]||LINE, f=PhotoEngine.spline(p), g=PhotoEngine.spline(q);
      const xs=[...new Set([0,255,...q.map(t=>t[0]),...n<1?p.map(t=>t[0]).filter(x=>q.every(t=>Math.abs(t[0]-x)>6)):[]])].sort((x,y)=>x-y);
      const l=xs.map(x=>{ const u=f(x/255)*255, v=g(x/255)*255; return [x,Math.max(0,Math.min(255,Math.round(n<=1?u+(v-u)*n:v+(v-x)*(n-1))))]; }); if(l.some(([x,y])=>x!==y)) out[c]=l; }
    return Object.keys(out).length?out:null; }
  const points=(a,b,n)=>{ const by=(l,m)=>l.map(q=>({...q,...Object.fromEntries(['h','s','l','v'].map(k=>[k,Math.max(-100,Math.min(100,Math.round(q[k]*m)))]))})); return b.length?by(b,n):by(a,Math.max(0,1-n)); };
  // 이 강도에서의 값들
  function mix({from,to},amt){ if(amt===100) return {...to}; if(!amt) return {...from}; const n=amt/100, out={};
    for(const k in to){ const a=from[k], b=to[k], z=zoneOf(k);
      if(k==='curve') out[k]=curve(a,b,n); else if(k==='pts') out[k]=points(a,b,n); else if(FIX.has(k)||!limit[k]) out[k]=b;
      else if(z&&n<1){ if(z in out) continue; const h=z+'h', s=z+'s', at=(v,m)=>[v[s]*m*Math.cos(v[h]*RAD),v[s]*m*Math.sin(v[h]*RAD)], p=at(from,1-n), q=at(to,n), x=p[0]+q[0], y=p[1]+q[1], r=Math.hypot(x,y); // 두 색 사이를 색상환에서 곧게 잇는다
        out[s]=fit(s,r); out[h]=r<.5?to[h]:fit(h,(Math.atan2(y,x)/RAD+360)%360); }
      else if(z&&k.endsWith('h')) out[k]=b; else out[k]=fit(k,n<=1?a+(b-a)*n:b+(b-Z[k])*(n-1)); }
    return out; }
  const thick=(v,amt)=>Math.min(200,Math.round(v*amt/100));
  // 손으로 고치지 않은 것들의 이름
  function live(P){ if(!P.pre) return {keys:[],masks:[]}; const now=mix(P.pre,P.pre.amt), hand=new Set(Object.keys(now).filter(k=>!same(now[k],P[k])).map(k=>zoneOf(k)||k));
    return {keys:Object.keys(now).filter(k=>!hand.has(zoneOf(k)||k)),masks:P.masks.filter(m=>m.id in P.pre.masks&&m.amt===thick(P.pre.masks[m.id],P.pre.amt)).map(m=>m.id)}; }
  const pick=(o,l)=>Object.fromEntries(l.map(k=>[k,o[k]]));
  return {
    // was: 고르기 전의 보정값, v: 프리셋이 정한 값. 프리셋을 이어서 고르면 처음 고르기 전부터 센다
    start(was,v,masks,key,name){
      const on=new Set(live(was).keys), keys=Object.keys(v).filter(k=>!SKIP.has(k)); for(const k of [...keys]) if(zoneOf(k)) for(const q of [zoneOf(k)+'h',zoneOf(k)+'s']) if(!keys.includes(q)) keys.push(q);
      const goal=k=>k in v?v[k]:was[k], again=keys.every(k=>same(was[k],goal(k))), before=k=>on.has(k)?was.pre.from[k]:again?Z[k]:was[k]; // again: 강도를 기억하기 전에 이미 적용해 둔 프리셋
      const moved=k=>!same(before(k),goal(k))||!same(goal(k),Z[k]), l=keys.filter(k=>zoneOf(k)?moved(zoneOf(k)+'h')||moved(zoneOf(k)+'s'):moved(k));
      return l.length||masks.length?{key,name,amt:100,from:Object.fromEntries(l.map(k=>[k,before(k)])),to:Object.fromEntries(l.map(k=>[k,goal(k)])),masks:Object.fromEntries(masks.map(m=>[m.id,m.amt]))}:null; },
    // P의 강도를 amt로 바꾼 값들
    set(P,amt){ const l=live(P), pre={...P.pre,amt,from:pick(P.pre.from,l.keys),to:pick(P.pre.to,l.keys),masks:pick(P.pre.masks,l.masks)};
      return {...mix(pre,amt),pre,masks:P.masks.map(m=>m.id in pre.masks?{...m,amt:thick(pre.masks[m.id],amt)}:m)}; },
    any(P){ const l=live(P); return l.keys.length+l.masks.length>0; },
    is:(P,key)=>P.pre?.key===key&&P.pre.amt!==100&&live(P).keys.length===Object.keys(P.pre.to).length, // 강도를 바꾼 이 프리셋인지
  };
};
}

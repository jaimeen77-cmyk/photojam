// 라이트룸 사전 설정(.xmp)을 읽어 포토잼의 보정값으로 바꾼다. 포토잼에 없거나 똑같이 낼 수 없는 것은 note에 적는다.
// 결과: {id, name, group, v: 이 사전 설정이 정하는 값만, masks, up: 자동 수평 방법, wb: 자동 색온도, note: [글]}
{
const CRS='http://ns.adobe.com/camera-raw-settings/1.0/', RDF='http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const COLORS=['Red','Orange','Yellow','Green','Aqua','Blue','Purple','Magenta'];
// [라이트룸 이름, 포토잼 이름]. 숫자의 뜻과 범위가 같은 것들
const SAME=[['Exposure2012','exp'],['Contrast2012','con'],['Highlights2012','hi'],['Shadows2012','sh'],['Whites2012','wh'],['Blacks2012','bl'],['Texture','tex'],['Clarity2012','cla'],['Dehaze','dhz'],['Vibrance','vib'],['Saturation','sat'],
  ['ParametricShadows','cvs'],['ParametricDarks','cvd'],['ParametricLights','cvl'],['ParametricHighlights','cvh'],['ParametricShadowSplit','cv1'],['ParametricMidtoneSplit','cv2'],['ParametricHighlightSplit','cv3'],
  ['Sharpness','shp'],['SharpenRadius','srad'],['SharpenDetail','sdet'],['SharpenEdgeMasking','smask'],['LuminanceSmoothing','nl'],['LuminanceNoiseReductionDetail','nd'],['ColorNoiseReduction','nc'],
  ...COLORS.flatMap((c,i)=>[['HueAdjustment'+c,'hue'+i],['SaturationAdjustment'+c,'sa'+i],['LuminanceAdjustment'+c,'lu'+i]]),
  ['SplitToningShadowHue','g0h'],['SplitToningShadowSaturation','g0s'],['ColorGradeShadowLum','g0l'],['ColorGradeMidtoneHue','g1h'],['ColorGradeMidtoneSat','g1s'],['ColorGradeMidtoneLum','g1l'],['SplitToningHighlightHue','g2h'],['SplitToningHighlightSaturation','g2s'],['ColorGradeHighlightLum','g2l'],
  ['ColorGradeGlobalHue','g3h'],['ColorGradeGlobalSat','g3s'],['ColorGradeGlobalLum','g3l'],['SplitToningBalance','gbal'],['ColorGradeBlending','gbl'],
  ['ShadowTint','cst'],['RedHue','c0h'],['RedSaturation','c0s'],['GreenHue','c1h'],['GreenSaturation','c1s'],['BlueHue','c2h'],['BlueSaturation','c2s'],
  ['GrainAmount','grain'],['GrainSize','gsz'],['GrainFrequency','gfr'],['PostCropVignetteAmount','vig'],['PostCropVignetteMidpoint','vmid'],['PostCropVignetteFeather','vfe'],['PostCropVignetteRoundness','vrnd'],['PostCropVignetteHighlightContrast','vhl'],['CurveRefineSaturation','crs'],
  ['LensProfileEnable','lens'],['AutoLateralCA','ca'],['LensManualDistortionAmount','dist'],['VignetteAmount','lvig']];
// 마스크 안의 보정. 라이트룸은 -1~1로 적고 노출만 4로 나눠 적는다
const LOCAL=[['LocalExposure2012','exp',4],['LocalContrast2012','con'],['LocalHighlights2012','hi'],['LocalShadows2012','sh'],['LocalWhites2012','wh'],['LocalBlacks2012','bl'],['LocalTemperature','temp'],['LocalTint','tint'],['LocalHue','hue'],['LocalSaturation','sat'],['LocalClarity2012','cla'],['LocalSharpness','shp'],['LocalTexture','tex'],['LocalDehaze','dhz']];
const LOCAL_NO=['LocalToningSaturation','LocalLuminanceNoise','LocalMoire','LocalDefringe','LocalGrain'];
const BASIC=/^(|Adobe (Color|Standard|Standard B&W|Monochrome)|Embedded)$/;

// 인물 마스크에서 피부만 남기려고 쓰는 색들. 마스크의 색상 범위와 같은 OKLab 값
const lab=(...c)=>{ const [R,G,B]=c.map(v=>{ v/=255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; }), l=Math.cbrt(.4122214708*R+.5363325363*G+.0514459929*B), m=Math.cbrt(.2119034982*R+.6806995451*G+.1073969566*B), t=Math.cbrt(.0883024619*R+.2817188376*G+.6299787005*B);
  return [.2104542553*l+.793617785*m-.0040720468*t,1.9779984951*l-2.428592205*m+.4505937099*t,.0259040371*l+.7827717662*m-.808675766*t].map(v=>+v.toFixed(4)); };
const SKIN=[lab(250,222,202),lab(232,190,160),lab(208,155,125),lab(170,118,90),lab(125,82,62)], LIPS=[lab(200,105,100),lab(160,70,72)], uid=()=>Math.random().toString(36).slice(2,10);

const kids=(e,n,ns=CRS)=>[...e.children].filter(c=>c.localName===n&&c.namespaceURI===ns), kid=(e,n,ns)=>kids(e,n,ns)[0];
const items=e=>e?[...e.getElementsByTagNameNS(RDF,'li')]:[];
// 값은 속성에 있기도 하고 안쪽 요소에 있기도 하다
const get=(e,k)=>e.getAttributeNS(CRS,k)??(c=>c&&!c.children.length?c.textContent.trim():null)(kid(e,k));
const num=(e,k)=>{ const t=get(e,k), v=t==null||t===''?NaN:parseFloat(t); return isNaN(v)?null:v; };
const word=(e,k)=>{ const c=kid(e,k); return ((c?items(c)[0]?.textContent:get(e,k))||'').trim(); };

// Adobe가 85진법과 zlib으로 접어 넣은 표를 푼다
const DIGIT='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?`\'|()[]{}@%$#';
async function table(s){
  const o=[]; for(let i=0;i<s.length;i+=5){ const g=s.slice(i,i+5); let v=0; for(let k=g.length-1;k>=0;k--) v=v*85+DIGIT.indexOf(g[k]); for(let k=0;k<g.length-1;k++){ o.push(v%256); v=Math.floor(v/256); } }
  const d=new Response(new Blob([Uint8Array.from(o.slice(4))]).stream().pipeThrough(new DecompressionStream('deflate'))); return new TextDecoder().decode(await d.arrayBuffer());
}

function maskOf(c,note){
  const adj={}, parts=[], people=new Set(), names=[]; let amt=num(c,'CorrectionAmount')??1;
  for(const [k,to,x=100] of LOCAL){ const v=num(c,k); if(v) adj[to]=+(v*x).toFixed(2); }
  // 포인트 컬러: [색조, 채도, 휘도, 색조 이동, 채도, 휘도, …]. 고른 색만 따로 바꾸는 기능이 없어 마스크 전체에 옅게 준다
  for(const l of items(kid(c,'LocalPointColors'))){ const p=l.textContent.split(',').map(Number); if(p[0]<0||!(p[3]||p[4]||p[5])) continue; adj.sat=(adj.sat||0)+Math.round(p[4]*100); adj.exp=+((adj.exp||0)+p[5]*.8).toFixed(2); note.add('마스크의 포인트 컬러(비슷한 채도와 밝기로 바꿨어요)'); }
  if(LOCAL_NO.some(k=>num(c,k))) note.add('마스크 안의 노이즈, 무아레, 색 입히기');
  if(!Object.values(adj).some(Boolean)) return null;
  const ai=(what,m,op)=>parts.push({id:uid(),kind:'ai',what,op,inv:get(m,'MaskInverted')==='true'});
  for(const m of items(kid(c,'CorrectionMasks')).map(l=>get(l,'What')?l:kid(l,'Description',RDF)||l)){
    if(get(m,'MaskActive')==='false') continue; const type=num(m,'MaskSubType'), op=num(m,'MaskBlendMode')===1?'sub':'add', name=get(m,'MaskName')||'마스크';
    if(get(m,'What')!=='Mask/Image'||![1,2,3].includes(type)){ note.add('‘'+name+'’ 마스크'); continue; }
    names.push(name); if(type===1) ai('subject',m,op); else if(type===2) ai('sky',m,op); else { const id=num(m,'MaskSubCategoryID'); if(id&&op==='add'&&get(m,'MaskInverted')!=='true') people.add(id); else ai('person',m,op); } }
  if(people.size){ // 얼굴과 몸을 따로 찾지 못하므로, 사람을 찾은 뒤 피부색인 곳만 남긴다
    const skin=[2,4].some(i=>people.has(i)), lips=people.has(6), only=[...people].every(i=>[2,4,6,9].includes(i)); parts.unshift({id:uid(),kind:'ai',what:'person',op:'add',inv:false});
    if(only&&(skin||lips)) parts.splice(1,0,{id:uid(),kind:'color',op:'int',inv:false,tol:22,picks:[...(skin?SKIN:[]),...(lips?LIPS:[])]});
    note.add(only&&skin?'얼굴 피부와 신체 피부 구분(사람의 피부색인 곳 전체에 적용해요)':'인물의 부위 마스크(사람 전체에 적용해요)'); }
  if(!parts.length||parts[0].op!=='add') return null;
  return {id:uid(),name:(get(c,'CorrectionName')||names[0]||'마스크').slice(0,30),inv:false,off:get(c,'CorrectionActive')==='false',amt:Math.round(Math.max(0,Math.min(2,amt))*100),adj,parts};
}

self.PhotoXmp=async(text,file='')=>{
  const doc=new DOMParser().parseFromString(text.replace(/^\ufeff/,''),'text/xml'), d=[...doc.getElementsByTagNameNS(RDF,'Description')].find(e=>get(e,'HasSettings')||get(e,'ProcessVersion')||get(e,'PresetType'));
  if(!d||doc.querySelector('parsererror')) throw new Error('not-preset');
  const v={}, note=new Set(), old=parseFloat(get(d,'ProcessVersion'))<6.7, yes=k=>/^true$/i.test(get(d,k)||''), curve=k=>kid(d,k)?items(kid(d,k)).map(l=>l.textContent.split(',').map(Number)).filter(p=>p.length===2&&p.every(n=>n>=0&&n<=255)):null;
  for(const [k,to] of SAME){ const n=num(d,k); if(n!==null) v[to]=n; }
  if(old){ // 2012년 전의 방식: 밝기 50, 대비 25, 검정 5가 아무것도 하지 않은 값이다
    const o=(k,z=0)=>(num(d,k)??z)-z, any=k=>num(d,k)!==null;
    if(any('Exposure')||any('Brightness')) v.exp=+(o('Exposure')+o('Brightness',50)/60).toFixed(2); if(any('Contrast')) v.con=o('Contrast',25);
    if(any('HighlightRecovery')) v.hi=-o('HighlightRecovery')||0; if(any('FillLight')) v.sh=o('FillLight'); if(any('Shadows')) v.bl=-o('Shadows',5)||0; if(any('Clarity')) v.cla=o('Clarity'); note.add('라이트룸의 옛날 보정 방식(비슷하게 바꿨어요)'); }
  // 색온도
  const wb=get(d,'WhiteBalance'), t=num(d,'IncrementalTemperature'), i=num(d,'IncrementalTint'), K=num(d,'Temperature'), K0=num(d,'AsShotTemperature'); let auto=false;
  if(wb==='Auto') auto=true; else if(t!==null||i!==null){ v.temp=t||0; v.tint=i||0; } else if(wb==='As Shot') v.temp=v.tint=0;
  else if(K&&K0){ v.temp=Math.round((1e6/K0-1e6/K)*.6); v.tint=Math.round((num(d,'Tint')||0)-(num(d,'AsShotTint')||0)); } else if(K||wb&&wb!=='Custom') note.add('켈빈으로 정한 색온도');
  // 톤 커브
  const flat=p=>!p||p.length<2||p.length===2&&p[0][0]===0&&p[0][1]===0&&p[1][0]===255&&p[1][1]===255, T=kid(d,'ToneCurvePV2012')?'ToneCurvePV2012':'ToneCurve', C={m:curve(T),r:curve(T+'Red'),g:curve(T+'Green'),b:curve(T+'Blue')};
  if(Object.values(C).some(Boolean)){ const c=Object.fromEntries(Object.entries(C).filter(([,p])=>!flat(p))); v.curve=Object.keys(c).length?c:null; }
  // 흑백
  if(yes('ConvertToGrayscale')){ v.bw=1; COLORS.forEach((c,i)=>{ const n=num(d,'GrayMixer'+c); if(n!==null) v['lu'+i]=n; }); if(COLORS.some(c=>num(d,'GrayMixer'+c))) note.add('흑백 색상 혼합(비슷하게 바꿨어요)'); } else if(get(d,'ConvertToGrayscale')) v.bw=0;
  // 프로필
  const look=kid(d,'Look'), L=look&&(kid(look,'Description',RDF)||look), profile=L?get(L,'Name')||'':'', cam=get(d,'CameraProfile');
  if(!BASIC.test(profile)) note.add('‘'+profile+'’ 프로필의 색(라이트룸 안에만 있어요)'); if(cam) v.cam=/^Adobe (?!Standard)|^Embedded$/.test(cam)?'':cam; // 이 카메라에 없는 프로필이면 프로필 칸에서 알려 준다
  // AI 노이즈 제거
  for(const f of items(kid(d,'FilterList'))){ const k=get(f,'CompressedSettings'); let s=''; try{ s=await table(get(d,'Table_'+k)||''); }catch{}
    const n=/DenoiseLumaAmount="?>?(\d+)/.exec(s); if(/Denoise="?>?True/i.test(s)) { if(photoAI.fix) v.ai=n?+n[1]:50; else note.add('AI 노이즈 제거(윈도우 앱에서만 돼요)'); } if(!s||/Details="?>?True/i.test(s)||/SuperResolution="?>?(?!1\/1)\d/.test(s)) note.add('AI로 디테일이나 크기 늘리기'); }
  // 마스크
  const masks=items(kid(d,'MaskGroupBasedCorrections')).map(l=>get(l,'What')==='Correction'?l:kid(l,'Description',RDF)).filter(c=>c&&get(c,'What')==='Correction').map(c=>maskOf(c,note)).filter(Boolean);
  if(['GradientBasedCorrections','CircularGradientBasedCorrections','PaintBasedCorrections'].some(k=>items(kid(d,k)).length)) note.add('옛날 방식의 그라디언트와 브러시');
  // 없는 기능
  if(items(kid(d,'PointColors')).some(l=>l.textContent.split(',').map(Number).some(n=>n!==-1))) note.add('포인트 컬러');
  if(kid(d,'LensBlur')&&/true/i.test(get(kid(d,'LensBlur'),'Active')||'')) note.add('렌즈 흐림'); if(num(d,'HDREditMode')) note.add('HDR 편집'); if(yes('RequiresRGBTables')) note.add('색 표(LUT)');
  if(['PerspectiveVertical','PerspectiveHorizontal','PerspectiveRotate','PerspectiveAspect'].some(k=>num(d,k))) note.add('변환(원근)');
  const u=num(d,'PerspectiveUpright'), up={1:'auto',2:'full',3:'level',4:'vertical'}[u]||''; if(u===5) note.add('안내선으로 맞춘 수평');
  const name=(word(d,'Name')||file.replace(/\.xmp$/i,'')||'이름 없음').slice(0,60); if(!Object.keys(v).length&&!masks.length&&!auto&&!up) throw new Error('empty');
  return {id:(get(d,'UUID')||'')+'|'+name,name,group:word(d,'Group').slice(0,60)||'라이트룸',v,masks,up,wb:auto,note:[...note]};
};
}

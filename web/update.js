// 앱 업데이트 알림: 새 버전이 있으면 화면 위에 한 줄로 알려 준다. 시놀로지에 까는 웹 버전도 알려 주고, 그냥 웹에서는 아무것도 하지 않는다
{
const pc=self.photojamPC?.update, cap=self.Capacitor?.isNativePlatform?.()?self.Capacitor:null;
const bar=document.createElement('div'), text=document.createElement('p'), go=document.createElement('button'), later=document.createElement('button');
bar.id='update'; bar.hidden=true; text.setAttribute('role','status'); go.className='main'; later.textContent='나중에'; later.onclick=()=>{ bar.hidden=true; };
bar.append(text,go,later); document.querySelector('header').after(bar);

// 윈도우: 앱이 미리 받아 두고, 앱을 닫거나 단추를 누르면 설치한다 (desktop/main.js)
if(pc){
  const ready=v=>{ if(!v) return; text.textContent='새 버전('+v+')을 받았어요. 앱을 닫으면 설치돼요.'; go.textContent='지금 설치하고 다시 켜기'; bar.hidden=false; };
  go.onclick=()=>{ go.disabled=true; pc.install().catch(e=>{ console.error(e); go.disabled=false; }); };
  pc.onReady(ready); pc.ready().then(ready).catch(console.error);
}

// 안드로이드: 누르면 브라우저가 설치 파일을 받고, 받은 파일을 눌러 설치한다 (UpdaterPlugin.java)
else if(cap){
  const call=(m,o={})=>cap.nativePromise('Updater',m,o);
  go.textContent='업데이트';
  call('check').then(({version})=>{ if(!version) return;
    text.textContent='새 버전('+version+')이 나왔어요.'; bar.hidden=false;
    go.onclick=()=>call('download',{version}).then(()=>{ text.textContent='브라우저에서 받은 photojam-'+version+'.apk를 눌러 설치해 주세요.'; go.textContent='다시 받기'; },
      e=>{ console.error(e); text.textContent='브라우저를 열지 못했어요. 브라우저가 설치되어 있는지 확인해 주세요.'; go.textContent='다시 시도'; });
  }).catch(e=>console.warn('업데이트 확인 실패',e?.message));
}

// 시놀로지에 까는 웹 버전: 공개된 목록(scripts/spk-catalog.js)을 보고 알린다. 화면에서는 패키지를 설치할 수 없어 받은 파일을 패키지 센터에서 고르게 한다
else if(document.documentElement.dataset.nas==='web'){
  // 패키지를 새로 깔아도 브라우저가 갖고 있던 옛 첫 화면을 보여 줄 수 있다. 시놀로지에 있는 첫 화면이 가리키는 폴더(v시각/)와 다르면 다시 연다
  const mine=document.querySelector('base')?.getAttribute('href'), other=async()=>{ const r=await fetch(location.pathname,{cache:'reload'}), m=/<base href="(v\d+\/)">/.exec(await r.text()); return mine&&m&&m[1]!==mine?m[1]:''; };
  const swap=()=>{ text.textContent='시놀로지에 새 버전이 설치됐어요.'; go.textContent='새로고침'; go.onclick=()=>location.reload(); bar.hidden=false; }, quiet=e=>console.warn('설치된 버전 확인 실패',e?.message);
  other().then(v=>{ if(!v) return; if(sessionStorage.getItem('photojam-swap')===v) return swap(); sessionStorage.setItem('photojam-swap',v); location.reload(); }).catch(quiet); // 다시 열어도 그대로면 되풀이하지 않는다
  // 켜 둔 탭에서는 하던 일이 있을 수 있어 묻기만 한다
  let seen=Date.now(); const look=ms=>{ if(document.hidden||Date.now()-seen<ms) return; seen=Date.now(); other().then(v=>{ if(v) swap(); }).catch(quiet); }; document.addEventListener('visibilitychange',()=>look(60000));
  // 새로 깔면 옛 폴더가 지워져서, 켜 둔 탭은 뒤에서 일하는 파일과 AI 모델을 받지 못한다. 그때도 살펴본다
  self.Worker=class extends self.Worker{ constructor(...a){ super(...a); this.addEventListener('error',()=>look(3000)); this.addEventListener('message',e=>{ if(e.data?.error) look(3000); }); } };
  const RELEASES='https://github.com/jaimeen77-cmyk/photojam-release/releases/download/', nums=v=>String(v).split('-')[0].split('.').map(Number);
  const newer=(a,b)=>{ for(let i=0;i<3;i++) if(a[i]!==b[i]) return a[i]>b[i]; return false; };
  go.textContent='받기';
  fetch('https://raw.githubusercontent.com/jaimeen77-cmyk/photojam-release/main/synology.json',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error(r.status); return r.json(); }).then(d=>{
    const p=d.packages[0], v=nums(p.version); if(!String(p.link).startsWith(RELEASES)||!newer(v,nums(document.querySelector('h1 small').textContent))) return;
    text.textContent='새 버전('+v.join('.')+')이 나왔어요.'; bar.hidden=false;
    go.onclick=()=>{ open(p.link,'_blank','noopener'); text.textContent='받은 photojam-nas-'+v.join('.')+'.spk를 DSM의 패키지 센터 > 수동 설치에서 골라 주세요.'; go.textContent='다시 받기'; };
  }).catch(e=>console.warn('업데이트 확인 실패',e?.message));
}
}

// 앱 업데이트 알림: 새 버전이 있으면 화면 위에 한 줄로 알려 준다. 웹에서는 아무것도 하지 않는다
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
}

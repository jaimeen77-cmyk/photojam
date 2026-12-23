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

// 안드로이드: 누르면 받고, 설치는 안드로이드 설치 화면에서 한 번 더 누른다 (UpdaterPlugin.java)
else if(cap){
  const call=m=>cap.nativePromise('Updater',m,{});
  cap.addListener?.('Updater','progress',d=>{ if(go.disabled) text.textContent='새 버전을 받는 중이에요 '+d.percent+'%'; });
  go.textContent='업데이트';
  go.onclick=async()=>{ go.disabled=true; later.hidden=true; text.textContent='새 버전을 받는 중이에요';
    try{ await call('install'); text.textContent='설치 화면에서 업데이트를 눌러 주세요.'; go.textContent='설치 화면 다시 열기'; }
    catch(e){ console.error(e); text.textContent='새 버전을 받지 못했어요. 인터넷 연결과 저장 공간을 확인해 주세요.'; go.textContent='다시 시도'; }
    go.disabled=false; later.hidden=false; };
  call('check').then(r=>{ if(r.version){ text.textContent='새 버전('+r.version+')이 나왔어요.'; bar.hidden=false; } }).catch(e=>console.warn('업데이트 확인 실패',e?.message));
}
}

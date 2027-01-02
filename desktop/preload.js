// 화면(web/app.js)이 쓸 수 있는 PC 기능만 골라서 넘긴다
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const fromFile = (name, f, ...a) => { const p = webUtils.getPathForFile(f); return p ? ipcRenderer.invoke(name, p, ...a) : Promise.resolve({ error: 'gone' }); };
contextBridge.exposeInMainWorld('photojamPC', {
  open: () => ipcRenderer.invoke('open'),
  folder: () => ipcRenderer.invoke('folder'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  save: (name, data) => ipcRenderer.invoke('save', name, data),
  reveal: () => ipcRenderer.invoke('reveal'),
  // 탐색기의 "연결 프로그램"으로 넘어온 사진
  startFile: () => ipcRenderer.invoke('start-file'),
  onFile: cb => { ipcRenderer.on('file', (_, f) => cb(f)); },
  // 이 PC의 라이트룸에 든 카메라 색 프로필
  profiles: model => ipcRenderer.invoke('profiles', model),
  // 사진을 찍은 곳을 브라우저의 지도로 연다. 좌표만 넘긴다
  map: (site, lat, lon) => ipcRenderer.invoke('map', site, lat, lon),
  // PC에 있는 작업 폴더
  local: {
    ...Object.fromEntries(['info', 'pick', 'at', 'on', 'drop', 'scan', 'thumb', 'part', 'open', 'save', 'show', 'dest', 'move', 'put', 'trash'].map(k => [k, (...a) => ipcRenderer.invoke('local-' + k, ...a)])),
    away: p => ipcRenderer.invoke('local-trash', p), // 시놀로지로 옮긴 사진의 원본은 PC의 휴지통으로
    // 탐색기에서 끌어다 놓은 파일(File)을 작업 폴더에 복사한다. 화면은 경로를 정할 수 없다
    take: (file, dir) => fromFile('local-take', file, dir),
  },
  // 그래픽 프로세서 고르기: 'high', 'low', 'auto'. 다시 시작하면 적용된다
  gpu: v => ipcRenderer.invoke('gpu', v),
  restart: () => ipcRenderer.invoke('restart'),
  // 받아 둔 새 버전. 없으면 ready()가 빈 문자열을 돌려준다
  update: {
    ready: () => ipcRenderer.invoke('update-ready'),
    install: () => ipcRenderer.invoke('update-install'),
    onReady: cb => { ipcRenderer.on('update-ready', (_, v) => cb(v)); },
  },
  // 시놀로지. 모두 {ok} 또는 {error:{code}}를 돌려준다
  nas: {
    ...Object.fromEntries(['info', 'login', 'logout', 'spaces', 'browse', 'thumb', 'part', 'open', 'folders', 'mkdir', 'target', 'place', 'save', 'folderOf', 'rename', 'move', 'remove', 'recycle', 'bin', 'bring', 'share', 'shares', 'unshare', 'notes', 'noteRead', 'noteWrite'].map(k => [k, (...a) => ipcRenderer.invoke('nas-' + k, ...a)])),
    scan: dir => ipcRenderer.invoke('nas-scan', dir), work: (dir, at) => ipcRenderer.invoke('nas-work', dir, at), unwork: dir => ipcRenderer.invoke('nas-unwork', dir),
    onProgress: cb => { ipcRenderer.on('nas-progress', (_, got, total) => cb(got, total)); },
  },
});

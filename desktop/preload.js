// 화면(web/app.js)이 쓸 수 있는 PC 기능만 골라서 넘긴다
const { contextBridge, ipcRenderer } = require('electron');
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
  local: Object.fromEntries(['info', 'pick', 'at', 'on', 'drop', 'scan', 'thumb', 'part', 'open', 'save', 'show'].map(k => [k, (...a) => ipcRenderer.invoke('local-' + k, ...a)])),
  // 받아 둔 새 버전. 없으면 ready()가 빈 문자열을 돌려준다
  update: {
    ready: () => ipcRenderer.invoke('update-ready'),
    install: () => ipcRenderer.invoke('update-install'),
    onReady: cb => { ipcRenderer.on('update-ready', (_, v) => cb(v)); },
  },
  // 시놀로지. 모두 {ok} 또는 {error:{code}}를 돌려준다
  nas: {
    ...Object.fromEntries(['info', 'login', 'logout', 'spaces', 'browse', 'thumb', 'part', 'open', 'folders', 'mkdir', 'target', 'place', 'save', 'folderOf', 'rename', 'move', 'remove', 'recycle', 'share', 'shares', 'unshare'].map(k => [k, (...a) => ipcRenderer.invoke('nas-' + k, ...a)])),
    scan: dir => ipcRenderer.invoke('nas-scan', dir), work: (dir, at) => ipcRenderer.invoke('nas-work', dir, at), unwork: dir => ipcRenderer.invoke('nas-unwork', dir),
    onProgress: cb => { ipcRenderer.on('nas-progress', (_, got, total) => cb(got, total)); },
  },
});

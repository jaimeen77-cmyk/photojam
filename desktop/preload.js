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
  // 시놀로지. 모두 {ok} 또는 {error:{code}}를 돌려준다
  nas: {
    ...Object.fromEntries(['info', 'login', 'logout', 'spaces', 'browse', 'thumb', 'open', 'folders', 'mkdir', 'target', 'place', 'save'].map(k => [k, (...a) => ipcRenderer.invoke('nas-' + k, ...a)])),
    onProgress: cb => { ipcRenderer.on('nas-progress', (_, got, total) => cb(got, total)); },
  },
});

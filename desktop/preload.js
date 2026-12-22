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
});

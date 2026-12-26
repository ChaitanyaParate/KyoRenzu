const { contextBridge, ipcRenderer } = require('electron');

const portArg = process.argv.find((arg) => arg.startsWith('--kyorenzu-port='));
const port = portArg ? portArg.split('=')[1] : '8000';

contextBridge.exposeInMainWorld('__KYORENZU_PORT__', Number(port));
contextBridge.exposeInMainWorld('__KYORENZU_API_BASE__', `http://localhost:${port}`);
contextBridge.exposeInMainWorld('__KYORENZU_DESKTOP__', {
  getStatus: () => ipcRenderer.invoke('desktop-entry:status'),
  install: () => ipcRenderer.invoke('desktop-entry:install'),
  remove: () => ipcRenderer.invoke('desktop-entry:remove'),
});
contextBridge.exposeInMainWorld('__KYORENZU_PLAYER__', {
  resolveStream: (params) => ipcRenderer.invoke('player:resolve-stream', params),
});


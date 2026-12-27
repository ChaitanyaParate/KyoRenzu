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
contextBridge.exposeInMainWorld('__KYORENZU_VAULT__', {
  getStatus: () => ipcRenderer.invoke('vault:status'),
  setup: (payload) => ipcRenderer.invoke('vault:setup', payload),
  unlock: (payload) => ipcRenderer.invoke('vault:unlock', payload),
  lock: () => ipcRenderer.invoke('vault:lock'),
  getData: () => ipcRenderer.invoke('vault:get-data'),
  upsertItem: (item) => ipcRenderer.invoke('vault:upsert-item', item),
  stashItem: (item) => ipcRenderer.invoke('vault:stash-item', item),
  removeItem: (payload) => ipcRenderer.invoke('vault:remove-item', payload),
  updateSettings: (settings) => ipcRenderer.invoke('vault:update-settings', settings),
  changePassword: (payload) => ipcRenderer.invoke('vault:change-password', payload),
  reset: (payload) => ipcRenderer.invoke('vault:reset', payload),
  exportFile: (payload) => ipcRenderer.invoke('vault:export-file', payload),
  pickImportFile: () => ipcRenderer.invoke('vault:pick-import-file'),
  importFile: (payload) => ipcRenderer.invoke('vault:import-file', payload),
});


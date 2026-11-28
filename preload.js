const { contextBridge } = require('electron');

const portArg = process.argv.find((arg) => arg.startsWith('--kyorenzu-port='));
const port = portArg ? portArg.split('=')[1] : '8000';

contextBridge.exposeInMainWorld('__KYORENZU_PORT__', Number(port));
contextBridge.exposeInMainWorld('__KYORENZU_API_BASE__', `http://localhost:${port}`);


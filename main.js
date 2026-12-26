const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const net = require('net');
const {
  getDesktopEntryStatus,
  installDesktopEntry,
  removeDesktopEntry,
} = require('./desktop_integration');
const {
  resolveAnimeStream,
  stopStreamProxy,
} = require('./stream_player');

// Linux portability & sandbox switches
if (process.platform === 'linux') {
  // Support Wayland and X11 seamlessly via Chromium Ozone
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');
  // Safe unprivileged user namespace fallback for Ubuntu 24.04+ / Fedora AppArmor
  app.commandLine.appendSwitch('no-sandbox');
  if (typeof app.setDesktopName === 'function') {
    app.setDesktopName('kyorenzu.desktop');
  }
}

let mainWindow;
let pythonProcess = null;
let activePort = 8000;

function getAvailablePort(startPort, callback) {
  const server = net.createServer();
  server.unref();
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      getAvailablePort(startPort + 1, callback);
    } else {
      callback(startPort);
    }
  });
  server.listen(startPort, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => {
      callback(port);
    });
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      additionalArguments: [`--kyorenzu-port=${port}`],
    },
    icon: path.join(__dirname, 'logo.png')
  });

  // Hide menu bar
  mainWindow.setMenuBarVisibility(false);

  // In production, load the built React app with port query parameter. In dev, load localhost:5173
  const isDev = !app.isPackaged;
  if (isDev) {
    const devUrl = (process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173') + `?port=${port}`;
    mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'web/dist/index.html'), {
      query: { port: String(port) }
    });
  }

  // Allow toggling DevTools with F12 or Ctrl+Shift+I
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow.webContents.toggleDevTools();
    }
  });
}

function startPythonBackend(port) {
  const isDev = !app.isPackaged;

  if (isDev) {
    console.log(`Running in dev mode. Assuming Python backend is running on port ${port} or started manually.`);
  } else {
    const binName = process.platform === 'win32' ? 'api.exe' : 'api';
    const binaryPath = path.join(process.resourcesPath, 'api', binName);
    
    console.log(`Starting bundled Python backend on port ${port}:`, binaryPath);
    pythonProcess = spawn(binaryPath, [], {
      detached: true,
      stdio: 'pipe',
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        KYORENZU_PORT: String(port)
      }
    });

    pythonProcess.stdout.on('data', (data) => {
      console.log(`Python stdout: ${data}`);
    });
    pythonProcess.stderr.on('data', (data) => {
      console.error(`Python stderr: ${data}`);
    });
    pythonProcess.on('close', (code) => {
      console.log(`Python process exited with code ${code}`);
      pythonProcess = null;
    });
  }
}

function teardownPythonBackend() {
  if (pythonProcess && pythonProcess.pid) {
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(pythonProcess.pid), '/T', '/F']);
      } else {
        // Send SIGTERM to process group so api.py lifespan and atexit fire cleanly
        process.kill(-pythonProcess.pid, 'SIGTERM');
      }
    } catch (e) {
      // Process might already be dead
    }
    pythonProcess = null;
  }
}

function waitForServer(url, timeout, callback) {
  const start = Date.now();
  
  function ping() {
    http.get(url, (res) => {
      if (res.statusCode === 200 || res.statusCode === 404) { // Server is up
        callback();
      } else {
        retry();
      }
    }).on('error', retry);
  }

  function retry() {
    if (Date.now() - start > timeout) {
      console.error('Timeout waiting for python server to start');
      callback(); // Try anyway
      return;
    }
    setTimeout(ping, 500);
  }
  
  ping();
}

app.whenReady().then(() => {
  const iconSourcePath = path.join(__dirname, 'logo.png');
  ipcMain.handle('desktop-entry:status', () => getDesktopEntryStatus({ iconSourcePath }));
  ipcMain.handle('desktop-entry:install', () => installDesktopEntry({ iconSourcePath }));
  ipcMain.handle('desktop-entry:remove', () => removeDesktopEntry());
  ipcMain.handle('player:resolve-stream', (_event, params) =>
    resolveAnimeStream(params, {
      resourcesPath: app.isPackaged ? process.resourcesPath : __dirname,
      baseDir: __dirname,
      userDataPath: app.getPath('userData'),
    })
  );

  const preferredPort = parseInt(process.env.KYORENZU_PORT || '8000', 10);
  getAvailablePort(preferredPort, (selectedPort) => {
    activePort = selectedPort;
    startPythonBackend(activePort);
    
    // Wait for the FastAPI server to come up before loading the UI (avoid blank screen / API errors)
    waitForServer(`http://127.0.0.1:${activePort}/api/system/status`, 30000, () => {
      createWindow(activePort);
    });
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(activePort);
    }
  });
});

app.on('window-all-closed', () => {
  stopStreamProxy();
  teardownPythonBackend();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopStreamProxy();
  teardownPythonBackend();
});

process.on('SIGINT', () => {
  stopStreamProxy();
  teardownPythonBackend();
  process.exit(0);
});

process.on('SIGTERM', () => {
  stopStreamProxy();
  teardownPythonBackend();
  process.exit(0);
});

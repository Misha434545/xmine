'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { startServer } = require('../server');

app.setPath('userData', path.join(app.getPath('appData'), 'XmIne'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win = null;
let localPort = 0;

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

function createWindow() {
  win = new BrowserWindow({
    width: 1260,
    height: 800,
    minWidth: 1020,
    minHeight: 660,
    frame: false,
    show: false,
    backgroundColor: '#ece9e3',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });

  win.loadURL(`http://127.0.0.1:${localPort}/`);
  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('maximize', () => win.webContents.send('window-state', { maximized: true }));
  win.on('unmaximize', () => win.webContents.send('window-state', { maximized: false }));
  win.on('closed', () => { win = null; });
  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });
}

ipcMain.handle('window-minimize', () => { if (win) win.minimize(); });
ipcMain.handle('window-maximize', () => {
  if (!win) return false;
  if (win.isMaximized()) { win.unmaximize(); return false; }
  win.maximize();
  return true;
});
ipcMain.handle('window-close', () => { if (win) win.close(); });
ipcMain.handle('window-is-maximized', () => Boolean(win && win.isMaximized()));
ipcMain.handle('pick-zip', async () => {
  if (!win) return null;
  const res = await dialog.showOpenDialog(win, {
    title: 'Оберіть ZIP-архів інстансу Minecraft',
    filters: [{ name: 'Minecraft інстанс (.zip)', extensions: ['zip'] }],
    properties: ['openFile']
  });
  return res.canceled ? null : res.filePaths[0];
});
ipcMain.handle('pick-skin', async () => {
  if (!win) return null;
  const res = await dialog.showOpenDialog(win, {
    title: 'Оберіть PNG-скін Minecraft',
    filters: [{ name: 'PNG скін', extensions: ['png'] }],
    properties: ['openFile']
  });
  if (res.canceled) return null;
  const file = res.filePaths[0];
  return { name: path.basename(file), dataBase64: require('fs').readFileSync(file).toString('base64') };
});

app.whenReady().then(async () => {
  const started = await startServer(0);
  localPort = started.port;
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

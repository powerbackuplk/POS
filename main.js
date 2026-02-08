const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js') // We'll need this to talk to the renderer
        },
        icon: path.join(__dirname, 'logo.png')
    });

    mainWindow.loadFile('index.html');

    // Check for updates
    // autoUpdater.checkForUpdatesAndNotify();

    // Open DevTools by default for debugging blank screen
    // mainWindow.webContents.openDevTools();
}

// Auto-updater events
autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update_available', info);
});

autoUpdater.on('update-not-available', (info) => {
    mainWindow.webContents.send('update_not_available', info);
});

autoUpdater.on('update-downloaded', (info) => {
    mainWindow.webContents.send('update_downloaded', info);
});

autoUpdater.on('checking-for-update', () => {
    mainWindow.webContents.send('checking_for_update');
});

autoUpdater.on('error', (err) => {
    if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('update_error', err.toString());
    }
});

ipcMain.on('restart_app', () => {
    autoUpdater.quitAndInstall();
});

ipcMain.on('check_for_updates', () => {
    autoUpdater.checkForUpdatesAndNotify();
});

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    onUpdateAvailable: (callback) => ipcRenderer.on('update_available', (event, info) => callback(info)),
    onUpdateNotAvailable: (callback) => ipcRenderer.on('update_not_available', (event, info) => callback(info)),
    onUpdateDownloaded: (callback) => ipcRenderer.on('update_downloaded', (event, info) => callback(info)),
    onCheckingForUpdate: (callback) => ipcRenderer.on('checking_for_update', callback),
    onUpdateError: (callback) => ipcRenderer.on('update_error', (event, err) => callback(err)),
    restartApp: () => ipcRenderer.send('restart_app'),
    checkForUpdates: () => ipcRenderer.send('check_for_updates')
});

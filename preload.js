const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  searchMusic: (keyword) => ipcRenderer.invoke('search-music', keyword),
  downloadMusic: (songInfo) => ipcRenderer.invoke('download-music', songInfo),
  getPlaylist: (playlistId) => ipcRenderer.invoke('get-playlist', playlistId),
  batchDownload: (data) => ipcRenderer.invoke('batch-download', data),
  onDownloadProgress: (callback) => ipcRenderer.on('download-progress', (event, progress) => callback(progress)),
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  closeWindow: () => ipcRenderer.send('close-window'),
  moveWindow: (position) => ipcRenderer.send('move-window', position),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  saveVipCookie: (cookie) => ipcRenderer.invoke('save-vip-cookie', cookie)
});
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  loadSharedData: () => ipcRenderer.invoke('data:load'),
  saveSharedData: (payload) => ipcRenderer.invoke('data:save', payload),
  getSharedDataPath: () => ipcRenderer.invoke('data:path')
})

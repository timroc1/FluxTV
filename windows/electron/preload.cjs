const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('luminaBridge', {
  isElectron: true,
  fetchRemoteText: (url) => ipcRenderer.invoke('fetch-remote-text', url),
  loadStore: () => ipcRenderer.invoke('load-store'),
  savePrefs: (prefs) => ipcRenderer.invoke('save-prefs', prefs),
  saveCatalog: (catalog) => ipcRenderer.invoke('save-catalog', catalog),
  saveStore: (data) => ipcRenderer.invoke('save-store', data),
  startOnboardingServer: () => ipcRenderer.invoke('start-onboarding-server'),
  stopOnboardingServer: () => ipcRenderer.invoke('stop-onboarding-server'),
  onOnboardingSubmission: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('onboarding-submission', listener);
    return () => ipcRenderer.removeListener('onboarding-submission', listener);
  },
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  exitApp: () => ipcRenderer.invoke('exit-app'),
  getMediaProxyUrl: () => ipcRenderer.invoke('get-media-proxy-url'),
  stopMediaProxy: () => ipcRenderer.invoke('stop-media-proxy')
});

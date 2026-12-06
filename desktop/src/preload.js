const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("reengnDesktop", {
  isDesktop: true,
  openCompanion: () => ipcRenderer.invoke("open-companion"),
  getConfig: () => ipcRenderer.invoke("get-config"),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  virtualCam: {
    start: (opts) => ipcRenderer.invoke("virtualcam-start", opts),
    stop: () => ipcRenderer.invoke("virtualcam-stop"),
    status: () => ipcRenderer.invoke("virtualcam-status"),
    sendFrame: (frame) => ipcRenderer.invoke("virtualcam-frame", frame),
  },
});

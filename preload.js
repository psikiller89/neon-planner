const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("planner", {
  load: () => ipcRenderer.invoke("data:load"),
  save: data => ipcRenderer.invoke("data:save", data),
  openUrl: url => ipcRenderer.invoke("url:open", url),
  testNotify: () => ipcRenderer.invoke("notify:test"),
  setAutostart: on => ipcRenderer.invoke("autostart:set", on),
  exportData: data => ipcRenderer.invoke("data:export", data),
  importData: () => ipcRenderer.invoke("data:import"),
  onExternalChange: cb => ipcRenderer.on("data:changed", (_e, d) => cb(d)),
  health: {
    status: () => ipcRenderer.invoke("health:status"),
    connect: (id, secret) => ipcRenderer.invoke("health:connect", id, secret),
    disconnect: () => ipcRenderer.invoke("health:disconnect"),
    sync: () => ipcRenderer.invoke("health:sync"),
    onChange: cb => ipcRenderer.on("health:changed", (_e, h) => cb(h))
  }
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronOrb', {
  isElectron: true,
  setExpanded: (expanded) => ipcRenderer.send('orb:set-expanded', Boolean(expanded)),
  moveBy: (dx, dy) => ipcRenderer.send('orb:move-by', dx, dy),
  togglePin: () => ipcRenderer.send('orb:toggle-pin'),
  showContextMenu: () => ipcRenderer.send('orb:context-menu'),
  quit: () => ipcRenderer.send('orb:quit'),
  onCommand: (handler) => {
    const wrapped = (_event, cmd) => handler(cmd);
    ipcRenderer.on('orb:command', wrapped);
    return () => ipcRenderer.removeListener('orb:command', wrapped);
  },
  onPinChanged: (handler) => {
    const wrapped = (_event, pinned) => handler(pinned);
    ipcRenderer.on('orb:pin-changed', wrapped);
    return () => ipcRenderer.removeListener('orb:pin-changed', wrapped);
  },
});

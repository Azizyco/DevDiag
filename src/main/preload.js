const { contextBridge, ipcRenderer } = require('electron');

const listen = (channel) => (cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('api', {
  info: () => ipcRenderer.invoke('app:info'),
  scan: (name) => ipcRenderer.invoke('scan:module', name),

  monitorStart: () => ipcRenderer.invoke('monitor:start'),
  monitorStop: () => ipcRenderer.invoke('monitor:stop'),
  onMonitor: listen('monitor:data'),

  devwatchStart: () => ipcRenderer.invoke('devwatch:start'),
  devwatchStop: () => ipcRenderer.invoke('devwatch:stop'),
  onDevwatch: listen('devwatch:data'),

  stressStart: (opts) => ipcRenderer.invoke('stress:start', opts),
  stressStop: (reason) => ipcRenderer.invoke('stress:stop', reason),
  onStressTick: listen('stress:tick'),
  onStressDone: listen('stress:done'),

  diskBench: (letter) => ipcRenderer.invoke('disk:bench', letter),
  onDiskProgress: listen('disk:progress'),

  displays: () => ipcRenderer.invoke('screen:displays'),
  onScreenChanged: listen('screen:changed'),
  powerState: () => ipcRenderer.invoke('power:state'),
  onPowerChanged: listen('power:changed'),

  win: (action, arg) => ipcRenderer.invoke('win:action', action, arg),
  onWinState: listen('win:state'),

  saveReport: (payload) => ipcRenderer.invoke('report:save', payload),
  openPath: (p) => ipcRenderer.invoke('shell:open', p),
  showItem: (p) => ipcRenderer.invoke('shell:show', p),
});

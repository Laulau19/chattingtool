'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getConfig: () => ipcRenderer.invoke('cfg:get'),
  setConfig: (patch) => ipcRenderer.invoke('cfg:set', patch),
  login: (clientId) => ipcRenderer.invoke('auth:login', clientId),
  copy: (text) => ipcRenderer.invoke('clipboard:write', text),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdate: (cb) => ipcRenderer.on('update:state', (_e, st) => cb(st)),
  getProfile: (id) => ipcRenderer.invoke('cfg:profile', id),
  isMaximized: () => ipcRenderer.invoke('win:is-max'),
  onMaxState: (cb) => ipcRenderer.on('win:max-state', (_e, v) => cb(v)),
  clearLogin: () => ipcRenderer.invoke('auth:clear'),
  setPlayer: (o) => ipcRenderer.send('player:set', o),
  openSide: (o) => ipcRenderer.send('side:open', o),
  playerSnap: () => ipcRenderer.invoke('player:snap'),
  exportPrefs: (prefs) => ipcRenderer.invoke('prefs:export', prefs),
  importPrefs: () => ipcRenderer.invoke('prefs:import'),
  minimize: () => ipcRenderer.send('win:min'),
  maximize: () => ipcRenderer.send('win:max'),
  close: () => ipcRenderer.send('win:close')
});

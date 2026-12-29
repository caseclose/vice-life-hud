'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viceSettingsApi', {
  getSettings: () => ipcRenderer.invoke('vice-settings-get'),
  saveSettings: (next) => ipcRenderer.invoke('vice-settings-save', next),
  close: () => ipcRenderer.send('vice-settings-close'),
});

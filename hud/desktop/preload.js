'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viceHudBridge', {
  platform: process.platform,
  postMessage(payload) {
    if (!payload || typeof payload !== 'object') return;
    ipcRenderer.send('vice-hud-message', payload);
  },
});

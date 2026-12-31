import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('bridge', {
  call: (name: string, ...args: unknown[]) => ipcRenderer.invoke('call', name, args),
  on: (name: 'day-changed' | 'open', fn: (v: string) => void) => {
    const h = (_: unknown, v: string) => fn(v);
    ipcRenderer.on(name, h);
    return () => ipcRenderer.removeListener(name, h);
  },
});

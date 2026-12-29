import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  adjustZoom: (direction: number) => ipcRenderer.invoke('adjust-zoom', direction),
  getDownloadLocation: () => ipcRenderer.invoke('get-download-location'),
  selectDirectory: (currentPath: string) => ipcRenderer.invoke('select-directory', currentPath),
  getFormats: (url: string) => ipcRenderer.invoke('get-formats', url),
  startDownload: (options: StartDownloadOptions) => ipcRenderer.invoke('start-download', options),
  cancelDownload: (id: string) => ipcRenderer.invoke('cancel-download', id),
  onProgress: (id: string, callback: (progress: number) => void) => {
    ipcRenderer.on(`progress-${id}`, (_, progress) => callback(progress));
  },
  onComplete: (id: string, callback: () => void) => {
    ipcRenderer.on(`complete-${id}`, () => callback());
  },
  onError: (id: string, callback: (error: string) => void) => {
    ipcRenderer.on(`error-${id}`, (_, error) => callback(error));
  },
  removeListeners: (id: string) => {
    ipcRenderer.removeAllListeners(`progress-${id}`);
    ipcRenderer.removeAllListeners(`complete-${id}`);
    ipcRenderer.removeAllListeners(`error-${id}`);
  }
});
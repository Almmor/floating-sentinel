import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  // 平台信息
  getPlatform: () => ipcRenderer.invoke('get-platform'),
  
  // 窗口控制
  setAlwaysOnTop: (flag: boolean) => ipcRenderer.invoke('set-always-on-top', flag),
  getAlwaysOnTop: () => ipcRenderer.invoke('get-always-on-top'),
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  
  // Windows 任务栏固定
  setTaskbarPinned: (pinned: boolean) => ipcRenderer.invoke('set-taskbar-pinned', pinned),
  getTaskbarPinned: () => ipcRenderer.invoke('get-taskbar-pinned'),
  
  // 鼠标穿透
  setMouseThrough: (through: boolean) => ipcRenderer.invoke('set-mouse-through', through),
  getMouseThrough: () => ipcRenderer.invoke('get-mouse-through'),
  
  // 任务栏显示模式（类似 TrafficMonitor）
  setTaskbarMode: (enabled: boolean) => ipcRenderer.invoke('set-taskbar-mode', enabled),
  getTaskbarMode: () => ipcRenderer.invoke('get-taskbar-mode'),
  
  // API 余额查询
  fetchBalance: (provider: string, apiKey: string) => ipcRenderer.invoke('fetch-balance', provider, apiKey),
  fetchUsage: (provider: string, apiKey: string) => ipcRenderer.invoke('fetch-usage', provider, apiKey),
  
  // 刷新事件监听
  onRefreshData: (callback: () => void) => {
    ipcRenderer.on('refresh-data', callback)
    return () => ipcRenderer.removeListener('refresh-data', callback)
  },
  
  // 设置持久化
  writeSettings: (data: any) => ipcRenderer.invoke('write-settings', data),
  readSettings: () => ipcRenderer.invoke('read-settings'),
  
  // API Key 验证
  verifyApiKey: (provider: string, apiKey: string) => ipcRenderer.invoke('verify-api-key', provider, apiKey),
  
  // 导出/导入设置
  saveSettingsToFile: (data: any) => ipcRenderer.invoke('save-settings-to-file', data),
  
  // 窗口操作
  resizeWindow: (width: number, height: number) => ipcRenderer.invoke('resize-window', width, height),
  moveWindow: (x: number, y: number) => ipcRenderer.invoke('move-window', x, y),
  
  // 外部链接
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  
  // 自启动
  setAutoLaunch: (enable: boolean) => ipcRenderer.invoke('set-auto-launch', enable),
  getAutoLaunch: () => ipcRenderer.invoke('get-auto-launch'),
})

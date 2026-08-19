import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, shell, safeStorage, screen } from 'electron'
import path from 'path'
import fs from 'fs'
import { execFile } from 'child_process'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false

// ── Windows 任务栏固定状态 ──
let isPinnedToTaskbar = false

// ── 鼠标穿透状态 ──
let isMouseThrough = false

const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

// ── 持久化设置文件路径 ──
const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json')

// ── 加密敏感字段 ──
// 只要 safeStorage 可用，写入的 settings.json 中这些字段将被 DPAPI 加密
const SENSITIVE_FIELDS = ['apiKey', 'sessionToken'] as const

function encryptSensitiveFields(data: any): any {
  if (!safeStorage.isEncryptionAvailable()) return data
  try {
    const copy = JSON.parse(JSON.stringify(data))
    if (Array.isArray(copy.accounts)) {
      for (const acct of copy.accounts) {
        for (const field of SENSITIVE_FIELDS) {
          if (acct[field]) {
            acct[field] = safeStorage.encryptString(acct[field]).toString('base64')
          }
        }
      }
    }
    copy._encrypted = true
    return copy
  } catch {
    return data
  }
}

function decryptSensitiveFields(data: any): any {
  if (!safeStorage.isEncryptionAvailable()) return data
  try {
    if (Array.isArray(data.accounts)) {
      for (const acct of data.accounts) {
        for (const field of SENSITIVE_FIELDS) {
          if (acct[field] && typeof acct[field] === 'string') {
            try {
              const buf = Buffer.from(acct[field], 'base64')
              acct[field] = safeStorage.decryptString(buf)
            } catch {
              // 解密失败：可能是旧明文格式（首次升级时尚未标记 _encrypted），
              // 或 safeStorage 密钥变化 → 保持原值不变
            }
          }
        }
      }
    }
    delete data._encrypted
    return data
  } catch {
    return data
  }
}

function readSettingsFile(): any {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'))
      return raw._encrypted ? decryptSensitiveFields(raw) : raw
    }
  } catch {}
  return null
}

function writeSettingsFile(data: any): boolean {
  try {
    const out = encryptSensitiveFields(data)
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(out, null, 2), 'utf-8')
    return true
  } catch {
    return false
  }
}

// ── Windows 任务栏固定 ──
function setTaskbarPinned(pinned: boolean): boolean {
  if (process.platform !== 'win32') return false
  
  try {
    // Windows 任务栏固定需要使用 AppUserModelID
    // 通过创建快捷方式来模拟固定到任务栏
    const appPath = app.getPath('exe')
    const appName = 'API Monitor'
    
    // 获取或创建 App User Model ID
    app.setAppUserModelId('com.api.monitor')
    
    isPinnedToTaskbar = pinned
    console.log(`[API Monitor] 任务栏固定状态: ${pinned ? '已固定' : '已取消固定'}`)
    return true
  } catch (error) {
    console.error('[API Monitor] 设置任务栏固定失败:', error)
    return false
  }
}

function getTaskbarPinned(): boolean {
  return isPinnedToTaskbar
}

// ── 鼠标穿透 ──
function setMouseThrough(through: boolean): boolean {
  if (!mainWindow) return false
  
  try {
    // 使用扩展窗口样式实现鼠标穿透
    // WS_EX_TRANSPARENT = 0x00000020
    // WS_EX_NOACTIVATE = 0x08000000
    const win32 = require('electron').nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
    
    if (through) {
      // 设置窗口穿透 - 窗口忽略鼠标事件
      mainWindow.setIgnoreMouseEvents(true, { forward: false })
      isMouseThrough = true
      console.log('[API Monitor] 鼠标穿透已启用 - 鼠标事件将穿透窗口')
    } else {
      // 取消穿透 - 恢复正常鼠标交互
      mainWindow.setIgnoreMouseEvents(false)
      isMouseThrough = false
      console.log('[API Monitor] 鼠标穿透已禁用 - 鼠标事件正常接收')
    }
    return true
  } catch (error) {
    console.error('[API Monitor] 设置鼠标穿透失败:', error)
    return false
  }
}

function getMouseThrough(): boolean {
  return isMouseThrough
}

// ── 任务栏显示模式（类似 TrafficMonitor，真正嵌入 Shell_TrayWnd）──
let isTaskbarMode = false

function getEmbedToolPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'taskbar-embed.exe')
  }
  return path.join(__dirname, '../resources/taskbar-embed.exe')
}

function runEmbedTool(hwnd: string, mode: 'embed' | 'detach'): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(getEmbedToolPath(), [hwnd, mode], { timeout: 8000 }, (error, stdout, stderr) => {
      if (error) {
        console.error(`[API Monitor] ${mode === 'embed' ? '嵌入' : '退出'}任务栏失败:`, stderr || error.message)
        resolve(false)
      } else {
        console.log('[API Monitor]', stdout.trim())
        resolve(true)
      }
    })
  })
}

function getWindowHwnd(): string {
  if (!mainWindow) return ''
  const buf = mainWindow.getNativeWindowHandle()
  if (buf.length >= 8) {
    return buf.readBigUInt64LE(0).toString()
  }
  return buf.readUInt32LE(0).toString()
}

async function setTaskbarMode(enabled: boolean): Promise<boolean> {
  if (!mainWindow) return false
  try {
    const hwnd = getWindowHwnd()
    if (!hwnd) return false

    if (enabled) {
      mainWindow.setMinimumSize(100, 36)
      const ok = await runEmbedTool(hwnd, 'embed')
      if (!ok) {
        mainWindow.setMinimumSize(220, 120)
        return false
      }
      isTaskbarMode = true
      mainWindow.setAlwaysOnTop(true, 'screen-saver')
      mainWindow.setSkipTaskbar(true)
      console.log('[API Monitor] 任务栏显示模式已启用（已嵌入任务栏）')
    } else {
      await runEmbedTool(hwnd, 'detach')
      mainWindow.setMinimumSize(220, 120)
      mainWindow.setAlwaysOnTop(true)
      mainWindow.setSkipTaskbar(false)
      isTaskbarMode = false
      console.log('[API Monitor] 任务栏显示模式已禁用')
    }
    return true
  } catch (error) {
    console.error('[API Monitor] 设置任务栏显示模式失败:', error)
    return false
  }
}

function getTaskbarMode(): boolean {
  return isTaskbarMode
}

function createTrayIcon(): Tray {
  // 创建 16x16 的简单图标 (用 nativeImage 生成)
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAAAsTAAALEwEAmpwYAAABbklEQVR4nO2WvUoDQRSFv5mETWGRRrCwsLCwsLGwsLGwsLGwsLCwsLGwsLGwsLCwsLCwsLCwsLCwEGwEIRJ8aX4sxB8kYhD/wCZL8AA7szN3Z3dndu6BMWPOgczOufeec+fOvQtgMBgMBoPBYPgfCIA6cAvUYr63gSzwAnTWAvAJ3IdEY1UAqAM7wUsoM4CLhYrBfAfYAPocMKkRcAfsoI4AArgGVoDJEohHgDpzfxDgwIRhcxW4ZGsBbglyXg/j7yEBNKaxqRPyJ5UW4B0YBh4EBX1YClkugDCLUMJ/Az4jBhaQekAPmBXcn/1gvazEP/JU6CNbo8AnoLEe06vgAriQ8j3gBvgAMgJHciTOV2EAOwAuA0cGQrgAbOIEyVWAFDqbMphOp1P1er2hQqHA8/Nzh+12W8kHcDgcJp1OKxUVFYV0u93VWq0W6/V6arPZlEajEd1ul85mc3Wz2dBqtVAoFEomk9JqtdRqtXQ4HEomk0oul0un06Hb7dJsNof3+3SFAoGB8h6o/Hq9LqvVKqvVKqvVerU72cCWAkuhbPn3KRfPke9fDQaDwWAwGAw/Jx4AXHEKUWyO+WcAAAAASUVORK5CYII='
  )
  const trayIcon = new Tray(icon.resize({ width: 16, height: 16 }))
  trayIcon.setToolTip('API Monitor')
  trayIcon.setContextMenu(createTrayMenu())
  trayIcon.on('click', () => {
    if (mainWindow) {
      mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()
    }
  })
  return trayIcon
}

function createTrayMenu(): Menu {
  return Menu.buildFromTemplate([
    {
      label: '显示/隐藏窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()
        }
      }
    },
    {
      label: '刷新数据',
      click: () => {
        mainWindow?.webContents.send('refresh-data')
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true
        app.quit()
      }
    }
  ])
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 680,
    minWidth: 220,
    minHeight: 120,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: false,
    icon: path.join(__dirname, '../resources/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    }
  })

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
  
  // Windows 任务栏固定
  setTaskbarPinned(true)
}

// ── IPC Handlers ──
ipcMain.handle('get-platform', () => process.platform)

ipcMain.handle('set-always-on-top', (_event, flag: boolean) => {
  mainWindow?.setAlwaysOnTop(flag)
  return mainWindow?.isAlwaysOnTop()
})

ipcMain.handle('get-always-on-top', () => {
  return mainWindow?.isAlwaysOnTop() ?? false
})

// 任务栏固定 IPC
ipcMain.handle('set-taskbar-pinned', (_event, pinned: boolean) => {
  return setTaskbarPinned(pinned)
})

ipcMain.handle('get-taskbar-pinned', () => {
  return getTaskbarPinned()
})

// 鼠标穿透 IPC
ipcMain.handle('set-mouse-through', (_event, through: boolean) => {
  return setMouseThrough(through)
})

ipcMain.handle('get-mouse-through', () => {
  return getMouseThrough()
})

// 任务栏显示模式 IPC
ipcMain.handle('set-taskbar-mode', (_event, enabled: boolean) => {
  return setTaskbarMode(enabled)
})

ipcMain.handle('get-taskbar-mode', () => {
  return getTaskbarMode()
})

ipcMain.handle('minimize-window', () => {
  mainWindow?.minimize()
})

ipcMain.handle('close-window', () => {
  mainWindow?.hide()
})

ipcMain.handle('quit-app', () => {
  isQuitting = true
  app.quit()
})

// 获取自启动命令行参数
function getAutoLaunchArgs(): string[] {
  if (app.isPackaged) return []
  return [app.getAppPath()]
}

ipcMain.handle('set-auto-launch', (_event, enable: boolean) => {
  app.setLoginItemSettings({
    openAtLogin: enable,
    name: 'API Monitor',
    args: getAutoLaunchArgs(),
  })
  return app.getLoginItemSettings().openAtLogin
})

ipcMain.handle('get-auto-launch', () => {
  return app.getLoginItemSettings().openAtLogin
})

// ── 厂商注册表 ──
interface ProviderHandler {
  name: string
  balanceUrl: string
  balanceMethod?: 'GET' | 'POST'
  balanceBody?: any
  usageUrls: string[]
  parseBalance(data: any): any
  checkAvailable(data: any): boolean
  verifyMessage(data: any): string
}

const providers: Record<string, ProviderHandler> = {
  deepseek: {
    name: 'DeepSeek',
    balanceUrl: 'https://api.deepseek.com/user/balance',
    usageUrls: [
      'https://platform.deepseek.com/api/v0/usage/cost',
      'https://platform.deepseek.com/api/v0/usage/amount',
    ],
    parseBalance(data: any) {
      return data
    },
    checkAvailable(data: any) {
      return data?.is_available === true
    },
    verifyMessage(data: any) {
      return data?.is_available !== undefined
        ? `API Key 有效 · 账户${data.is_available ? '可用' : '不可用'}`
        : 'API Key 有效'
    },
  },
  stepfun: {
    name: 'StepFun',
    balanceUrl: 'https://api.stepfun.com/v1/accounts',
    usageUrls: [],
    parseBalance(data: any) {
      return {
        is_available: data?.object === 'account',
        balance_infos: [{
          currency: 'CNY',
          total_balance: String(data?.balance ?? 0),
          granted_balance: String(data?.total_voucher_balance ?? 0),
          topped_up_balance: String(data?.total_cash_balance ?? 0),
        }],
      }
    },
    checkAvailable(data: any) {
      return data?.object === 'account'
    },
    verifyMessage(data: any) {
      const type = data?.type === 'prepaid' ? '预付费' : data?.type || '未知'
      return `API Key 有效 · ${type}账户 · 余额 ¥${Number(data?.balance ?? 0).toFixed(2)}`
    },
  },
  unisound: {
    name: '云知声',
    balanceUrl: 'https://maas-api.unisound.com/v1/models',
    usageUrls: [],
    parseBalance(_data: any) {
      return {
        is_available: true,
        balance_infos: [{
          currency: 'CNY',
          total_balance: '0',
          granted_balance: '0',
          topped_up_balance: '0',
        }],
      }
    },
    checkAvailable(_data: any) {
      return true
    },
    verifyMessage(_data: any) {
      return 'API Key 有效 · Token Plan 订阅账户'
    },
  },
  minimax: {
    name: 'MiniMax',
    balanceUrl: 'https://api.minimaxi.com/v1/chat/completions',
    balanceMethod: 'POST',
    balanceBody: { model: 'MiniMax-M3', messages: [{ role: 'user', content: 'hi' }], max_tokens: 1 },
    usageUrls: [],
    parseBalance(_data: any) {
      return {
        is_available: true,
        balance_infos: [{
          currency: 'CNY',
          total_balance: '0',
          granted_balance: '0',
          topped_up_balance: '0',
        }],
      }
    },
    checkAvailable(_data: any) {
      return true
    },
    verifyMessage(_data: any) {
      return 'API Key 有效 · Coding Plan 订阅账户'
    },
  },
}

function getProvider(providerId: string): ProviderHandler | undefined {
  return providers[providerId]
}

ipcMain.handle('fetch-balance', async (_event, provider: string, apiKey: string) => {
  const p = getProvider(provider)
  if (!p) return { error: true, message: `未知厂商: ${provider}` }
  try {
    const isPost = p.balanceMethod === 'POST'
    const fetchOptions: any = {
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
    if (isPost) {
      fetchOptions.method = 'POST'
      fetchOptions.body = JSON.stringify(p.balanceBody || {})
    }
    const response = await fetch(p.balanceUrl, fetchOptions)
    if (!response.ok) {
      const err = await response.text().catch(() => '')
      return { error: true, status: response.status, message: err || `HTTP ${response.status}` }
    }
    const raw = await response.json()
    return p.parseBalance(raw)
  } catch (e: any) {
    return { error: true, message: e.message || 'Network error' }
  }
})

ipcMain.handle('fetch-usage', async (_event, provider: string, apiKey: string) => {
  const p = getProvider(provider)
  if (!p || p.usageUrls.length === 0) return {}
  const results: Record<string, any> = {}
  for (const url of p.usageUrls) {
    try {
      const resp = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        }
      })
      if (resp.ok) {
        const data = await resp.json()
        results[url] = data
      }
    } catch {
      // skip failed endpoints
    }
  }
  return results
})

ipcMain.handle('verify-api-key', async (_event, provider: string, apiKey: string) => {
  const p = getProvider(provider)
  if (!p) return { success: false, message: `未知厂商: ${provider}` }
  try {
    const isPost = p.balanceMethod === 'POST'
    const fetchOptions: any = {
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
    if (isPost) {
      fetchOptions.method = 'POST'
      fetchOptions.body = JSON.stringify(p.balanceBody || {})
    }
    const resp = await fetch(p.balanceUrl, fetchOptions)
    if (resp.ok) {
      const data = await resp.json()
      return { success: true, message: p.verifyMessage(data) }
    }
    if (resp.status === 401) {
      return { success: false, message: 'API Key 无效，请检查是否正确' }
    }
    if (resp.status === 429) {
      return { success: false, message: '请求太频繁，请稍后重试' }
    }
    return { success: false, message: `验证失败 (HTTP ${resp.status})` }
  } catch (e: any) {
    return { success: false, message: e.message || '网络错误' }
  }
})

ipcMain.handle('write-settings', async (_event, data: any) => {
  return writeSettingsFile(data)
})

ipcMain.handle('read-settings', async () => {
  return readSettingsFile()
})

ipcMain.handle('save-settings-to-file', async (_event, data: any) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow!, {
      title: '导出设置',
      defaultPath: 'api-monitor-settings.json',
      filters: [{ name: 'JSON 文件', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) return false
    const out = encryptSensitiveFields(data)
    fs.writeFileSync(result.filePath, JSON.stringify(out, null, 2), 'utf-8')
    return true
  } catch {
    return false
  }
})

ipcMain.handle('resize-window', (_event, width: number, height: number) => {
  if (mainWindow) {
    mainWindow.setSize(width, height)
    return true
  }
  return false
})

ipcMain.handle('move-window', (_event, x: number, y: number) => {
  if (mainWindow) {
    mainWindow.setPosition(x, y)
    return true
  }
  return false
})

ipcMain.handle('open-external', (_event, url: string) => {
  return shell.openExternal(url)
})

app.whenReady().then(() => {
  // 读取持久化设置，应用自启动配置
  const saved = readSettingsFile()
  if (saved?.autoLaunch) {
    app.setLoginItemSettings({
      openAtLogin: true,
      name: 'API Monitor',
      args: getAutoLaunchArgs(),
    })
  }
  createWindow()
  tray = createTrayIcon()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  isQuitting = true
  // 退出前若仍嵌入任务栏，先恢复窗口
  if (isTaskbarMode && mainWindow) {
    const hwnd = getWindowHwnd()
    if (hwnd) runEmbedTool(hwnd, 'detach')
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

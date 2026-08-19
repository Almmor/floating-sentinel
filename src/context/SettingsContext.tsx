import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import type { AppSettings, AccountConfig } from '@/types'
import { generateId } from '@/types'

const DEFAULT_SETTINGS: AppSettings = {
  accounts: [],
  activeAccountId: null,
  refreshInterval: 60,
  floatMode: true,
  darkMode: true,
  style: 'default',
  viewMode: 'normal',
  fontColor: '#3b82f6',
  pinnedAccountIds: [],
  accountOrder: [],
  autoLaunch: false,
  taskbarPinned: true,
  mouseThrough: false,
  taskbarMode: false,
}

interface SettingsContextType {
  settings: AppSettings
  updateSettings: (patch: Partial<AppSettings>) => void
  resetSettings: () => void
  addAccount: (label: string, apiKey: string, sessionToken?: string, provider?: string) => AccountConfig
  removeAccount: (id: string) => void
  updateAccount: (id: string, patch: Partial<AccountConfig>) => void
  saveToApp: () => Promise<boolean>
  exportToFile: () => Promise<boolean>
  loadFromFile: () => Promise<boolean>
  togglePin: (id: string) => void
  isPinned: (id: string) => boolean
  reorderAccounts: (ids: string[]) => void
  toggleTaskbarPinned: () => void
  toggleMouseThrough: () => void
  toggleTaskbarMode: () => void
}

const SettingsContext = createContext<SettingsContextType>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  resetSettings: () => {},
  addAccount: () => ({ id: '', label: '', provider: 'deepseek', apiKey: '', sessionToken: '' }),
  removeAccount: () => {},
  updateAccount: () => {},
  saveToApp: async () => false,
  exportToFile: async () => false,
  loadFromFile: async () => false,
  togglePin: () => {},
  isPinned: () => false,
  reorderAccounts: () => {},
  toggleTaskbarPinned: () => {},
  toggleMouseThrough: () => {},
  toggleTaskbarMode: () => {},
})

const STORAGE_KEY = 'api-monitor-settings'

function migrate(data: any): AppSettings {
  const merged = { ...DEFAULT_SETTINGS, ...data }
  merged.viewMode = 'normal'
  if (data.compactView === true && data.viewMode === undefined) {
    merged.viewMode = 'compact'
  }
  merged.accounts = (data.accounts || []).map((a: any) => ({
    ...a,
    provider: a.provider || 'deepseek',
  }))
  merged.activeAccountId = data.activeAccountId || null
  merged.pinnedAccountIds = Array.isArray(data.pinnedAccountIds) ? data.pinnedAccountIds : []
  merged.accountOrder = Array.isArray(data.accountOrder) ? data.accountOrder : []
  merged.autoLaunch = data.autoLaunch === true
  merged.taskbarPinned = data.taskbarPinned !== undefined ? data.taskbarPinned : true
  merged.mouseThrough = data.mouseThrough || false
  merged.taskbarMode = data.taskbarMode || false
  merged.style = ['default', 'brutalist', 'editorial', 'luxury', 'paper', 'neon'].includes(data.style)
    ? data.style
    : 'default'
  if (data.apiKey && !merged.accounts.length) {
    merged.accounts = [{
      id: generateId(),
      label: '默认账户',
      provider: 'deepseek',
      apiKey: data.apiKey,
      sessionToken: data.sessionToken || '',
    }]
    merged.activeAccountId = merged.accounts[0].id
  }
  return merged
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) return migrate(JSON.parse(stored))
    } catch {}
    return DEFAULT_SETTINGS
  })

  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initializedRef = useRef(false)

  useEffect(() => {
    Promise.all([
      window.electronAPI?.readSettings(),
      window.electronAPI?.getAutoLaunch(),
      window.electronAPI?.getTaskbarPinned(),
      window.electronAPI?.getMouseThrough(),
      window.electronAPI?.getTaskbarMode(),
    ]).then(([fileData, autoLaunch, taskbarPinned, mouseThrough, taskbarMode]) => {
      const base = fileData ? migrate(fileData) : settingsRef.current
      if (typeof autoLaunch === 'boolean') {
        base.autoLaunch = autoLaunch
      }
      if (typeof taskbarPinned === 'boolean') {
        base.taskbarPinned = taskbarPinned
      }
      if (typeof mouseThrough === 'boolean') {
        base.mouseThrough = mouseThrough
      }
      if (typeof taskbarMode === 'boolean') {
        base.taskbarMode = taskbarMode
      }
      setSettings(base)
      settingsRef.current = base
      localStorage.setItem(STORAGE_KEY, JSON.stringify(base))
      initializedRef.current = true
    }).catch(() => {
      initializedRef.current = true
    })
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      window.electronAPI?.writeSettings(settingsRef.current)
    }, 800)
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [settings])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.darkMode)
  }, [settings.darkMode])

  useEffect(() => {
    if (settings.style === 'default') {
      document.documentElement.removeAttribute('data-style')
    } else {
      document.documentElement.setAttribute('data-style', settings.style)
    }
  }, [settings.style])

  useEffect(() => {
    const hex = settings.fontColor
    document.documentElement.style.setProperty('--accent-color', hex)
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    document.documentElement.style.setProperty('--accent', `${r} ${g} ${b}`)
  }, [settings.fontColor, settings.style])

  useEffect(() => {
    window.electronAPI?.setAlwaysOnTop(settings.floatMode)
  }, [settings.floatMode])

  useEffect(() => {
    if (!initializedRef.current) return
    window.electronAPI?.setAutoLaunch(settings.autoLaunch)
    window.electronAPI?.writeSettings(settingsRef.current)
  }, [settings.autoLaunch])

  // Windows 任务栏固定
  useEffect(() => {
    if (!initializedRef.current) return
    window.electronAPI?.setTaskbarPinned(settings.taskbarPinned)
  }, [settings.taskbarPinned])

  // 鼠标穿透
  useEffect(() => {
    if (!initializedRef.current) return
    window.electronAPI?.setMouseThrough(settings.mouseThrough)
  }, [settings.mouseThrough])

  // 任务栏显示模式
  useEffect(() => {
    if (!initializedRef.current) return
    window.electronAPI?.setTaskbarMode(settings.taskbarMode)
  }, [settings.taskbarMode])

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings(prev => ({ ...prev, ...patch }))
  }, [])

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS)
  }, [])

  const addAccount = useCallback((label: string, apiKey: string, sessionToken = '', provider = 'deepseek') => {
    const account: AccountConfig = { id: generateId(), label, provider: provider as any, apiKey, sessionToken }
    setSettings(prev => ({
      ...prev,
      accounts: [...prev.accounts, account],
      activeAccountId: prev.activeAccountId ?? account.id,
      accountOrder: [...(prev.accountOrder || []), account.id],
    }))
    return account
  }, [])

  const removeAccount = useCallback((id: string) => {
    setSettings(prev => {
      const accounts = prev.accounts.filter(a => a.id !== id)
      const activeAccountId = prev.activeAccountId === id
        ? (accounts[0]?.id ?? null) : prev.activeAccountId
      return {
        ...prev, accounts, activeAccountId,
        accountOrder: (prev.accountOrder || []).filter(i => i !== id),
      }
    })
  }, [])

  const updateAccount = useCallback((id: string, patch: Partial<AccountConfig>) => {
    setSettings(prev => ({
      ...prev,
      accounts: prev.accounts.map(a => a.id === id ? { ...a, ...patch } : a),
    }))
  }, [])

  const saveToApp = useCallback(async (): Promise<boolean> => {
    return window.electronAPI?.writeSettings(settingsRef.current) ?? false
  }, [])

  const exportToFile = useCallback(async (): Promise<boolean> => {
    return window.electronAPI?.saveSettingsToFile(settingsRef.current) ?? false
  }, [])

  const loadFromFile = useCallback(async (): Promise<boolean> => {
    const data = await window.electronAPI?.readSettings()
    if (!data) return false
    setSettings(migrate(data))
    return true
  }, [])

  const togglePin = useCallback((id: string) => {
    setSettings(prev => {
      const ids = prev.pinnedAccountIds || []
      if (ids.includes(id)) {
        return { ...prev, pinnedAccountIds: ids.filter(i => i !== id) }
      }
      return { ...prev, pinnedAccountIds: [...ids, id] }
    })
  }, [])

  const isPinned = useCallback((id: string): boolean => {
    return (settingsRef.current.pinnedAccountIds || []).includes(id)
  }, [])

  const reorderAccounts = useCallback((ids: string[]) => {
    setSettings(prev => ({ ...prev, accountOrder: ids }))
  }, [])

  const toggleTaskbarPinned = useCallback(() => {
    setSettings(prev => ({ ...prev, taskbarPinned: !prev.taskbarPinned }))
  }, [])

  const toggleMouseThrough = useCallback(() => {
    setSettings(prev => ({ ...prev, mouseThrough: !prev.mouseThrough }))
  }, [])

  const toggleTaskbarMode = useCallback(() => {
    setSettings(prev => ({ ...prev, taskbarMode: !prev.taskbarMode }))
  }, [])

  return (
    <SettingsContext.Provider value={{
      settings, updateSettings, resetSettings,
      addAccount, removeAccount, updateAccount,
      saveToApp, exportToFile, loadFromFile,
      togglePin, isPinned, reorderAccounts,
      toggleTaskbarPinned, toggleMouseThrough, toggleTaskbarMode,
    }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  return useContext(SettingsContext)
}

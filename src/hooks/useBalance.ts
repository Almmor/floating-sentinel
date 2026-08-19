import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import type { BalanceResult, AccountBalance } from '@/types'
import { useSettings } from '@/context/SettingsContext'

const MAX_RETRIES = 1
const BASE_DELAY_MS = 1000
const MIN_REFRESH_INTERVAL_MS = 3000

const COST_STORAGE_KEY = 'api-monitor-cost'

interface PersistedCost {
  cumulativeByAccount: Record<string, number>
}

function loadCumulativeSpent(): Record<string, number> {
  try {
    const raw = localStorage.getItem(COST_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedCost
      return parsed.cumulativeByAccount ?? {}
    }
  } catch {}
  return {}
}

function saveCumulativeSpent(map: Record<string, number>) {
  try {
    localStorage.setItem(COST_STORAGE_KEY, JSON.stringify({ cumulativeByAccount: map }))
  } catch {}
}

function sumValues(map: Record<string, number>): number {
  return Object.values(map).reduce((s, v) => s + (v || 0), 0)
}

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export function useBalance() {
  const { settings } = useSettings()
  const [accountBalances, setAccountBalances] = useState<AccountBalance[]>([])
  const [globalLoading, setGlobalLoading] = useState(false)
  const abortRef = useRef(false)
  const inFlightRef = useRef(false)
  const lastFetchRef = useRef(0)

  const [historicalSpent] = useState<Record<string, number>>(() => loadCumulativeSpent())
  const [sessionSpent, setSessionSpent] = useState<Record<string, number>>({})
  const prevBalanceRef = useRef<Record<string, number>>({})

  const cumulativeSpent = useMemo(() => {
    const merged = { ...historicalSpent }
    for (const [id, v] of Object.entries(sessionSpent)) {
      merged[id] = (merged[id] || 0) + v
    }
    return merged
  }, [historicalSpent, sessionSpent])

  useEffect(() => {
    saveCumulativeSpent(cumulativeSpent)
  }, [cumulativeSpent])

  const upsert = useCallback((next: AccountBalance) => {
    setAccountBalances(prev => {
      const filtered = prev.filter(b => b.accountId !== next.accountId)
      return [...filtered, next]
    })
  }, [])

  const fetchOne = useCallback(async (provider: string, apiKey: string): Promise<BalanceResult> => {
    let lastError: string | null = null
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (abortRef.current) break
      try {
        if (!window.electronAPI) {
          return { error: true, message: 'Electron API 未就绪' }
        }
        const result: BalanceResult = await window.electronAPI.fetchBalance(provider, apiKey.trim())
        if ('error' in result) {
          if (result.status === 401) {
            return { error: true, status: 401, message: 'API Key 无效，请检查' }
          }
          if (result.status === 429) {
            return { error: true, status: 429, message: '请求太频繁，请稍后再试' }
          }
          lastError = result.message
          if (attempt < MAX_RETRIES) {
            await delay(BASE_DELAY_MS * Math.pow(2, attempt))
            continue
          }
          return { error: true, message: result.message }
        }
        return result
      } catch (e: any) {
        lastError = e.message || '请求失败'
        if (attempt < MAX_RETRIES) {
          await delay(BASE_DELAY_MS * Math.pow(2, attempt))
          continue
        }
      }
    }
    return { error: true, message: lastError || '请求失败' }
  }, [])

  const fetchAll = useCallback(async () => {
    const accounts = settings.accounts
    if (accounts.length === 0) return
    const now = Date.now()
    if (inFlightRef.current || now - lastFetchRef.current < MIN_REFRESH_INTERVAL_MS) return
    inFlightRef.current = true
    lastFetchRef.current = now
    abortRef.current = false
    setGlobalLoading(true)

    try {
      await Promise.all(
        accounts.map(async (acct) => {
          const base = {
            accountId: acct.id,
            accountLabel: acct.label,
            provider: acct.provider || 'deepseek',
          }
          if (!acct.apiKey.trim()) {
            upsert({ ...base, data: null, isAvailable: false, loading: false, error: '请设置 API Key', lastUpdated: null } as AccountBalance)
            return
          }
          upsert({ ...base, data: null, isAvailable: false, loading: true, error: null, lastUpdated: null } as AccountBalance)
          const result = await fetchOne(acct.provider || 'deepseek', acct.apiKey)
          if (abortRef.current) return
          if ('error' in result) {
            upsert({ ...base, data: null, isAvailable: false, loading: false, error: result.message, lastUpdated: null } as AccountBalance)
          } else {
            const total = (result.balance_infos || []).reduce(
              (s, b) => s + (parseFloat(b.total_balance) || 0), 0
            )
            const prevBalance = prevBalanceRef.current[acct.id]
            if (prevBalance === undefined) {
              setSessionSpent(prev => ({ ...prev, [acct.id]: prev[acct.id] || 0 }))
            } else if (total < prevBalance) {
              setSessionSpent(prev => ({
                ...prev,
                [acct.id]: (prev[acct.id] || 0) + (prevBalance - total),
              }))
            }
            prevBalanceRef.current[acct.id] = total
            upsert({
              ...base,
              data: result.balance_infos,
              isAvailable: result.is_available,
              loading: false,
              error: null,
              lastUpdated: new Date(),
            } as AccountBalance)
          }
        })
      )
      if (!abortRef.current) {
        setGlobalLoading(false)
      }
    } finally {
      inFlightRef.current = false
    }
  }, [settings.accounts, fetchOne, upsert])

  const cancel = useCallback(() => {
    abortRef.current = true
    setGlobalLoading(false)
  }, [])

  const allData = accountBalances.flatMap(b => b.data || [])
  const anyLoading = globalLoading || accountBalances.some(b => b.loading)
  const firstError = accountBalances.find(b => b.error)?.error || null
  const latestUpdate = accountBalances
    .map(b => b.lastUpdated)
    .filter(Boolean)
    .sort((a, b) => Number(b) - Number(a))[0] || null

  return {
    accountBalances,
    data: allData,
    isAvailable: allData.length > 0,
    loading: anyLoading,
    error: firstError,
    lastUpdated: latestUpdate,
    fetchBalance: fetchAll,
    cancel,
    sessionSpent,
    sessionTotalSpent: sumValues(sessionSpent),
    cumulativeSpent,
    cumulativeTotalSpent: sumValues(cumulativeSpent),
  }
}

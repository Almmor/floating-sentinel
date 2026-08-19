import { Loader2, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react'

interface StatusIndicatorProps {
  loading: boolean
  error: string | null
  lastUpdated: Date | null
  onRefresh: () => void
  viewMode: string
}

export function StatusIndicator({ loading, error, lastUpdated, onRefresh, viewMode }: StatusIndicatorProps) {
  const isMinimal = viewMode === 'minimal'

  const formatTime = (date: Date) => {
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const seconds = Math.floor(diff / 1000)
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  if (isMinimal) {
    return (
      <div className="flex items-center justify-end gap-1 px-1">
        {loading && <Loader2 className="w-2.5 h-2.5 animate-spin text-[rgb(var(--accent))]" />}
        {error && <AlertCircle className="w-2.5 h-2.5 text-red-500" />}
        {lastUpdated && !loading && !error && (
          <span className="text-[9px] text-[rgb(var(--text-tertiary))]">
            {formatTime(lastUpdated)}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between text-[11px]">
      <div className="flex items-center gap-1.5">
        {loading ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin text-[rgb(var(--accent))]" />
            <span className="text-[rgb(var(--text-tertiary))]">刷新中...</span>
          </>
        ) : error ? (
          <>
            <AlertCircle className="w-3 h-3 text-red-500" />
            <span className="text-red-500">{error}</span>
          </>
        ) : lastUpdated ? (
          <>
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            <span className="text-[rgb(var(--text-tertiary))]">
              更新于 {formatTime(lastUpdated)}
            </span>
          </>
        ) : null}
      </div>
      {!loading && (
        <button
          onClick={onRefresh}
          className="flex items-center gap-1 text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--accent))] transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          <span>刷新</span>
        </button>
      )}
    </div>
  )
}

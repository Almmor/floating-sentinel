import { motion } from 'framer-motion'
import type { UsageSummary } from '@/types'
import { TrendingUp, Coins } from 'lucide-react'

interface UsageCardProps {
  summary: UsageSummary
  loading: boolean
  index: number
  viewMode: string
}

export function UsageCard({ summary, loading, index, viewMode }: UsageCardProps) {
  const isMinimal = viewMode === 'minimal'

  if (isMinimal) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: index * 0.02 }}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded-md
          bg-[rgb(var(--surface-overlay)/0.3)]
          border border-[rgb(var(--border-subtle)/0.06]"
      >
        <TrendingUp className="w-2.5 h-2.5 text-violet-500" />
        <span className="text-[9px] text-[rgb(var(--text-secondary))]">
          用量 {summary.totalTokens.toLocaleString()} tokens
        </span>
        <span className="text-[9px] text-[rgb(var(--text-tertiary))]">
          ¥{summary.totalCost.toFixed(2)}
        </span>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      className="glass-card p-4"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-violet-500/10 flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-violet-500" />
          </div>
          <div>
            <div className="text-sm font-medium text-[rgb(var(--text-primary))]">运行用量统计</div>
            <div className="text-[10px] text-[rgb(var(--text-tertiary))]">Token 消耗与费用</div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-[rgb(var(--surface)/0.5)] border border-[rgb(var(--border-subtle)/0.04] p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <Coins className="w-3 h-3 text-violet-500" />
            <span className="text-[10px] text-[rgb(var(--text-tertiary))]">Total Tokens</span>
          </div>
          <div className="text-xl font-bold" style={{ color: `rgb(var(--accent))` }}>
            {loading ? (
              <span className="skeleton inline-block w-20 h-6" />
            ) : (
              summary.totalTokens.toLocaleString()
            )}
          </div>
        </div>
        <div className="rounded-xl bg-[rgb(var(--surface)/0.5)] border border-[rgb(var(--border-subtle)/0.04] p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <span className="text-[10px] text-[rgb(var(--text-tertiary))]">¥</span>
            <span className="text-[10px] text-[rgb(var(--text-tertiary))]">Total Cost</span>
          </div>
          <div className="text-xl font-bold" style={{ color: `rgb(var(--accent))` }}>
            {loading ? (
              <span className="skeleton inline-block w-16 h-6" />
            ) : (
              `¥${summary.totalCost.toFixed(2)}`
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

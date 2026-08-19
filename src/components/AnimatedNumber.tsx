import { useEffect, useRef } from 'react'

interface AnimatedNumberProps {
  value: number
  prefix?: string
  suffix?: string
  decimals?: number
}

export function AnimatedNumber({ value, prefix = '', suffix = '', decimals = 2 }: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const el = ref.current
    const start = parseFloat(el.dataset.value || '0')
    const end = value
    const duration = 600
    const startTime = performance.now()

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime
      const progress = Math.min(elapsed / duration, 1)
      const easeOut = 1 - Math.pow(1 - progress, 3)
      const current = start + (end - start) * easeOut
      el.textContent = prefix + current.toFixed(decimals) + suffix
      el.dataset.value = String(end)

      if (progress < 1) {
        requestAnimationFrame(animate)
      }
    }

    requestAnimationFrame(animate)
  }, [value, prefix, suffix, decimals])

  return (
    <span ref={ref} data-value={value}>
      {prefix}{value.toFixed(decimals)}{suffix}
    </span>
  )
}

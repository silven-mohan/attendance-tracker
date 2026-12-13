// SPDX-License-Identifier: MIT

import { memo, useEffect, useRef, useState } from 'react'

export function useCountUp(target, ms = 650) {
  const [v, setV] = useState(target ?? 0)
  const from = useRef(target ?? 0)
  useEffect(() => {
    if (target == null) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setV(target)
      from.current = target
      return
    }
    const t0 = performance.now()
    const a = from.current
    let raf
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms)
      const val = a + (target - a) * (1 - Math.pow(1 - t, 3))
      setV(val)
      from.current = val
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

export const CountUp = memo(function CountUp({ value, decimals = 0, suffix = '', fallback = '–' }) {
  const v = useCountUp(value)
  if (value == null) return fallback
  return `${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffix}`
})

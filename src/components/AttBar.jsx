// SPDX-License-Identifier: MIT

import { useEffect, useState } from 'react'

export function AttBar({ pct = 0, target = 75, color = 'var(--acc)', size = 'md', delay = 0, subjectName = '' }) {
  const [mounted, setMounted] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
  useEffect(() => {
    if (mounted) return undefined
    const id = window.requestAnimationFrame(() => setMounted(true))
    return () => window.cancelAnimationFrame(id)
  }, [mounted])

  const val = Math.max(0, Math.min(100, Number(pct) || 0))
  const tgt = Math.max(1, Math.min(100, Number(target) || 75))
  const isLit = val >= tgt
  const basePct = Math.min(val, tgt)
  const surplusPct = Math.max(0, val - tgt)
  const shortfallPct = Math.max(0, tgt - val)
  const scaleBase = mounted ? (basePct / 100).toFixed(4) : '0'
  const scaleSurplus = mounted ? '1' : '0'
  const ariaLabel = subjectName
    ? `${subjectName}: ${val.toFixed(1)}% (minimum ${Math.round(tgt)}%)`
    : `Attendance ${val.toFixed(1)}% (minimum ${Math.round(tgt)}%)`

  return (
    <div
      className={`att-bar att-bar-${size}`}
      role="progressbar"
      aria-valuenow={Math.round(val)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      style={{ '--sub-c': color, '--stagger': `${delay}ms` }}
    >
      <div className="att-vial">
        <div className="att-ticks" aria-hidden="true" />
        <div className="att-fill" style={{ transform: `scaleX(${scaleBase})` }}>
          <span className="att-shimmer fx-loop" aria-hidden="true" />
        </div>
        {surplusPct > 0.2 && (
          <div
            className="att-surplus"
            style={{ left: `${tgt}%`, width: `${surplusPct}%`, transform: `scaleX(${scaleSurplus})` }}
            aria-hidden="true"
          />
        )}
        {shortfallPct > 0.2 && (
          <div className="att-shortfall" style={{ left: `${val}%`, width: `${shortfallPct}%` }} aria-hidden="true" />
        )}
        <span
          className={`att-bead ${isLit ? 'is-lit' : 'is-low'}`}
          style={{ left: `${mounted ? val : 0}%` }}
          aria-hidden="true"
        />
      </div>
      <div className={`att-flag ${isLit ? 'is-lit' : ''}`} style={{ left: `${tgt}%` }} aria-hidden="true">
        <span className="att-notch" />
        <span className="att-tri" />
        <span className="att-flag-lbl mono">{Math.round(tgt)}</span>
      </div>
    </div>
  )
}

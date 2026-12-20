// SPDX-License-Identifier: MIT

import { useEffect, useRef, useState } from 'react'
import { pct } from '../constants'
import { useInViewPause } from '../hooks/useMediaQuery'
import { CountUp } from './CountUp'

export default function LightDial({ p, t, R, C, isSim, realP, displayPct, statusTone, summary }) {
  const dialRef = useInViewPause()
  const [phase, setPhase] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'settled'
      : 'init'
  )
  const prevPRef = useRef(p)
  const [rippleKey, setRippleKey] = useState(0)

  useEffect(() => {
    if (phase !== 'init') return undefined
    const id = window.requestAnimationFrame(() => setPhase('entering'))
    const timer = window.setTimeout(() => setPhase('settled'), 950)
    return () => {
      window.cancelAnimationFrame(id)
      window.clearTimeout(timer)
    }
  }, [phase])

  useEffect(() => {
    if (prevPRef.current < t && p >= t && phase === 'settled') {
      setRippleKey((k) => k + 1)
    }
    prevPRef.current = p
  }, [p, t, phase])

  const clampedP = Math.max(0, Math.min(100, p))
  const clampedReal = Math.max(0, Math.min(100, realP))
  const clampedT = Math.max(1, Math.min(100, t))
  const angleDeg = phase === 'init' ? 0 : clampedP * 3.6
  const targetDeg = clampedT * 3.6
  const dialState =
    statusTone === 'bad' ? 'unreachable' : clampedP < clampedT ? 'low' : statusTone === 'warn' ? 'caution' : 'safe'
  const dialVars = { '--p': `${angleDeg.toFixed(2)}deg`, '--t-deg': `${targetDeg.toFixed(2)}deg` }

  const safeStartLen = (C * (100 - clampedT)) / 100
  const simMin = Math.min(clampedReal, clampedP)
  const simMax = Math.max(clampedReal, clampedP)
  const simDeltaLen = (C * (simMax - simMin)) / 100
  const simExtend = clampedP >= clampedReal

  const centerSub =
    summary.cond === 0 && !isSim
      ? 'no logs yet'
      : summary.need > summary.remaining || (!isSim && summary.unreachable.length > 0)
        ? 'unreachable'
        : !isSim && summary.below.length > 0
          ? `${summary.below.length} subject${summary.below.length > 1 ? 's' : ''} low`
          : summary.safeSpare > 0
            ? `can miss ${summary.safeSpare}`
            : summary.need === 0
              ? 'on target'
              : `attend ${summary.need} more`

  return (
    <div
      ref={dialRef}
      className={`ring-wrap dial-phase-${phase}`}
      data-state={dialState}
      style={dialVars}
      role="img"
      aria-label={`Overall attendance ${pct(displayPct)}, target ${clampedT}%`}
    >
      <div className="dial-stage">
        <div className="dial-bezel-ring" aria-hidden="true" />
        <div className="dial-conic-arc" style={dialVars} aria-hidden="true">
          <div className="dial-shimmer fx-loop" />
        </div>
        <div className="dial-comet-arm" style={dialVars} aria-hidden="true">
          <span className="dial-comet" />
        </div>

        <div className="dial-target-marker" style={dialVars} aria-hidden="true">
          <span className="dial-target-flag mono">{Math.round(clampedT)}%</span>
          {rippleKey > 0 && <span key={rippleKey} className="dial-ripple" />}
        </div>

        <svg viewBox="0 0 200 200" width="240" height="240" className="dial-svg" aria-hidden="true">
          <defs>
            <filter id="dial-groove-shadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="1.8" floodColor="#000000" floodOpacity="0.45" />
            </filter>
            <pattern
              id="dial-hatch-good"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="6" height="6" fill="var(--good)" fillOpacity="0.16" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--good)" strokeWidth="2.4" strokeOpacity="0.78" />
            </pattern>
            <pattern
              id="dial-hatch-bad"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="6" height="6" fill="var(--bad)" fillOpacity="0.16" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--bad)" strokeWidth="2.4" strokeOpacity="0.78" />
            </pattern>
          </defs>

          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0
            const inSafe = (i / 60) * 100 >= clampedT
            return (
              <line
                key={i}
                x1="100"
                y1="4"
                x2="100"
                y2={major ? '12' : '8.5'}
                className={`dial-tick ${major ? 'is-major' : ''} ${inSafe ? 'is-safe' : ''}`}
                transform={`rotate(${i * 6} 100 100)`}
              />
            )
          })}

          <circle cx="100" cy="100" r={R} className="trk" filter="url(#dial-groove-shadow)" />
          <circle
            cx="100"
            cy="100"
            r={R}
            className="dial-safe-zone"
            style={{ strokeDasharray: `${safeStartLen} ${C}` }}
            transform={`rotate(${-90 + targetDeg} 100 100)`}
          />

          {isSim && simDeltaLen > 0.5 && (
            <circle
              cx="100"
              cy="100"
              r={R}
              className="dial-sim-wedge"
              stroke={simExtend ? 'url(#dial-hatch-good)' : 'url(#dial-hatch-bad)'}
              style={{ strokeDasharray: `${simDeltaLen} ${C}` }}
              transform={`rotate(${-90 + simMin * 3.6} 100 100)`}
            />
          )}

          <circle
            cx="100"
            cy="100"
            r={R}
            className="arc dial-svg-fallback"
            style={{
              strokeDasharray: `${(C * (phase === 'init' ? 0 : clampedP)) / 100} ${C}`,
              stroke:
                dialState === 'low'
                  ? 'var(--bad)'
                  : dialState === 'caution'
                    ? 'var(--warn)'
                    : 'var(--light-color, var(--acc))',
            }}
            transform="rotate(-90 100 100)"
          />

          <line x1="100" y1="14" x2="100" y2="30" className="tick" transform={`rotate(${targetDeg} 100 100)`} />

          <circle cx="100" cy="100" r="57" className="dial-center-disc" />
          <text x="100" y="102" textAnchor="middle" className="big-n">
            <CountUp value={displayPct} decimals={1} suffix="%" />
          </text>
          <text x="100" y="123" textAnchor="middle" className="sm">
            {centerSub}
          </text>
        </svg>
      </div>
    </div>
  )
}

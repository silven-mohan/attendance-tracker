// SPDX-License-Identifier: MIT

import { useId } from 'react'

export function Sparkline({ pts, target, color }) {
  const gradId = useId()
  if (!pts || pts.length < 2) return null
  const w = 120
  const h = 30
  const points = pts.map((v, i) => ({
    x: (i / (pts.length - 1)) * w,
    y: h - (Math.max(0, Math.min(100, v)) / 100) * (h - 6) - 3,
  }))
  const coords = points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
  const areaCoords = `0,${h} ${coords} ${w},${h}`
  const last = points[points.length - 1]
  const ty = h - (Math.max(0, Math.min(100, target)) / 100) * (h - 6) - 3
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width="100%" height="30" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaCoords} fill={`url(#${gradId})`} />
      <line x1="0" y1={ty} x2={w} y2={ty} stroke="var(--line-strong)" strokeDasharray="3 3" strokeWidth="1" />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
      <circle cx={last.x} cy={last.y} r="4.5" fill={color} opacity="0.28" />
      <circle cx={last.x} cy={last.y} r="2.2" fill="#ffffff" stroke={color} strokeWidth="1.2" />
    </svg>
  )
}

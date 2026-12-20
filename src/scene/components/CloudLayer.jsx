// SPDX-License-Identifier: MIT

import { useMemo } from 'react'

// Sculpted SVG cloud silhouettes lit by the single directional light source.
const CLOUD_SHAPES = [
  'M 18 52 C 6 52 0 43 4 33 C 7 25 16 22 24 24 C 29 12 42 5 57 7 C 70 8 81 17 85 28 C 96 27 107 34 108 44 C 109 51 101 54 92 54 L 18 54 Z',
  'M 14 50 C 4 50 0 41 6 33 C 11 26 21 25 28 28 C 33 17 45 11 58 14 C 68 16 76 23 79 31 C 88 29 97 34 99 42 C 100 49 93 52 84 52 L 14 52 Z',
  'M 12 46 C 3 45 0 38 5 31 C 10 25 22 24 31 27 C 39 18 55 15 69 20 C 78 23 84 29 86 35 C 94 35 102 39 102 45 C 102 49 95 50 86 50 L 12 50 Z',
]

function buildSeasonClouds(season) {
  const configs = {
    summer: [
      { id: 's1', shape: 0, x: 9, y: 13, w: 235, op: 0.66, dur: 112, delay: -18, para: 0.26 },
      { id: 's2', shape: 1, x: 52, y: 20, w: 290, op: 0.54, dur: 136, delay: -48, para: 0.44 },
      { id: 's3', shape: 2, x: 74, y: 10, w: 195, op: 0.46, dur: 122, delay: -30, para: 0.22 },
    ],
    monsoon: [
      { id: 'm1', shape: 0, x: 4, y: 8, w: 380, op: 0.86, dur: 58, delay: -8, para: 0.3 },
      { id: 'm2', shape: 1, x: 34, y: 15, w: 420, op: 0.82, dur: 72, delay: -34, para: 0.46 },
      { id: 'm3', shape: 0, x: 66, y: 10, w: 360, op: 0.84, dur: 66, delay: -21, para: 0.36 },
      { id: 'm4', shape: 2, x: 18, y: 23, w: 340, op: 0.68, dur: 86, delay: -50, para: 0.55 },
    ],
    autumn: [
      { id: 'a1', shape: 2, x: 14, y: 13, w: 250, op: 0.62, dur: 70, delay: -16, para: 0.26 },
      { id: 'a2', shape: 1, x: 60, y: 19, w: 270, op: 0.54, dur: 88, delay: -44, para: 0.38 },
    ],
    winter: [
      { id: 'w1', shape: 2, x: 16, y: 15, w: 240, op: 0.44, dur: 92, delay: -20, para: 0.22 },
      { id: 'w2', shape: 2, x: 64, y: 21, w: 210, op: 0.38, dur: 108, delay: -58, para: 0.32 },
    ],
  }
  return configs[season] || configs.winter
}

export default function CloudLayer({ season, skyClock, palette, opacity = 1, layerId = 'curr' }) {
  const clouds = useMemo(() => (season === 'monsoon' ? [] : buildSeasonClouds(season)), [season])
  const { lightPos, isNight } = skyClock

  // Angle cloud highlight vector toward the active celestial light source
  const lx = lightPos.x < 0.38 ? '15%' : lightPos.x > 0.62 ? '85%' : '50%'
  const ly = lightPos.y < 0.42 ? '0%' : '25%'
  const nightScale = isNight && season !== 'monsoon' ? 0.52 : 1
  const gradId = `cloud-grad-${season}-${layerId}`

  return (
    <div className="cloud-layer" style={{ opacity }}>
      <svg className="cloud-defs" width="0" height="0" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1={lx} y1={ly} x2="50%" y2="100%">
            <stop offset="0%" stopColor={palette.cloudLit} stopOpacity="0.96" />
            <stop offset="52%" stopColor={palette.cloudLit} stopOpacity="0.72" />
            <stop offset="100%" stopColor={palette.cloudShadow} stopOpacity="0.88" />
          </linearGradient>
        </defs>
      </svg>

      {clouds.map((c) => (
        <div
          key={c.id}
          className="cloud-track"
          style={{
            top: `${c.y}%`,
            left: `${c.x}%`,
            width: `${c.w}px`,
            opacity: +(c.op * nightScale).toFixed(3),
            '--cloud-para': c.para,
          }}
        >
          <svg
            className="cloud-svg fx-loop"
            viewBox="0 0 112 58"
            style={{
              animationDuration: `${c.dur}s`,
              animationDelay: `${c.delay}s`,
            }}
          >
            <path d={CLOUD_SHAPES[c.shape]} fill={`url(#${gradId})`} />
          </svg>
        </div>
      ))}

      {/* Far horizon atmospheric mist band */}
      <div
        className="horizon-mist fx-loop"
        style={{
          background: `radial-gradient(ellipse 95% 100% at 50% 65%, ${palette.fog}, transparent 74%)`,
        }}
      />
    </div>
  )
}

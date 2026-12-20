// SPDX-License-Identifier: MIT

import { useMemo } from 'react'

function seededStars(count, seed = 9187) {
  let a = seed >>> 0
  const rand = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const stars = []
  for (let i = 0; i < count; i++) {
    stars.push({
      x: +(rand() * 100).toFixed(2),
      y: +(rand() * 64).toFixed(2),
      r: +(0.45 + rand() * 1.35).toFixed(2),
      o: +(0.3 + rand() * 0.7).toFixed(2),
      warm: rand() > 0.62,
      twinkle: rand() > 0.52,
    })
  }
  return stars
}

export default function Celestials({ season, skyClock }) {
  const { moonPos, starAlpha } = skyClock
  // Dense starfield on summer & winter nights (144 stars), 72 on autumn
  const allStars = useMemo(() => seededStars(144, 9187), [])
  const stars = season === 'summer' || season === 'winter' ? allStars : allStars.slice(0, 72)

  // Monsoon overcast hides stars & moon at night so lightning is the sole light
  const effectiveStarAlpha = +(starAlpha * (season === 'monsoon' ? 0 : 1)).toFixed(3)

  const moonOpacity =
    season === 'monsoon'
      ? 0
      : moonPos.visible
        ? +Math.min(1, Math.max(0, (moonPos.altitude + 0.08) / 0.18) * 0.96).toFixed(3)
        : 0

  const isSummer = season === 'summer'
  const isWinter = season === 'winter'
  const moonGradId = isSummer ? 'moon-body-warm' : 'moon-body-cool'

  return (
    <div className="celestials-layer">
      {effectiveStarAlpha > 0.01 && (
        <svg
          className="starfield"
          viewBox="0 0 100 64"
          preserveAspectRatio="xMidYMid slice"
          style={{ opacity: effectiveStarAlpha }}
        >
          {stars.map((s, idx) => (
            <circle
              key={idx}
              cx={s.x}
              cy={s.y}
              r={s.r * 0.135}
              fill={s.warm ? '#fde68a' : '#e0f2fe'}
              opacity={s.o}
              className={s.twinkle ? 'star-twinkle fx-loop' : undefined}
              style={s.twinkle ? { animationDelay: `${(idx % 9) * 0.55}s` } : undefined}
            />
          ))}
        </svg>
      )}

      {moonOpacity > 0.01 && (
        <div
          className={`celestial-moon ${isSummer ? 'summer-moon-warm' : ''}`}
          style={{
            left: `${(moonPos.x * 100).toFixed(2)}%`,
            top: `${(moonPos.y * 100).toFixed(2)}%`,
            opacity: moonOpacity,
            transform: 'translate3d(calc(-50% + var(--px) * 0.15), calc(-50% + var(--py) * 0.12), 0)',
          }}
        >
          <div className="moon-halo" />
          <svg className="moon-svg" viewBox="0 0 64 64">
            <defs>
              <radialGradient id="moon-body-cool" cx="34%" cy="32%" r="72%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="58%" stopColor="#e2effa" />
                <stop offset="100%" stopColor="#94b8db" />
              </radialGradient>
              <radialGradient id="moon-body-warm" cx="34%" cy="32%" r="74%">
                <stop offset="0%" stopColor="#fffef2" />
                <stop offset="54%" stopColor="#fde68a" />
                <stop offset="100%" stopColor="#d49b3b" />
              </radialGradient>
              <mask id="winter-crescent-mask">
                <rect width="64" height="64" fill="black" />
                <circle cx="32" cy="32" r="24" fill="white" />
                <circle cx="42" cy="25" r="20" fill="black" />
              </mask>
            </defs>

            {isWinter ? (
              <>
                {/* Faint earthshine on shadowed lunar side + luminous silver crescent */}
                <circle cx="32" cy="32" r="24" fill="rgba(147, 197, 253, 0.09)" />
                <circle cx="32" cy="32" r="24" fill="url(#moon-body-cool)" mask="url(#winter-crescent-mask)" />
              </>
            ) : (
              <>
                <circle cx="32" cy="32" r="24" fill={`url(#${moonGradId})`} />
                <circle
                  cx="24"
                  cy="25"
                  r="4.5"
                  fill={isSummer ? 'rgba(161, 98, 7, 0.20)' : 'rgba(110, 145, 185, 0.24)'}
                />
                <circle
                  cx="39"
                  cy="36"
                  r="6"
                  fill={isSummer ? 'rgba(161, 98, 7, 0.17)' : 'rgba(110, 145, 185, 0.20)'}
                />
                <circle
                  cx="28"
                  cy="42"
                  r="3"
                  fill={isSummer ? 'rgba(161, 98, 7, 0.16)' : 'rgba(110, 145, 185, 0.18)'}
                />
              </>
            )}
          </svg>
        </div>
      )}
    </div>
  )
}

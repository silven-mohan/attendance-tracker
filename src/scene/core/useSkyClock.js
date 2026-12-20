// SPDX-License-Identifier: MIT

import { useEffect, useState } from 'react'

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

export function parseTimeOverride(search = typeof window !== 'undefined' ? window.location.search : '') {
  if (!search) return null
  const params = new URLSearchParams(search)
  const raw = params.get('t')
  if (!raw) return null
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  const s = m[3] ? Number(m[3]) : 0
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59 || s < 0 || s > 59) {
    return null
  }
  return h * 60 + min + s / 60
}

export function getMinutesNow() {
  const override = parseTimeOverride()
  if (override !== null) return { minutes: override, isOverride: true }
  const d = new Date()
  return {
    minutes: d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60,
    isOverride: false,
  }
}

export function computeSkyState(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440
  const t = m / 1440

  // Sun travels east -> west between 05:30 (330m) and 18:45 (1125m)
  const sunRise = 330
  const sunSet = 1125
  const sunSpan = sunSet - sunRise
  const sunPhase = (m - sunRise) / sunSpan
  const sunElevation = sunPhase >= -0.08 && sunPhase <= 1.08 ? Math.sin(clamp(sunPhase, -0.08, 1.08) * Math.PI) : -1
  const sunPos = {
    x: clamp(0.1 + sunPhase * 0.8, 0.06, 0.94),
    y: 0.72 - sunElevation * 0.56,
    altitude: sunElevation,
    visible: sunElevation > -0.1,
  }

  // Moon travels east -> west between 18:15 (1095m) and 06:15 (375m)
  const moonRise = 1095
  const moonSpan = 720
  const moonElapsed = (m - moonRise + 1440) % 1440
  const moonPhase = moonElapsed / moonSpan
  const moonElevation = moonPhase <= 1.08 ? Math.sin(clamp(moonPhase, 0, 1.08) * Math.PI) : -1
  const moonPos = {
    x: clamp(0.14 + moonPhase * 0.72, 0.08, 0.92),
    y: 0.7 - moonElevation * 0.52,
    altitude: moonElevation,
    visible: moonElevation > -0.08 && moonPhase <= 1.08,
  }

  const isNight = m < 330 || m >= 1140

  // Single primary directional light source: stays on sun while above horizon,
  // blending smoothly to moon only once sun dips below the horizon (-0.10..0).
  const sunWeight = clamp((sunElevation + 0.1) / 0.1, 0, 1)
  const lightPos = {
    x: moonPos.x + (sunPos.x - moonPos.x) * sunWeight,
    y: clamp(moonPos.y + (sunPos.y - moonPos.y) * sunWeight, 0.12, 0.74),
  }

  // Smooth star visibility (0 during bright day, fades in during dusk/dawn, 1 at night)
  const starAlpha = clamp((-sunElevation + 0.08) / 0.3, 0, 1)

  return { t, minutes: m, sunPos, moonPos, lightPos, isNight, starAlpha }
}

export default function useSkyClock(fixedMinutes = null, subscribeResume = null) {
  const [state, setState] = useState(() => {
    if (fixedMinutes !== null && fixedMinutes !== undefined) {
      return computeSkyState(fixedMinutes)
    }
    return computeSkyState(getMinutesNow().minutes)
  })

  useEffect(() => {
    if (fixedMinutes !== null && fixedMinutes !== undefined) {
      setState(computeSkyState(fixedMinutes))
      return undefined
    }

    const sync = () => {
      const { minutes } = getMinutesNow()
      setState(computeSkyState(minutes))
    }

    sync()
    const { isOverride } = getMinutesNow()
    if (isOverride) return undefined

    const id = window.setInterval(sync, 20000)
    if (typeof subscribeResume === 'function') {
      const unsub = subscribeResume(sync)
      return () => {
        window.clearInterval(id)
        unsub?.()
      }
    }
    const onVis = () => {
      if (!document.hidden) sync()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [fixedMinutes, subscribeResume])

  return state
}

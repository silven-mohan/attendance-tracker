// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { iso, seasonFor, timeOfDay } from '../domain/calc'
import { TONE_CYCLE } from '../constants'
import { applySceneVars, isTouchDevice, resolveEffectsMode } from '../scene/core/effects'
import { computePalette } from '../scene/core/palettes'

export function usePreferences({ data, patch, appEl, user, showSetup, tab, year }) {
  const [localEffects, setLocalEffects] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem('att-effects') || 'auto' : 'auto'
    } catch {
      return 'auto'
    }
  })
  const [measuredLowPower, setMeasuredLowPower] = useState(false)

  // Cursor spotlight + normalized card tilt tracking across desktop pointer devices only
  useEffect(() => {
    if (isTouchDevice()) return undefined
    const move = (e) => {
      if (e.pointerType === 'touch') return
      const c = e.target?.closest?.('.card')
      if (!c) return
      const r = c.getBoundingClientRect()
      const lx = e.clientX - r.left
      const ly = e.clientY - r.top
      c.style.setProperty('--mx', `${lx}px`)
      c.style.setProperty('--my', `${ly}px`)
      c.style.setProperty('--mx-n', ((lx / Math.max(1, r.width)) * 2 - 1).toFixed(3))
      c.style.setProperty('--my-n', ((ly / Math.max(1, r.height)) * 2 - 1).toFixed(3))
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  const runTransition = useCallback((fn) => {
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(fn))
    } else {
      fn()
    }
  }, [])

  const prefSeason = data?.prefs?.season || 'auto'
  const season = prefSeason === 'auto' ? seasonFor(new Date()) : prefSeason
  const prefTone = data?.prefs?.tone || 'auto'
  const effectiveTone = prefTone === 'auto' ? (season === 'summer' ? 'light' : 'dark') : prefTone
  const prefEffects = data?.prefs?.effects || localEffects || 'auto'
  const effectsMode = resolveEffectsMode(prefEffects, measuredLowPower)
  const tod = timeOfDay(new Date())
  const todayMd = iso(new Date()).slice(5)

  useEffect(() => {
    if (!appEl) return
    appEl.setAttribute('data-low-power', effectsMode !== 'full' ? 'true' : 'false')
    if (effectsMode === 'off') {
      const now = new Date()
      const mins = now.getHours() * 60 + now.getMinutes()
      const pal = computePalette(season, mins, effectiveTone)
      applySceneVars(appEl, pal, { lightPos: { x: 0.52, y: 0.22 } })
    }
  }, [appEl, effectsMode, season, effectiveTone])

  useEffect(() => {
    const base = 'Attendance Tracker'
    if (!user) document.title = `${base} — Smart Class Schedule & Target Planner`
    else if (showSetup) document.title = `Academic Setup · ${base}`
    else if (tab === 'log') document.title = `Log Attendance · ${base}`
    else if (tab === 'reports') document.title = `Monthly Reports · ${base}`
    else document.title = `${year?.name ? `${year.name} · ` : ''}${base}`
  }, [user, showSetup, tab, year?.name])

  const onMeasuredLowPower = useCallback(() => setMeasuredLowPower(true), [])

  const setSeason = useCallback(
    (s) =>
      runTransition(() =>
        patch((d) => {
          ;(d.prefs ||= {}).season = s
          return d
        })
      ),
    [patch, runTransition]
  )

  const cycleTone = useCallback(() => {
    const next = TONE_CYCLE[(TONE_CYCLE.indexOf(prefTone) + 1) % TONE_CYCLE.length]
    runTransition(() =>
      patch((d) => {
        ;(d.prefs ||= {}).tone = next
        return d
      })
    )
  }, [patch, prefTone, runTransition])

  const setEffects = useCallback(
    (mode) => {
      setLocalEffects(mode)
      try {
        localStorage.setItem('att-effects', mode)
      } catch {}
      patch((d) => {
        ;(d.prefs ||= {}).effects = mode
        return d
      })
    },
    [patch]
  )

  return {
    prefSeason,
    season,
    prefTone,
    effectiveTone,
    effectsMode,
    tod,
    todayMd,
    onMeasuredLowPower,
    setSeason,
    cycleTone,
    setEffects,
  }
}

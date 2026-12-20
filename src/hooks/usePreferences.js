// SPDX-License-Identifier: MIT

import { useCallback, useEffect } from 'react'
import { flushSync } from 'react-dom'
import { iso, SEASONS, seasonFor, timeOfDay } from '../domain/calc'
import { TONE_CYCLE } from '../constants'
import { applySceneVars } from '../scene/core/effects'
import { computePalette } from '../scene/core/palettes'
import { useSceneRuntime } from '../scene/core/SceneRuntimeContext'

/**
 * rAF-batched spotlight + normalized card tilt tracking with WeakMap rect caching
 * (invalidated on resize/scroll), smooth lerp, and touch-safe guarding.
 */
export function useCardSpotlight(enabled) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return undefined

    const rectCache = new WeakMap()
    let activeCard = null
    let activeMagnet = null
    let targetX = 0
    let targetY = 0
    let targetNx = 0
    let targetNy = 0
    let curX = 0
    let curY = 0
    let curNx = 0
    let curNy = 0
    let rafId = 0

    const invalidateAll = () => {
      cacheGen++
    }
    let cacheGen = 0

    const getCachedRect = (el) => {
      const cached = rectCache.get(el)
      if (cached && cached.gen === cacheGen) return cached.rect
      const rect = el.getBoundingClientRect()
      rectCache.set(el, { rect, gen: cacheGen })
      return rect
    }

    const step = () => {
      rafId = 0
      if (!activeCard || !activeCard.isConnected) {
        activeCard = null
        return
      }
      const ease = 0.24
      curX += (targetX - curX) * ease
      curY += (targetY - curY) * ease
      curNx += (targetNx - curNx) * ease
      curNy += (targetNy - curNy) * ease

      activeCard.style.setProperty('--mx', `${curX.toFixed(1)}px`)
      activeCard.style.setProperty('--my', `${curY.toFixed(1)}px`)
      activeCard.style.setProperty('--mx-n', curNx.toFixed(3))
      activeCard.style.setProperty('--my-n', curNy.toFixed(3))

      const remaining =
        Math.abs(targetX - curX) +
        Math.abs(targetY - curY) +
        Math.abs(targetNx - curNx) * 40 +
        Math.abs(targetNy - curNy) * 40
      if (remaining > 0.35) {
        rafId = window.requestAnimationFrame(step)
      }
    }

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(step)
    }

    const resetCard = (card) => {
      if (!card) return
      card.style.setProperty('--mx-n', '0')
      card.style.setProperty('--my-n', '0')
    }

    const resetMagnet = (btn) => {
      if (!btn) return
      btn.style.setProperty('--mag-x', '0px')
      btn.style.setProperty('--mag-y', '0px')
    }

    const onMove = (e) => {
      if (e.pointerType === 'touch') return

      // Subtle magnetic pull on primary CTA buttons (fine-pointer desktops only)
      const magBtn = e.target?.closest?.('button.big, button.demo-launch-btn')
      if (magBtn && !magBtn.disabled) {
        const br = getCachedRect(magBtn)
        const mx = Math.max(-5, Math.min(5, ((e.clientX - (br.left + br.width / 2)) / Math.max(1, br.width)) * 10))
        const my = Math.max(-4, Math.min(4, ((e.clientY - (br.top + br.height / 2)) / Math.max(1, br.height)) * 8))
        magBtn.style.setProperty('--mag-x', `${mx.toFixed(1)}px`)
        magBtn.style.setProperty('--mag-y', `${my.toFixed(1)}px`)
        if (activeMagnet && activeMagnet !== magBtn) resetMagnet(activeMagnet)
        activeMagnet = magBtn
      } else if (activeMagnet) {
        resetMagnet(activeMagnet)
        activeMagnet = null
      }

      const card = e.target?.closest?.('.card')
      if (!card) {
        if (activeCard) {
          resetCard(activeCard)
          activeCard = null
        }
        return
      }
      const rect = getCachedRect(card)
      const lx = e.clientX - rect.left
      const ly = e.clientY - rect.top
      targetX = lx
      targetY = ly
      targetNx = Math.max(-1, Math.min(1, (lx / Math.max(1, rect.width)) * 2 - 1))
      targetNy = Math.max(-1, Math.min(1, (ly / Math.max(1, rect.height)) * 2 - 1))

      if (card !== activeCard) {
        if (activeCard) resetCard(activeCard)
        activeCard = card
        curX = targetX
        curY = targetY
        curNx = targetNx
        curNy = targetNy
      }
      schedule()
    }

    const onLeave = () => {
      if (activeCard) {
        resetCard(activeCard)
        activeCard = null
      }
      if (activeMagnet) {
        resetMagnet(activeMagnet)
        activeMagnet = null
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('resize', invalidateAll, { passive: true })
    window.addEventListener('scroll', invalidateAll, { passive: true })
    document.addEventListener('pointerleave', onLeave, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('resize', invalidateAll)
      window.removeEventListener('scroll', invalidateAll)
      document.removeEventListener('pointerleave', onLeave)
    }
  }, [enabled])
}

export function usePreferences({ data, patch, appEl, user, showSetup, tab, year }) {
  const runtime = useSceneRuntime()

  useCardSpotlight(!runtime.isTouch && !runtime.reducedMotion && runtime.tierConfig.dialTilt)

  const runTransition = useCallback((fn) => {
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(fn))
    } else {
      fn()
    }
  }, [])

  const queryParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const querySeason = queryParams?.get('season')
  const validQuerySeason = querySeason && SEASONS.includes(querySeason) ? querySeason : null
  const queryTone = queryParams?.get('tone')
  const validQueryTone = queryTone === 'light' || queryTone === 'dark' ? queryTone : null

  const prefSeason = data?.prefs?.season || 'auto'
  const season = prefSeason === 'auto' ? validQuerySeason || seasonFor(new Date()) : prefSeason
  const prefTone = data?.prefs?.tone || 'auto'
  const effectiveTone = prefTone === 'auto' ? validQueryTone || (season === 'summer' ? 'light' : 'dark') : prefTone
  const tod = timeOfDay(new Date())
  const todayMd = iso(new Date()).slice(5)
  const moodWeatherEnabled = data?.prefs?.moodWeather !== false

  // Only write off-mode static palette vars here; runtime data-* attrs are owned exclusively by SceneRuntimeProvider.
  useEffect(() => {
    if (!appEl || runtime.effectsMode !== 'off') return
    const now = new Date()
    const mins = now.getHours() * 60 + now.getMinutes()
    const pal = computePalette(season, mins, effectiveTone)
    applySceneVars(appEl, pal, { lightPos: { x: 0.52, y: 0.22 } })
    if (pal?.ground) {
      document.documentElement.style.setProperty('--ground', pal.ground)
      document.documentElement.style.backgroundColor = pal.ground
      document.body.style.backgroundColor = pal.ground
    }
  }, [appEl, runtime.effectsMode, season, effectiveTone])

  useEffect(() => {
    const base = 'Attendance Tracker'
    if (!user) document.title = `${base} — Smart Class Schedule & Target Planner`
    else if (showSetup) document.title = `Academic Setup · ${base}`
    else if (tab === 'log') document.title = `Log Attendance · ${base}`
    else if (tab === 'reports') document.title = `Monthly Reports · ${base}`
    else document.title = `${year?.name ? `${year.name} · ` : ''}${base}`
  }, [user, showSetup, tab, year?.name])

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
    const idx = TONE_CYCLE.indexOf(prefTone)
    let next = TONE_CYCLE[(idx + 1) % TONE_CYCLE.length]
    const resolved = next === 'auto' ? (season === 'summer' ? 'light' : 'dark') : next
    if (resolved === effectiveTone) {
      next = TONE_CYCLE[(idx + 2) % TONE_CYCLE.length]
    }
    runTransition(() =>
      patch((d) => {
        ;(d.prefs ||= {}).tone = next
        return d
      })
    )
  }, [effectiveTone, patch, prefTone, runTransition, season])

  const setMoodWeather = useCallback(
    (enabled) =>
      patch((d) => {
        ;(d.prefs ||= {}).moodWeather = Boolean(enabled)
        return d
      }),
    [patch]
  )

  return {
    prefSeason,
    season,
    prefTone,
    effectiveTone,
    effectsMode: runtime.effectsMode,
    tod,
    todayMd,
    moodWeatherEnabled,
    setSeason,
    cycleTone,
    setMoodWeather,
    runTransition,
  }
}

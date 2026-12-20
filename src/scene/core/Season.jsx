// SPDX-License-Identifier: MIT

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { applyMoodToPalette, blendPalettes, computePalette } from './palettes'
import { applySceneVars } from './effects'
import { useSceneRuntime } from './SceneRuntimeContext'
import useSkyClock from './useSkyClock'
import SkyGradient from '../components/SkyGradient'
import Celestials from '../components/Celestials'
import CloudLayer from '../components/CloudLayer'
import Ridges from '../components/Ridges'
import Particles from './SceneCanvas'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

function FestivalOverlay({ md }) {
  if (md === '01-26' || md === '08-15') {
    return <div className="festival-ribbon tricolor" />
  }
  if (md === '12-25') {
    return (
      <div className="festival-lights">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="fx-loop" style={{ '--i': i }} />
        ))}
      </div>
    )
  }
  return null
}

export default function Season({
  name,
  tod = 'day',
  todayMd = '',
  fixedMinutes = null,
  frost = true,
  effectsMode = 'auto',
  isLogin = false,
}) {
  const skyRef = useRef(null)
  const runtime = useSceneRuntime()
  const skyClock = useSkyClock(fixedMinutes, runtime.subscribeResume)

  // Read active UI tone ('light' | 'dark') & optional data-frost override from parent .app
  const [tone, setTone] = useState(() => (name === 'summer' ? 'light' : 'dark'))
  const [appFrost, setAppFrost] = useState(null)

  useIsomorphicLayoutEffect(() => {
    const appEl = skyRef.current?.closest('.app')
    if (!appEl) return undefined
    const syncAttrs = () => {
      const next = appEl.getAttribute('data-tone') || (name === 'summer' ? 'light' : 'dark')
      setTone(next)
      const fAttr = appEl.getAttribute('data-frost')
      setAppFrost(fAttr === null ? null : fAttr !== 'false')
    }
    syncAttrs()
    const mo = new MutationObserver(syncAttrs)
    mo.observe(appEl, { attributes: true, attributeFilter: ['data-tone', 'data-frost'] })
    return () => mo.disconnect()
  }, [name])

  const frostParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('frost') : null
  const effectiveFrost = frostParam === '0' ? false : appFrost !== null ? appFrost : Boolean(frost)

  const activeMood = runtime.moodEnabled ? runtime.mood : 'neutral'
  const targetPalette = useMemo(
    () => applyMoodToPalette(computePalette(name, skyClock.minutes, tone), activeMood, tone),
    [name, skyClock.minutes, tone, activeMood]
  )

  // Low-frequency JS palette interpolation between 20s clock ticks & mood weather shifts (smooth 2.2s transition)
  const [displayPalette, setDisplayPalette] = useState(targetPalette)
  const lastPaletteRef = useRef(targetPalette)
  const lastSeasonForPalRef = useRef(name)
  const lastToneForPalRef = useRef(tone)
  const lastMoodForPalRef = useRef(activeMood)

  useEffect(() => {
    // Season/tone switches snap displayPalette immediately and let the stacked layer crossfade handle the transition
    if (lastSeasonForPalRef.current !== name || lastToneForPalRef.current !== tone || runtime.reducedMotion) {
      lastSeasonForPalRef.current = name
      lastToneForPalRef.current = tone
      lastMoodForPalRef.current = activeMood
      lastPaletteRef.current = targetPalette
      setDisplayPalette(targetPalette)
      return undefined
    }
    const isMoodTransition = lastMoodForPalRef.current !== activeMood
    lastMoodForPalRef.current = activeMood
    const startPal = lastPaletteRef.current
    if (
      startPal.skyMid === targetPalette.skyMid &&
      startPal.ui.card === targetPalette.ui.card &&
      startPal.sceneLum === targetPalette.sceneLum
    ) {
      setDisplayPalette(targetPalette)
      return undefined
    }
    const STEPS = isMoodTransition ? 18 : 10
    const INTERVAL_MS = 120
    let step = 0
    const timer = window.setInterval(() => {
      step++
      const t = step / STEPS
      const blended = t >= 1 ? targetPalette : blendPalettes(startPal, targetPalette, t)
      lastPaletteRef.current = blended
      setDisplayPalette(blended)
      if (t >= 1) window.clearInterval(timer)
    }, INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [name, tone, activeMood, targetPalette, runtime.reducedMotion])

  // Synchronous crossfade via React's derived state pattern so the incoming season layer
  // paints at opacity 0 on its VERY FIRST paint (zero flash, zero ref reads during render).
  const [prevSnapshot, setPrevSnapshot] = useState({ season: name, palette: targetPalette })
  const [crossfade, setCrossfade] = useState(null)

  if (prevSnapshot.season !== name) {
    const outgoingSeason = prevSnapshot.season
    const outgoingPalette = prevSnapshot.palette
    setPrevSnapshot({ season: name, palette: displayPalette })
    if (runtime.reducedMotion) {
      setCrossfade(null)
    } else {
      setCrossfade({
        prevSeason: outgoingSeason,
        prevPalette: outgoingPalette,
        entering: false,
      })
    }
  } else if (prevSnapshot.palette !== displayPalette) {
    setPrevSnapshot({ season: name, palette: displayPalette })
  }

  const isFading = Boolean(crossfade)
  const isEntering = Boolean(crossfade?.entering)

  useIsomorphicLayoutEffect(() => {
    if (!isFading || isEntering) return undefined
    const rafId = window.requestAnimationFrame(() => {
      setCrossfade((cur) => (cur ? { ...cur, entering: true } : null))
    })
    const timer = window.setTimeout(() => {
      setCrossfade(null)
    }, 920)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(timer)
    }
  }, [isFading, isEntering])

  // Write scene & UI variables on .sky + .app + document ground (single place for palette tokens; no runtime attrs)
  useIsomorphicLayoutEffect(() => {
    const skyEl = skyRef.current
    if (!skyEl) return
    applySceneVars(skyEl, displayPalette, skyClock)
    const appEl = skyEl.closest('.app')
    if (appEl) applySceneVars(appEl, displayPalette, skyClock)
    if (displayPalette?.ground) {
      document.documentElement.style.setProperty('--ground', displayPalette.ground)
      document.documentElement.style.backgroundColor = displayPalette.ground
      document.body.style.backgroundColor = displayPalette.ground
    }
  }, [displayPalette, skyClock])

  const incomingOpacity = crossfade ? (crossfade.entering ? 1 : 0) : 1
  const outgoingOpacity = crossfade ? (crossfade.entering ? 0 : 1) : 0

  return (
    <div
      ref={skyRef}
      className={`sky ${isLogin && runtime.fxTier !== 'low' ? 'login-drift fx-loop' : ''}`.trim()}
      data-season-scene={name}
      data-tod-scene={tod}
      aria-hidden="true"
    >
      <SkyGradient
        season={name}
        skyClock={skyClock}
        palette={displayPalette}
        prevPalette={crossfade ? crossfade.prevPalette : null}
        incomingOpacity={incomingOpacity}
      />

      <Celestials season={name} skyClock={skyClock} palette={displayPalette} />

      {crossfade && (
        <div className="season-crossfade" style={{ opacity: outgoingOpacity }}>
          <CloudLayer
            season={crossfade.prevSeason}
            skyClock={skyClock}
            palette={crossfade.prevPalette}
            layerId="prev"
          />
          <Ridges season={crossfade.prevSeason} skyClock={skyClock} palette={crossfade.prevPalette} layerId="prev" />
        </div>
      )}

      <div className="season-crossfade" style={{ opacity: incomingOpacity }}>
        <CloudLayer season={name} skyClock={skyClock} palette={displayPalette} layerId="curr" />
        <Ridges season={name} skyClock={skyClock} palette={displayPalette} layerId="curr" />
      </div>

      <Particles
        skyRef={skyRef}
        season={name}
        skyClock={skyClock}
        palette={displayPalette}
        frost={effectiveFrost}
        effectsMode={effectsMode}
      />

      <FestivalOverlay md={todayMd} />
    </div>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { computePalette } from './scene/palettes'
import useSkyClock from './scene/useSkyClock'
import SkyGradient from './scene/SkyGradient'
import Celestials from './scene/Celestials'
import CloudLayer from './scene/CloudLayer'
import Ridges from './scene/Ridges'
import Particles from './scene/SceneCanvas'

function FestivalOverlay({ md }) {
  if (md === '01-26' || md === '08-15') {
    return <div className="festival-ribbon tricolor" />
  }
  if (md === '12-25') {
    return (
      <div className="festival-lights">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} style={{ '--i': i }} />
        ))}
      </div>
    )
  }
  return null
}

function applySceneVars(el, palette, skyClock) {
  if (!el) return
  const { style } = el
  style.setProperty('--sky-top', palette.skyTop)
  style.setProperty('--sky-mid', palette.skyMid)
  style.setProperty('--sky-bot', palette.skyBot)
  style.setProperty('--glow', palette.glow)
  style.setProperty('--ridge-1', palette.ridge1)
  style.setProperty('--ridge-2', palette.ridge2)
  style.setProperty('--ridge-3', palette.ridge3)
  style.setProperty('--ground', palette.ground)
  style.setProperty('--light-color', palette.lightColor)
  style.setProperty('--light-x', `${(skyClock.lightPos.x * 100).toFixed(2)}%`)
  style.setProperty('--light-y', `${(skyClock.lightPos.y * 100).toFixed(2)}%`)
  style.setProperty('--scene-lum', palette.sceneLum.toFixed(3))

  const { ui } = palette
  style.setProperty('--ink', ui.ink)
  style.setProperty('--mut', ui.mut)
  style.setProperty('--card', ui.card)
  style.setProperty('--card-2', ui.card2)
  style.setProperty('--line', ui.line)
  style.setProperty('--line-strong', ui.lineStrong)
  style.setProperty('--input-bg', ui.inputBg)
  style.setProperty('--acc', ui.acc)
  style.setProperty('--on', ui.on)
  style.setProperty('--good', ui.good)
  style.setProperty('--bad', ui.bad)
  style.setProperty('--warn', ui.warn)
  style.setProperty('--shadow', `0 20px 48px ${ui.shadow}`)
}

export default function Season({ name, tod = 'day', todayMd = '', fixedMinutes = null, frost = true }) {
  const skyRef = useRef(null)
  const skyClock = useSkyClock(fixedMinutes)

  // Read active UI tone ('light' | 'dark') & optional data-frost override from parent .app
  const [tone, setTone] = useState(() => (name === 'summer' ? 'light' : 'dark'))
  const [appFrost, setAppFrost] = useState(null)

  useLayoutEffect(() => {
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

  const frostParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('frost') : null
  const effectiveFrost =
    frostParam === '0' ? false : appFrost !== null ? appFrost : Boolean(frost)

  const palette = useMemo(
    () => computePalette(name, skyClock.minutes, tone),
    [name, skyClock.minutes, tone]
  )

  // 900ms crossfade state when season prop changes
  const prevSeasonRef = useRef(name)
  const prevPaletteRef = useRef(palette)
  const [crossfade, setCrossfade] = useState(null)

  useEffect(() => {
    if (prevSeasonRef.current === name) {
      prevPaletteRef.current = palette
      return undefined
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const outgoingSeason = prevSeasonRef.current
    const outgoingPalette = prevPaletteRef.current
    prevSeasonRef.current = name
    prevPaletteRef.current = palette

    if (reduced) {
      setCrossfade(null)
      return undefined
    }

    setCrossfade({
      prevSeason: outgoingSeason,
      prevPalette: outgoingPalette,
      entering: false,
    })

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
  }, [name])

  // Keep prevPaletteRef synced to current tod/tone so outgoing crossfade never flashes stale colours
  useEffect(() => {
    prevPaletteRef.current = palette
  }, [palette])

  // Sync tab-hidden pause & low-power attributes onto .app for CSS animations (shimmer, tilt, pulses)
  useEffect(() => {
    const appEl = skyRef.current?.closest('.app')
    if (!appEl) return undefined
    const lowPower = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4
    appEl.setAttribute('data-low-power', lowPower ? 'true' : 'false')
    const syncHidden = () => {
      appEl.setAttribute('data-paused', document.hidden ? 'true' : 'false')
    }
    syncHidden()
    document.addEventListener('visibilitychange', syncHidden)
    return () => document.removeEventListener('visibilitychange', syncHidden)
  }, [])

  // Write scene & UI variables on .sky (and mirror onto .app so --bg and UI tokens adapt)
  useLayoutEffect(() => {
    const skyEl = skyRef.current
    if (!skyEl) return
    applySceneVars(skyEl, palette, skyClock)
    const appEl = skyEl.closest('.app')
    if (appEl) applySceneVars(appEl, palette, skyClock)
  }, [palette, skyClock])

  const incomingOpacity = crossfade ? (crossfade.entering ? 1 : 0) : 1
  const outgoingOpacity = crossfade ? (crossfade.entering ? 0 : 1) : 0

  return (
    <div
      ref={skyRef}
      className="sky"
      data-season-scene={name}
      data-tod-scene={tod}
      aria-hidden="true"
    >
      <SkyGradient
        season={name}
        skyClock={skyClock}
        palette={palette}
      />

      <Celestials season={name} skyClock={skyClock} palette={palette} />

      {crossfade && (
        <div className="season-crossfade" style={{ opacity: outgoingOpacity }}>
          <CloudLayer
            season={crossfade.prevSeason}
            skyClock={skyClock}
            palette={crossfade.prevPalette}
            layerId="prev"
          />
          <Ridges
            season={crossfade.prevSeason}
            skyClock={skyClock}
            palette={crossfade.prevPalette}
            layerId="prev"
          />
        </div>
      )}

      <div className="season-crossfade" style={{ opacity: incomingOpacity }}>
        <CloudLayer
          season={name}
          skyClock={skyClock}
          palette={palette}
          layerId="curr"
        />
        <Ridges
          season={name}
          skyClock={skyClock}
          palette={palette}
          layerId="curr"
        />
      </div>

      <Particles skyRef={skyRef} season={name} skyClock={skyClock} palette={palette} frost={effectiveFrost} />

      <FestivalOverlay md={todayMd} />
    </div>
  )
}

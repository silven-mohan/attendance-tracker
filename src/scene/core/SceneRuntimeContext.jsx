// SPDX-License-Identifier: MIT

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  createFrameTimeMonitor,
  detectInitialCapabilityTier,
  detectReducedData,
  detectReducedMotion,
  detectTouchPrimary,
  getTierEffectsConfig,
  parseFxOverride,
  resolveEffectiveEffects,
  syncAppRuntimeAttrs,
} from './runtime'

const defaultEnv = {
  prefEffects: 'auto',
  effectsMode: 'full',
  fxTier: 'high',
  initialTier: 'high',
  maxTier: 'high',
  tierConfig: getTierEffectsConfig('high', { mobile: false }),
  paused: false,
  reducedMotion: false,
  reducedData: false,
  isMobile: false,
  isTouch: false,
  mood: 'neutral',
  moodEnabled: true,
  fxOverride: null,
  markBuffersReady: () => {},
  reportFrameSample: () => {},
  subscribeResume: () => () => {},
  getStableViewportHeight: () => (typeof window !== 'undefined' ? window.innerHeight : 800),
}

const SceneRuntimeContext = createContext(defaultEnv)

export function SceneRuntimeProvider({ appEl, prefEffects = 'auto', mood = 'neutral', moodEnabled = true, children }) {
  const [fxOverride] = useState(() => parseFxOverride())
  const [reducedMotion, setReducedMotion] = useState(() => detectReducedMotion())
  const [reducedData, setReducedData] = useState(() => detectReducedData())
  const [isTouch, setIsTouch] = useState(() => detectTouchPrimary())
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? Boolean(window.matchMedia?.('(max-width: 767px)').matches) : false
  )
  const [paused, setPaused] = useState(() => (typeof document !== 'undefined' ? Boolean(document.hidden) : false))

  const initialTier = useMemo(
    () =>
      detectInitialCapabilityTier({
        fxOverride,
        reducedMotion,
        reducedData,
      }),
    [fxOverride, reducedMotion, reducedData]
  )

  const [measuredTier, setMeasuredTier] = useState(initialTier)
  useEffect(() => {
    setMeasuredTier(initialTier)
  }, [initialTier])

  const effective = useMemo(
    () =>
      resolveEffectiveEffects(prefEffects, measuredTier, {
        fxOverride,
        reducedMotion,
        reducedData,
      }),
    [prefEffects, measuredTier, fxOverride, reducedMotion, reducedData]
  )

  const tierRef = useRef(effective.tier)
  const lockedRef = useRef(effective.locked)
  const maxTierRef = useRef(initialTier)

  useEffect(() => {
    tierRef.current = effective.tier
    lockedRef.current = effective.locked
    maxTierRef.current = initialTier
  }, [effective.tier, effective.locked, initialTier])

  const [monitor] = useState(() => createFrameTimeMonitor())

  const resumeListenersRef = useRef(new Set())
  const stableHeightRef = useRef({ width: 0, maxHeight: 0 })

  const getStableViewportHeight = useCallback(() => {
    if (typeof window === 'undefined') return 800
    const w = Math.round(window.innerWidth)
    const h = Math.round(window.innerHeight)
    const state = stableHeightRef.current
    // Reset tracked max height on width/orientation changes so rotation resizes cleanly
    if (Math.abs(w - state.width) > 40 || state.maxHeight === 0) {
      state.width = w
      state.maxHeight = h
      return h
    }
    if (h > state.maxHeight) state.maxHeight = h
    // Ignore mobile browser URL-bar height jitter while keeping full height when expanded
    return isTouch || w <= 767 ? state.maxHeight : h
  }, [isTouch])

  const notifyResume = useCallback(() => {
    monitor.markResumed()
    for (const cb of resumeListenersRef.current) {
      try {
        cb()
      } catch {}
    }
  }, [monitor])

  const subscribeResume = useCallback((cb) => {
    if (typeof cb !== 'function') return () => {}
    resumeListenersRef.current.add(cb)
    return () => {
      resumeListenersRef.current.delete(cb)
    }
  }, [])

  const markBuffersReady = useCallback(
    (nowMs = null) => {
      monitor.markBuffersReady(nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0))
    },
    [monitor]
  )

  const reportFrameSample = useCallback(
    (deltaMs, nowMs) => {
      if (lockedRef.current) return
      const next = monitor.recordFrame(deltaMs, nowMs, tierRef.current, maxTierRef.current)
      if (next && next !== tierRef.current) {
        setMeasuredTier(next)
      }
    },
    [monitor]
  )

  // Single lifecycle controller: visibilitychange, pageshow (bfcache), pagehide, orientationchange, media queries
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined

    const onVis = () => {
      const hidden = Boolean(document.hidden)
      setPaused(hidden)
      if (!hidden) notifyResume()
    }
    const onPageShow = () => {
      setPaused(Boolean(document.hidden))
      notifyResume()
    }
    const onPageHide = () => {
      setPaused(true)
    }
    const onOrientation = () => {
      stableHeightRef.current = { width: 0, maxHeight: 0 }
      notifyResume()
    }

    const mqMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const mqData = window.matchMedia?.('(prefers-reduced-data: reduce)')
    const mqMobile = window.matchMedia?.('(max-width: 767px)')
    const mqCoarse = window.matchMedia?.('(pointer: coarse)')

    const onMotion = (e) => setReducedMotion(Boolean(e.matches))
    const onData = (e) => setReducedData(Boolean(e.matches) || Boolean(navigator.connection?.saveData))
    const onMobile = (e) => setIsMobile(Boolean(e.matches))
    const onCoarse = () => setIsTouch(detectTouchPrimary())

    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('orientationchange', onOrientation)
    mqMotion?.addEventListener?.('change', onMotion)
    mqData?.addEventListener?.('change', onData)
    mqMobile?.addEventListener?.('change', onMobile)
    mqCoarse?.addEventListener?.('change', onCoarse)

    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('orientationchange', onOrientation)
      mqMotion?.removeEventListener?.('change', onMotion)
      mqData?.removeEventListener?.('change', onData)
      mqMobile?.removeEventListener?.('change', onMobile)
      mqCoarse?.removeEventListener?.('change', onCoarse)
    }
  }, [notifyResume])

  // Single authoritative writer for data-fx-tier, data-low-power, and data-paused on .app
  useEffect(() => {
    syncAppRuntimeAttrs(appEl, {
      fxTier: effective.tier,
      paused,
    })
  }, [appEl, effective.tier, paused])

  const tierConfig = useMemo(
    () => getTierEffectsConfig(effective.tier, { mobile: isMobile }),
    [effective.tier, isMobile]
  )

  const value = useMemo(
    () => ({
      prefEffects,
      effectsMode: effective.mode,
      fxTier: effective.tier,
      initialTier,
      maxTier: initialTier,
      tierConfig,
      paused,
      reducedMotion,
      reducedData,
      isMobile,
      isTouch,
      mood,
      moodEnabled,
      fxOverride,
      markBuffersReady,
      reportFrameSample,
      subscribeResume,
      getStableViewportHeight,
    }),
    [
      prefEffects,
      effective.mode,
      effective.tier,
      initialTier,
      tierConfig,
      paused,
      reducedMotion,
      reducedData,
      isMobile,
      isTouch,
      mood,
      moodEnabled,
      fxOverride,
      markBuffersReady,
      reportFrameSample,
      subscribeResume,
      getStableViewportHeight,
    ]
  )

  return <SceneRuntimeContext.Provider value={value}>{children}</SceneRuntimeContext.Provider>
}

export function useSceneRuntime() {
  return useContext(SceneRuntimeContext)
}

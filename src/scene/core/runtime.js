// SPDX-License-Identifier: MIT

// Unified scene capability tier detection, adaptive frame-time monitor,
// fixed-step frame limiter, and app-level DOM attribute writer.

export const FX_TIERS = ['low', 'medium', 'high']

const TIER_INDEX = { low: 0, medium: 1, high: 2 }

function normalizeTier(raw) {
  if (!raw) return null
  const val = String(raw).trim().toLowerCase()
  if (val === 'low' || val === 'lite') return 'low'
  if (val === 'med' || val === 'medium') return 'medium'
  if (val === 'high' || val === 'full') return 'high'
  return null
}

/** Parse optional ?fx=low|med|medium|high URL testing override. */
export function parseFxOverride(search = typeof window !== 'undefined' ? window.location.search : '') {
  if (!search) return null
  try {
    return normalizeTier(new URLSearchParams(search).get('fx'))
  } catch {}
  return null
}

export function detectReducedMotion() {
  if (typeof window === 'undefined') return false
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export function detectReducedData() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (navigator.connection?.saveData === true) return true
  if (window.matchMedia?.('(prefers-reduced-data: reduce)').matches) return true
  return false
}

export function detectTouchPrimary() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(pointer: coarse)').matches) return true
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.matchMedia?.('(hover: none)').matches)
    return true
  return false
}

/**
 * Determine initial 3-tier capability ('low' | 'medium' | 'high').
 * Touch input is intentionally NOT treated as low power.
 */
export function detectInitialCapabilityTier(env) {
  const isBrowser = typeof window !== 'undefined' && typeof navigator !== 'undefined'
  const fxOverride = normalizeTier(env && 'fxOverride' in env ? env.fxOverride : isBrowser ? parseFxOverride() : null)
  if (fxOverride && fxOverride in TIER_INDEX) return fxOverride

  const reducedMotion = env && 'reducedMotion' in env ? Boolean(env.reducedMotion) : isBrowser && detectReducedMotion()
  const saveData =
    env && 'saveData' in env ? Boolean(env.saveData) : isBrowser && navigator.connection?.saveData === true
  const reducedData =
    env && 'reducedData' in env
      ? Boolean(env.reducedData)
      : isBrowser && Boolean(window.matchMedia?.('(prefers-reduced-data: reduce)').matches)

  if (reducedMotion || saveData || reducedData) return 'low'

  const deviceMemory =
    env && 'deviceMemory' in env
      ? env.deviceMemory
      : isBrowser && typeof navigator.deviceMemory === 'number'
        ? navigator.deviceMemory
        : null
  const hardwareConcurrency =
    env && 'hardwareConcurrency' in env
      ? env.hardwareConcurrency
      : isBrowser && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null

  if ((deviceMemory !== null && deviceMemory <= 2) || (hardwareConcurrency !== null && hardwareConcurrency <= 2)) {
    return 'low'
  }
  if ((deviceMemory !== null && deviceMemory <= 4) || (hardwareConcurrency !== null && hardwareConcurrency <= 4)) {
    return 'medium'
  }
  return 'high'
}

/** Resolve user override ('auto'|'full'|'lite'|'off') and measured tier into active mode + tier. */
export function resolveEffectiveEffects(pref = 'auto', runtimeTier = null, env = undefined) {
  if (pref === 'off') return { mode: 'off', tier: 'low', locked: true }
  if (pref === 'lite') return { mode: 'lite', tier: 'low', locked: true }
  if (pref === 'full') return { mode: 'full', tier: 'high', locked: true }

  const fxOverride = normalizeTier(env && 'fxOverride' in env ? env.fxOverride : parseFxOverride())
  if (fxOverride && fxOverride in TIER_INDEX) {
    return {
      mode: fxOverride === 'low' ? 'lite' : 'full',
      tier: fxOverride,
      locked: true,
    }
  }

  const tier = runtimeTier && runtimeTier in TIER_INDEX ? runtimeTier : detectInitialCapabilityTier(env)
  return {
    mode: tier === 'low' ? 'lite' : 'full',
    tier,
    locked: false,
  }
}

/** Per-effect graceful degradation knobs for each tier. */
export function getTierEffectsConfig(tier = 'high', { mobile = false } = {}) {
  const resolved = tier in TIER_INDEX ? tier : 'high'
  if (resolved === 'low') {
    return {
      tier: 'low',
      particleScale: mobile ? 0.34 : 0.4,
      grassScale: 0.36,
      paddyScale: 0.36,
      birdCount: 5,
      dropletCount: 3,
      diyaCount: 8,
      dewCount: 12,
      blurPx: 0,
      heatShimmer: false,
      dialTilt: false,
      winterFog: false,
      cardFrost: false,
      cardWeatherOverlay: false,
      maxDpr: 1.5,
      targetFps: 30,
      scrollThrottleFps: 15,
    }
  }
  if (resolved === 'medium') {
    return {
      tier: 'medium',
      particleScale: mobile ? 0.58 : 0.72,
      grassScale: mobile ? 0.58 : 0.7,
      paddyScale: mobile ? 0.58 : 0.7,
      birdCount: 7,
      dropletCount: mobile ? 4 : 5,
      diyaCount: 12,
      dewCount: mobile ? 18 : 24,
      blurPx: 8,
      heatShimmer: false,
      dialTilt: true,
      winterFog: true,
      cardFrost: !mobile,
      cardWeatherOverlay: true,
      maxDpr: mobile ? 1.5 : 2,
      targetFps: 30,
      scrollThrottleFps: 30,
    }
  }
  return {
    tier: 'high',
    particleScale: mobile ? 0.76 : 1,
    grassScale: mobile ? 0.68 : 1,
    paddyScale: mobile ? 0.68 : 1,
    birdCount: 9,
    dropletCount: mobile ? 6 : 8,
    diyaCount: 16,
    dewCount: mobile ? 22 : 34,
    blurPx: 16,
    heatShimmer: true,
    dialTilt: true,
    winterFog: true,
    cardFrost: !mobile,
    cardWeatherOverlay: true,
    maxDpr: mobile ? 1.5 : 2,
    targetFps: mobile ? 30 : 60,
    scrollThrottleFps: mobile ? 30 : 60,
  }
}

export function stepTierDown(tier) {
  const idx = TIER_INDEX[tier] ?? 1
  return FX_TIERS[Math.max(0, idx - 1)]
}

export function stepTierUp(tier, maxTier = 'high') {
  const idx = TIER_INDEX[tier] ?? 0
  const maxIdx = TIER_INDEX[maxTier] ?? 2
  return FX_TIERS[Math.min(maxIdx, idx + 1)]
}

/**
 * Adaptive frame-time probe with buffer-ready gating, resume skip,
 * slow recovery, and hysteresis cooldown so tiers never flicker.
 */
export function createFrameTimeMonitor({
  warmupMs = 1000,
  downgradeWindowMs = 2000,
  downgradeThresholdMs = 22,
  recoverWindowMs = 6000,
  recoverThresholdMs = 14,
  hysteresisMs = 8000,
  ignoreAfterResumeFrames = 6,
  minSamplesDown = 20,
  minSamplesUp = 60,
} = {}) {
  let buffersReady = false
  let readyAt = null
  let skipFrames = ignoreAfterResumeFrames
  let lastChangeAt = -Infinity

  let downStartAt = null
  let downSum = 0
  let downCount = 0

  let upStartAt = null
  let upSum = 0
  let upCount = 0

  const clearWindows = () => {
    downStartAt = null
    downSum = 0
    downCount = 0
    upStartAt = null
    upSum = 0
    upCount = 0
  }

  return {
    markBuffersReady(nowMs = null) {
      if (!buffersReady) {
        buffersReady = true
        readyAt = nowMs
      }
    },
    markResumed() {
      skipFrames = ignoreAfterResumeFrames
      readyAt = null
      clearWindows()
    },
    reset() {
      buffersReady = false
      readyAt = null
      skipFrames = ignoreAfterResumeFrames
      lastChangeAt = -Infinity
      clearWindows()
    },
    recordFrame(deltaMs, nowMs, currentTier, maxTier = 'high') {
      if (!buffersReady) return null
      if (skipFrames > 0) {
        skipFrames--
        return null
      }
      if (readyAt === null) {
        readyAt = nowMs
        return null
      }
      if (nowMs - readyAt < warmupMs) return null
      // Ignore extreme background stalls (e.g. debugger/sleep) rather than falsely downgrading
      if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
        clearWindows()
        return null
      }
      if (nowMs - lastChangeAt < hysteresisMs) {
        clearWindows()
        return null
      }

      if (downStartAt === null) downStartAt = nowMs
      downSum += deltaMs
      downCount++

      if (upStartAt === null) upStartAt = nowMs
      upSum += deltaMs
      upCount++

      if (nowMs - downStartAt >= downgradeWindowMs && downCount >= minSamplesDown) {
        const avg = downSum / downCount
        downStartAt = nowMs
        downSum = 0
        downCount = 0
        if (avg > downgradeThresholdMs && currentTier !== 'low') {
          const next = stepTierDown(currentTier)
          lastChangeAt = nowMs
          clearWindows()
          return next
        }
      }

      if (nowMs - upStartAt >= recoverWindowMs && upCount >= minSamplesUp) {
        const avg = upSum / upCount
        upStartAt = nowMs
        upSum = 0
        upCount = 0
        if (avg < recoverThresholdMs && (TIER_INDEX[currentTier] ?? 0) < (TIER_INDEX[maxTier] ?? 2)) {
          const next = stepTierUp(currentTier, maxTier)
          lastChangeAt = nowMs
          clearWindows()
          return next
        }
      }

      return null
    },
  }
}

/**
 * Accumulator-based fixed-step limiter with refresh-rate tolerance.
 * At 30fps (33.33ms target), accepts frames >= 28ms so 60Hz screens run at a true 30fps
 * and 120Hz screens never run fast.
 */
export function createFixedStepLimiter(defaultFps = 30) {
  let accMs = 0
  let lastNowMs = null

  const minStepForFps = (fps) => {
    if (fps <= 15) return 60
    if (fps <= 30) return 28
    return 14
  }

  return {
    reset(nowMs = null) {
      accMs = 0
      lastNowMs = nowMs
    },
    consume(nowMs, targetFps = defaultFps) {
      if (lastNowMs === null) {
        lastNowMs = nowMs
        return { shouldDraw: true, dt: 1 / Math.max(15, targetFps), elapsedMs: 1000 / Math.max(15, targetFps) }
      }
      const rawDelta = Math.max(0, nowMs - lastNowMs)
      lastNowMs = nowMs
      // Cap accumulated time so tab switches never cause catch-up spikes
      accMs = Math.min(120, accMs + Math.min(100, rawDelta))
      const minMs = minStepForFps(targetFps)
      if (accMs < minMs) {
        return { shouldDraw: false, dt: 0, elapsedMs: rawDelta }
      }
      const elapsedMs = accMs
      accMs = 0
      const dt = Math.min(0.06, Math.max(0.001, elapsedMs / 1000))
      return { shouldDraw: true, dt, elapsedMs }
    },
  }
}

/**
 * Single authoritative DOM attribute writer for .app.
 * Prevents competing writers across Season, SceneCanvas, and usePreferences.
 */
export function syncAppRuntimeAttrs(appEl, { fxTier, paused }) {
  if (!appEl) return
  if (fxTier) {
    const nextTier = fxTier in TIER_INDEX ? fxTier : 'high'
    if (appEl.getAttribute('data-fx-tier') !== nextTier) {
      appEl.setAttribute('data-fx-tier', nextTier)
    }
    const nextLow = nextTier === 'low' ? 'true' : 'false'
    if (appEl.getAttribute('data-low-power') !== nextLow) {
      appEl.setAttribute('data-low-power', nextLow)
    }
  }
  if (typeof paused === 'boolean') {
    const nextPaused = paused ? 'true' : 'false'
    if (appEl.getAttribute('data-paused') !== nextPaused) {
      appEl.setAttribute('data-paused', nextPaused)
    }
  }
}

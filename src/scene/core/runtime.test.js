// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  createFixedStepLimiter,
  createFrameTimeMonitor,
  detectInitialCapabilityTier,
  getTierEffectsConfig,
  parseFxOverride,
  resolveEffectiveEffects,
} from './runtime'

describe('scene runtime capability tiers', () => {
  it('parses ?fx URL overrides safely', () => {
    expect(parseFxOverride('?fx=low')).toBe('low')
    expect(parseFxOverride('?fx=med')).toBe('medium')
    expect(parseFxOverride('?fx=medium')).toBe('medium')
    expect(parseFxOverride('?fx=high')).toBe('high')
    expect(parseFxOverride('?fx=invalid')).toBeNull()
    expect(parseFxOverride('')).toBeNull()
  })

  it('does not treat touch or 4-core/4GB phones as low tier', () => {
    expect(
      detectInitialCapabilityTier({
        deviceMemory: 4,
        hardwareConcurrency: 4,
        saveData: false,
        reducedData: false,
        reducedMotion: false,
        fxOverride: null,
      })
    ).toBe('medium')

    expect(
      detectInitialCapabilityTier({
        deviceMemory: 8,
        hardwareConcurrency: 8,
        saveData: false,
        reducedData: false,
        reducedMotion: false,
        fxOverride: null,
      })
    ).toBe('high')

    expect(
      detectInitialCapabilityTier({
        deviceMemory: 2,
        hardwareConcurrency: 8,
        saveData: false,
        reducedData: false,
        reducedMotion: false,
        fxOverride: null,
      })
    ).toBe('low')
  })

  it('respects saveData, prefers-reduced-data, prefers-reduced-motion, and ?fx overrides', () => {
    expect(detectInitialCapabilityTier({ deviceMemory: 16, hardwareConcurrency: 12, saveData: true })).toBe('low')
    expect(detectInitialCapabilityTier({ deviceMemory: 16, hardwareConcurrency: 12, reducedData: true })).toBe('low')
    expect(detectInitialCapabilityTier({ deviceMemory: 16, hardwareConcurrency: 12, reducedMotion: true })).toBe('low')
    expect(
      detectInitialCapabilityTier({ deviceMemory: 2, hardwareConcurrency: 2, reducedData: true, fxOverride: 'high' })
    ).toBe('high')
  })

  it('resolves user preferences and locked overrides consistently', () => {
    expect(resolveEffectiveEffects('off', 'high')).toEqual({ mode: 'off', tier: 'low', locked: true })
    expect(resolveEffectiveEffects('lite', 'high')).toEqual({ mode: 'lite', tier: 'low', locked: true })
    expect(resolveEffectiveEffects('full', 'low')).toEqual({ mode: 'full', tier: 'high', locked: true })
    expect(resolveEffectiveEffects('auto', 'medium', { fxOverride: null })).toEqual({
      mode: 'full',
      tier: 'medium',
      locked: false,
    })
    expect(resolveEffectiveEffects('auto', 'low', { fxOverride: null })).toEqual({
      mode: 'lite',
      tier: 'low',
      locked: false,
    })
    expect(resolveEffectiveEffects('auto', 'high', { fxOverride: 'med' })).toEqual({
      mode: 'full',
      tier: 'medium',
      locked: true,
    })
  })

  it('degrades individual effects gracefully across tiers', () => {
    const low = getTierEffectsConfig('low', { mobile: true })
    const med = getTierEffectsConfig('medium', { mobile: true })
    const high = getTierEffectsConfig('high', { mobile: false })

    expect(low.blurPx).toBe(0)
    expect(med.blurPx).toBe(8)
    expect(high.blurPx).toBe(16)
    expect(low.heatShimmer).toBe(false)
    expect(high.heatShimmer).toBe(true)
    expect(low.scrollThrottleFps).toBe(15)
    expect(med.scrollThrottleFps).toBe(30)
    expect(med.maxDpr).toBe(1.5)
    expect(high.maxDpr).toBe(2)
  })
})

describe('adaptive frame-time monitor', () => {
  it('waits for buffers ready, resume skip, and warmup before downgrading after sustained >22ms', () => {
    const monitor = createFrameTimeMonitor({
      warmupMs: 1000,
      downgradeWindowMs: 2000,
      downgradeThresholdMs: 22,
      recoverWindowMs: 6000,
      recoverThresholdMs: 14,
      hysteresisMs: 8000,
      ignoreAfterResumeFrames: 2,
      minSamplesDown: 10,
      minSamplesUp: 10,
    })

    // Before buffers ready: never downgrades
    expect(monitor.recordFrame(45, 5000, 'high', 'high')).toBeNull()

    monitor.markBuffersReady(0)
    // Skip first 2 resume frames
    expect(monitor.recordFrame(45, 100, 'high', 'high')).toBeNull()
    expect(monitor.recordFrame(45, 200, 'high', 'high')).toBeNull()
    // First frame establishes readyAt = 300
    expect(monitor.recordFrame(45, 300, 'high', 'high')).toBeNull()
    // During warmup (300..1300): never downgrades
    expect(monitor.recordFrame(45, 1200, 'high', 'high')).toBeNull()

    // Feed 2.2s of 30ms frames starting at t=1400
    let result = null
    for (let i = 0; i < 80; i++) {
      const next = monitor.recordFrame(30, 1400 + i * 30, 'high', 'high')
      if (next) {
        result = next
        break
      }
    }
    expect(result).toBe('medium')

    // Hysteresis prevents immediate flicker back down or up
    let duringCooldown = null
    for (let i = 0; i < 60; i++) {
      const next = monitor.recordFrame(30, 4000 + i * 30, 'medium', 'high')
      if (next) duringCooldown = next
    }
    expect(duringCooldown).toBeNull()

    // After hysteresis, sustained <14ms frames recover slowly back to high
    let recovered = null
    for (let i = 0; i < 120; i++) {
      const next = monitor.recordFrame(10, 13000 + i * 70, 'medium', 'high')
      if (next) {
        recovered = next
        break
      }
    }
    expect(recovered).toBe('high')
  })
})

describe('fixed-step frame limiter', () => {
  it('runs 60Hz screens at true 30fps without skipping to 20fps', () => {
    const limiter = createFixedStepLimiter(30)
    const draws = []
    for (let i = 0; i < 12; i++) {
      const now = i * (1000 / 60)
      const step = limiter.consume(now, 30)
      if (step.shouldDraw) draws.push({ i, dt: step.dt })
    }
    // 12 frames at 60Hz (~200ms) -> draws on i=0, 2, 4, 6, 8, 10 (6 draws = 30fps)
    expect(draws.map((d) => d.i)).toEqual([0, 2, 4, 6, 8, 10])
    expect(draws[1].dt).toBeCloseTo(1 / 30, 3)
  })

  it('prevents 120Hz screens from running faster than 30fps', () => {
    const limiter = createFixedStepLimiter(30)
    const draws = []
    for (let i = 0; i < 24; i++) {
      const now = i * (1000 / 120)
      const step = limiter.consume(now, 30)
      if (step.shouldDraw) draws.push({ i, dt: step.dt })
    }
    // 24 frames at 120Hz (~200ms) -> draws every 4th frame (6 draws = 30fps)
    expect(draws.map((d) => d.i)).toEqual([0, 4, 8, 12, 16, 20])
  })
})

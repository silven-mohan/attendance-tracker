// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  beginSeasonTransition,
  computeFireflyBlend,
  countActiveSeasonParticles,
  createParticlePool,
  MAX_POOL,
  rescaleParticles,
  targetCountForSeason,
  topUpSeasonParticles,
  trimSeasonParticles,
} from './particlePool'

const mockSeed = (p, season, fadeIn) => {
  p.active = true
  p.season = season
  p.fadingOut = false
  p.burst = false
  p.fade = fadeIn ? 0 : 1
  p.x = 100
  p.y = 200
}

describe('particlePool season transition top-up', () => {
  it('reaches full Monsoon rain target (165) within 2s after switching from Winter (118)', () => {
    const pool = createParticlePool(MAX_POOL)
    const winterTarget = targetCountForSeason('winter', 1, true)
    const monsoonTarget = targetCountForSeason('monsoon', 1, true)
    expect(winterTarget).toBe(118)
    expect(monsoonTarget).toBe(165)

    // Seed Winter completely
    topUpSeasonParticles({ pool, season: 'winter', targetCount: winterTarget, spawnBudget: 200, seedFn: mockSeed })
    expect(countActiveSeasonParticles(pool, 'winter').active).toBe(118)

    // Switch to Monsoon and simulate 30fps frames for 1.8s (54 frames)
    beginSeasonTransition(pool, 'monsoon', true)
    const dt = 1 / 30
    const fadeRate = dt / 0.9
    for (let f = 0; f < 54; f++) {
      for (let i = 0; i < MAX_POOL; i++) {
        const p = pool[i]
        if (!p.active) continue
        if (p.fadingOut) {
          p.fade -= fadeRate
          if (p.fade <= 0) p.active = false
        } else if (p.fade < 1) {
          p.fade = Math.min(1, p.fade + fadeRate)
        }
      }
      topUpSeasonParticles({
        pool,
        season: 'monsoon',
        targetCount: monsoonTarget,
        spawnBudget: 16,
        seedFn: mockSeed,
      })
    }

    const res = countActiveSeasonParticles(pool, 'monsoon')
    expect(res.active).toBe(165)
    expect(res.stale).toBe(0)
  })

  it('reaches exact target across all season switch pairs with zero stale particles after 2s', () => {
    const seasons = ['winter', 'monsoon', 'autumn', 'summer']
    for (const from of seasons) {
      for (const to of seasons) {
        if (from === to) continue
        const pool = createParticlePool(MAX_POOL)
        topUpSeasonParticles({
          pool,
          season: from,
          targetCount: targetCountForSeason(from, 1, true),
          spawnBudget: 220,
          seedFn: mockSeed,
        })
        beginSeasonTransition(pool, to, true)
        const target = targetCountForSeason(to, 1, true)
        const fadeRate = 1 / 30 / 0.9
        for (let f = 0; f < 60; f++) {
          for (let i = 0; i < MAX_POOL; i++) {
            const p = pool[i]
            if (!p.active) continue
            if (p.fadingOut) {
              p.fade -= fadeRate
              if (p.fade <= 0) p.active = false
            } else if (p.fade < 1) {
              p.fade = Math.min(1, p.fade + fadeRate)
            }
          }
          topUpSeasonParticles({ pool, season: to, targetCount: target, spawnBudget: 18, seedFn: mockSeed })
        }
        const res = countActiveSeasonParticles(pool, to)
        expect(res.active).toBe(target)
        expect(res.stale).toBe(0)
      }
    }
  })

  it('trims excess particles gently when tier lowers and rescales positions on resize', () => {
    const pool = createParticlePool(MAX_POOL)
    topUpSeasonParticles({ pool, season: 'winter', targetCount: 80, spawnBudget: 100, seedFn: mockSeed })
    rescaleParticles(pool, 1000, 500, 500, 1000)
    expect(pool[0].x).toBe(50)
    expect(pool[0].y).toBe(400)

    trimSeasonParticles(pool, 'winter', 40)
    expect(countActiveSeasonParticles(pool, 'winter').active).toBe(40)
    expect(countActiveSeasonParticles(pool, 'winter').stale).toBe(40)
  })

  it('blends summer dust into fireflies smoothly without stepping at 0.2', () => {
    expect(computeFireflyBlend(0)).toBe(0)
    expect(computeFireflyBlend(0.1)).toBe(0)
    const at20 = computeFireflyBlend(0.2)
    const at22 = computeFireflyBlend(0.22)
    expect(at20).toBeGreaterThan(0)
    expect(at20).toBeLessThan(0.25)
    expect(at22 - at20).toBeLessThan(0.08)
    expect(computeFireflyBlend(0.55)).toBe(1)
    expect(computeFireflyBlend(1)).toBe(1)
  })
})

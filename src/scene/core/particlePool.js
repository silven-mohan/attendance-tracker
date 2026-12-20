// SPDX-License-Identifier: MIT

// Shared particle pool management with spawn budget top-up,
// fading-out slot recycling, and continuous summer dust-to-firefly blending.

export const MAX_POOL = 220

export const SEASON_BASE_COUNTS = {
  winter: 118,
  monsoon: 165,
  autumn: 44,
  summer: 46,
}

export function targetCountForSeason(season, particleScale = 1, frost = true) {
  if (season === 'winter' && !frost) return 0
  const base = SEASON_BASE_COUNTS[season] || 60
  return Math.max(10, Math.round(base * Math.max(0.25, Math.min(1.25, particleScale))))
}

export function createParticlePool(maxPool = MAX_POOL) {
  const pool = new Array(maxPool)
  for (let i = 0; i < maxPool; i++) {
    pool[i] = {
      active: false,
      season: 'winter',
      kind: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gx: 0,
      gy: 0,
      size: 2,
      alpha: 0,
      fade: 1,
      fadingOut: false,
      phase: 0,
      freq2: 1,
      rot: 0,
      vrot: 0,
      depth: 1,
      burst: false,
      color: '#ffffff',
    }
  }
  return pool
}

/** Count active particles belonging to `season` that are not fading out or temporary bursts. */
export function countActiveSeasonParticles(pool, season, maxPool = pool.length) {
  let active = 0
  let stale = 0
  for (let i = 0; i < maxPool; i++) {
    const p = pool[i]
    if (!p.active) continue
    if (p.season === season && !p.fadingOut && !p.burst) active++
    else if (p.season !== season || p.fadingOut) stale++
  }
  return { active, stale }
}

/** Mark any particles from another season (or disabled frost) as fading out. */
export function beginSeasonTransition(pool, nextSeason, frost = true, maxPool = pool.length) {
  const disableWinter = nextSeason === 'winter' && !frost
  for (let i = 0; i < maxPool; i++) {
    const p = pool[i]
    if (!p.active) continue
    if (p.season !== nextSeason || disableWinter) {
      p.fadingOut = true
    } else if (p.fadingOut && !p.burst) {
      // Returning to a season mid-crossfade recovers its existing particles smoothly
      p.fadingOut = false
    }
  }
}

/**
 * Find the best slot for a new particle:
 * 1) Prefer an inactive slot.
 * 2) Otherwise recycle the fading-out particle with the lowest fade value (never leave pool starved!).
 */
function findSpawnSlot(pool, maxPool) {
  let recycleIdx = -1
  let lowestFade = Infinity
  for (let i = 0; i < maxPool; i++) {
    const p = pool[i]
    if (!p.active) return i
    if (p.fadingOut && p.fade < lowestFade) {
      lowestFade = p.fade
      recycleIdx = i
    }
  }
  return recycleIdx
}

/**
 * Top up active particles for `season` up to `targetCount` within `spawnBudget` per frame.
 * Guarantees Winter->Monsoon (or any transition) reaches its full target smoothly within ~0.5-1.2s.
 */
export function topUpSeasonParticles({
  pool,
  season,
  targetCount,
  spawnBudget = 16,
  seedFn,
  fadeIn = true,
  maxPool = pool.length,
}) {
  const { active } = countActiveSeasonParticles(pool, season, maxPool)
  const deficit = targetCount - active
  if (deficit <= 0) return 0

  const toSpawn = Math.min(deficit, spawnBudget)
  let spawned = 0
  for (let s = 0; s < toSpawn; s++) {
    const slotIdx = findSpawnSlot(pool, maxPool)
    if (slotIdx < 0) break
    seedFn(pool[slotIdx], season, fadeIn)
    spawned++
  }
  return spawned
}

/** Smoothly trim excess active particles if tier degrades mid-session. */
export function trimSeasonParticles(pool, season, targetCount, maxPool = pool.length) {
  let kept = 0
  for (let i = 0; i < maxPool; i++) {
    const p = pool[i]
    if (!p.active || p.season !== season || p.fadingOut || p.burst) continue
    if (kept < targetCount) kept++
    else p.fadingOut = true
  }
}

/** Rescale particle positions proportionally on resize instead of reseeding. */
export function rescaleParticles(pool, oldW, oldH, newW, newH, maxPool = pool.length) {
  if (oldW <= 0 || oldH <= 0 || newW <= 0 || newH <= 0) return
  const sx = newW / oldW
  const sy = newH / oldH
  for (let i = 0; i < maxPool; i++) {
    const p = pool[i]
    if (!p.active) continue
    p.x *= sx
    p.y *= sy
  }
}

/** Continuous 0..1 smoothstep blend between summer dust (0) and night fireflies (1). */
export function computeFireflyBlend(starAlpha = 0) {
  const t = Math.max(0, Math.min(1, (starAlpha - 0.1) / 0.45))
  return t * t * (3 - 2 * t)
}

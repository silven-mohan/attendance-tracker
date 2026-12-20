// SPDX-License-Identifier: MIT

import { useEffect, useRef } from 'react'
import {
  createBoltBuffer,
  createDropletPool,
  createRainStreakSprite,
  createThunderheadLayers,
  drawGlassDroplets,
  drawLightningBolt,
  drawSunbreakAndRainbow,
  drawThunderheads,
  drawWetGroundAndPalms,
  seedDroplets,
  triggerLightningBolt,
} from '../seasons/monsoon'
import {
  AMALTAS_COLORS,
  createDiyaRow,
  createPaddyPool,
  drawAutumnParticle,
  drawDiyas,
  drawGodRays,
  drawPaddyField,
  GULMOHAR_COLORS,
  PEEPAL_COLORS,
  seedPaddyPool,
} from '../seasons/autumn'
import {
  brushCardFrost,
  createCardFrostState,
  createDewPoints,
  createFogScratch,
  createMilkyWayCanvas,
  createWinterFogLayers,
  drawMilkyWay,
  drawRareShootingStar,
  drawWinterFog,
  drawWinterGrassAndDew,
  drawWinterSun,
  markCardRectsDirty,
  updateAndDrawCardFrost,
} from '../seasons/winter'
import { createGrassPool, drawDryGrass, drawSummerSunBloom, seedGrassPool } from '../seasons/summer'
import { rescaleDroplets, shouldTriggerScenePointer } from './effects'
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
import { createFixedStepLimiter } from './runtime'
import { useSceneRuntime } from './SceneRuntimeContext'

const MAX_BIRDS = 9
const MAX_DROPLETS = 10
const POINTER_FX_COOLDOWN_MS = 450
const TOUCH_TAP_MAX_MOVE_PX = 10
const TOUCH_TAP_MAX_MS = 450
const RESIZE_DEBOUNCE_MS = 120
const CSS_VAR_EPSILON = 0.05

function createBirdPool() {
  const birds = new Array(MAX_BIRDS)
  for (let i = 0; i < MAX_BIRDS; i++) {
    birds[i] = { ox: 0, oy: 0, scale: 1, flapSpeed: 6, phase: 0 }
  }
  return birds
}

function seedParticle(p, season, w, h, randomY = true, fadeIn = false, lightX = 0.5) {
  p.active = true
  p.season = season
  p.fadingOut = false
  p.burst = false
  p.fade = fadeIn ? 0 : 1
  p.gx = 0
  p.gy = 0
  p.depth = 0.4 + Math.random() * 0.85
  p.phase = Math.random() * Math.PI * 2
  p.freq2 = 0.55 + Math.random() * 0.75
  p.x = Math.random() * (w + 140) - 70
  p.y = randomY ? Math.random() * h : -20 - Math.random() * 40

  if (season === 'winter') {
    p.kind = Math.random() > 0.25 ? 0 : 1
    p.size = p.kind === 0 ? 1.8 + Math.random() * 3.0 * p.depth : 1.2 + Math.random() * 1.8
    p.vx = (Math.random() - 0.35) * 20 * p.depth
    p.vy = (26 + Math.random() * 38) * p.depth
    p.alpha = 0.48 + Math.random() * 0.48
    p.rot = 0
    p.vrot = 0
    p.color = '#f0f9ff'
  } else if (season === 'monsoon') {
    // 3 depth planes: 0 = far (thin, slow), 1 = mid (normal), 2 = near (long, fast, sprite streak)
    const r = Math.random()
    if (r < 0.38) {
      p.kind = 0
      p.depth = 0.45 + Math.random() * 0.2
      p.size = 9 + Math.random() * 7
      p.vy = 320 + Math.random() * 110
      p.alpha = 0.22 + Math.random() * 0.14
      p.color = '#87a8c4'
    } else if (r < 0.76) {
      p.kind = 1
      p.depth = 0.75 + Math.random() * 0.25
      p.size = 16 + Math.random() * 11
      p.vy = 540 + Math.random() * 150
      p.alpha = 0.36 + Math.random() * 0.18
      p.color = '#b2d5ef'
    } else {
      p.kind = 2
      p.depth = 1.05 + Math.random() * 0.35
      p.size = 34 + Math.random() * 22
      p.vy = 820 + Math.random() * 220
      p.alpha = 0.52 + Math.random() * 0.24
      p.color = '#e0f3ff'
    }
    p.vx = 0
    p.rot = 0
    p.vrot = 0
  } else if (season === 'autumn') {
    // 0 = amaltas petal, 1 = gulmohar petal, 2 = heart-shaped peepal leaf
    const r = Math.random()
    p.kind = r < 0.34 ? 0 : r < 0.68 ? 1 : 2
    p.size = p.kind === 2 ? 6.5 + Math.random() * 4.5 * p.depth : 5.0 + Math.random() * 4.0 * p.depth
    p.vx = 16 + Math.random() * 26
    p.vy = (26 + Math.random() * 34) * p.depth
    p.alpha = 0.84 + Math.random() * 0.16
    p.rot = Math.random() * Math.PI * 2
    p.vrot = (Math.random() - 0.5) * 2.4
    p.freq2 = 1.4 + Math.random() * 1.4
    p.color =
      p.kind === 0
        ? AMALTAS_COLORS[Math.floor(Math.random() * AMALTAS_COLORS.length)]
        : p.kind === 1
          ? GULMOHAR_COLORS[Math.floor(Math.random() * GULMOHAR_COLORS.length)]
          : PEEPAL_COLORS[Math.floor(Math.random() * PEEPAL_COLORS.length)]
  } else {
    const inSunbeam = Math.random() < 0.7
    if (inSunbeam) {
      const spread = (Math.random() + Math.random() - 1) * w * 0.34
      p.x = Math.max(10, Math.min(w - 10, lightX * w + spread))
    }
    p.y = h * (0.22 + Math.random() * 0.74)
    p.kind = Math.random() > 0.45 ? 0 : 1
    p.size = 1.4 + Math.random() * 2.3 * p.depth
    p.vx = (Math.random() - 0.5) * 14
    p.vy = -7 - Math.random() * 14
    p.alpha = 0.36 + Math.random() * 0.52
    p.rot = 0
    p.vrot = 0
    p.color = '#fef08a'
  }
}

function drawBird(ctx, x, y, scale, wingAngle) {
  const span = 12 * scale
  const lift = Math.sin(wingAngle) * 5.2 * scale
  ctx.beginPath()
  ctx.moveTo(x - span, y + lift)
  ctx.quadraticCurveTo(x - span * 0.48, y - 3.6 * scale + lift * 0.35, x, y)
  ctx.quadraticCurveTo(x + span * 0.48, y - 3.6 * scale + lift * 0.35, x + span, y + lift)
  ctx.lineWidth = 1.7 * scale
  ctx.lineCap = 'round'
  ctx.stroke()
}

export default function SceneCanvas({ skyRef, season, skyClock, palette, frost = true, effectsMode = 'full' }) {
  const canvasRef = useRef(null)
  const runtime = useSceneRuntime()

  const stateRef = useRef({
    season,
    frost,
    effectsMode,
    fxTier: runtime.fxTier,
    tierConfig: runtime.tierConfig,
    paused: runtime.paused,
    reducedMotion: runtime.reducedMotion,
    isMobile: runtime.isMobile,
    isTouch: runtime.isTouch,
    mood: runtime.moodEnabled ? runtime.mood : 'neutral',
    isNight: skyClock.isNight,
    starAlpha: skyClock.starAlpha,
    sunPos: skyClock.sunPos,
    lightColor: palette.lightColor,
    groundColor: palette.ground,
    ridge3Color: palette.ridge3,
    lightX: skyClock.lightPos.x,
    lightY: skyClock.lightPos.y,
    markBuffersReady: runtime.markBuffersReady,
    reportFrameSample: runtime.reportFrameSample,
    subscribeResume: runtime.subscribeResume,
    getStableViewportHeight: runtime.getStableViewportHeight,
  })

  const prevSeasonRef = useRef(season)
  const prevFrostRef = useRef(frost)
  const prevTierRef = useRef(runtime.fxTier)
  const prevPausedRef = useRef(runtime.paused)
  const prevReducedRef = useRef(runtime.reducedMotion)
  const prevModeRef = useRef(effectsMode)

  useEffect(() => {
    const s = stateRef.current
    s.isNight = skyClock.isNight
    s.starAlpha = skyClock.starAlpha
    s.sunPos = skyClock.sunPos
    s.lightColor = palette.lightColor
    s.groundColor = palette.ground
    s.ridge3Color = palette.ridge3
    s.lightX = skyClock.lightPos.x
    s.lightY = skyClock.lightPos.y
    s.frost = frost
    s.effectsMode = effectsMode
    s.fxTier = runtime.fxTier
    s.tierConfig = runtime.tierConfig
    s.paused = runtime.paused
    s.reducedMotion = runtime.reducedMotion
    s.isMobile = runtime.isMobile
    s.isTouch = runtime.isTouch
    s.mood = runtime.moodEnabled ? runtime.mood : 'neutral'
    s.markBuffersReady = runtime.markBuffersReady
    s.reportFrameSample = runtime.reportFrameSample
    s.subscribeResume = runtime.subscribeResume
    s.getStableViewportHeight = runtime.getStableViewportHeight

    // Handle season and frost changes independently so simultaneous updates never skip frost.
    const seasonChanged = prevSeasonRef.current !== season
    const frostChanged = prevFrostRef.current !== frost
    if (seasonChanged) {
      prevSeasonRef.current = season
      s.season = season
      s.onSeasonChange?.(season, frost)
    }
    if (frostChanged) {
      prevFrostRef.current = frost
      s.onFrostChange?.(frost)
    }
    if (prevTierRef.current !== runtime.fxTier || prevModeRef.current !== effectsMode) {
      prevTierRef.current = runtime.fxTier
      prevModeRef.current = effectsMode
      s.onTierChange?.(runtime.fxTier, effectsMode)
    }
    if (prevPausedRef.current !== runtime.paused || prevReducedRef.current !== runtime.reducedMotion) {
      prevPausedRef.current = runtime.paused
      prevReducedRef.current = runtime.reducedMotion
      s.onLifecycleChange?.()
    }
  }, [
    season,
    frost,
    effectsMode,
    runtime.fxTier,
    runtime.tierConfig,
    runtime.paused,
    runtime.reducedMotion,
    runtime.isMobile,
    runtime.isTouch,
    runtime.mood,
    runtime.moodEnabled,
    runtime.markBuffersReady,
    runtime.reportFrameSample,
    runtime.subscribeResume,
    runtime.getStableViewportHeight,
    skyClock.isNight,
    skyClock.starAlpha,
    skyClock.sunPos,
    skyClock.lightPos.x,
    skyClock.lightPos.y,
    palette.lightColor,
    palette.ground,
    palette.ridge3,
  ])

  useEffect(() => {
    const canvas = canvasRef.current
    const skyEl = skyRef?.current || canvas?.parentElement
    if (!canvas || !skyEl) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined
    const stateObj = stateRef.current

    const pool = createParticlePool(MAX_POOL)
    const grass = createGrassPool()
    const birds = createBirdPool()
    const droplets = createDropletPool(MAX_DROPLETS)
    const paddy = createPaddyPool()
    const bolt = createBoltBuffer(48)
    const cardFrost = createCardFrostState()
    const limiter = createFixedStepLimiter(30)

    const initialCfg = stateRef.current.tierConfig
    const noiseScale = initialCfg.tier === 'low' || stateRef.current.isMobile ? 0.5 : 1

    let grassCount = Math.max(24, Math.round(90 * initialCfg.grassScale))
    let birdCount = initialCfg.birdCount
    let dropletCount = initialCfg.dropletCount
    let paddyCount = Math.max(48, Math.round(160 * initialCfg.paddyScale))
    let diyas = createDiyaRow(initialCfg.diyaCount)
    let dewPts = createDewPoints(initialCfg.dewCount)

    seedGrassPool(grass, grassCount)
    seedPaddyPool(paddy, paddyCount)

    // Pre-built seasonal offscreen buffers (hydrated during requestIdleCallback so first frame stays fast)
    let rainStreakSprite = createRainStreakSprite()
    let thunderheads = null
    let winterFogs = null
    let fogScratch = null
    let milkyWayCanvas = null
    let buffersWarmed = false
    let idleHandle = 0
    let idleTimer = 0

    const ensureSeasonalBuffers = (activeSeason) => {
      if (!rainStreakSprite) rainStreakSprite = createRainStreakSprite()
      const cfg = stateRef.current.tierConfig
      if (activeSeason === 'monsoon' && !thunderheads) {
        thunderheads = createThunderheadLayers(noiseScale)
      }
      if (activeSeason === 'winter') {
        if (!milkyWayCanvas) milkyWayCanvas = createMilkyWayCanvas(noiseScale)
        if (cfg.winterFog && !winterFogs) {
          winterFogs = createWinterFogLayers(noiseScale)
          fogScratch = createFogScratch()
        }
      }
    }

    const warmAllBuffersIdle = () => {
      ensureSeasonalBuffers(stateRef.current.season)
      if (!thunderheads) thunderheads = createThunderheadLayers(noiseScale)
      if (!milkyWayCanvas) milkyWayCanvas = createMilkyWayCanvas(noiseScale)
      if (stateRef.current.tierConfig.winterFog && !winterFogs) {
        winterFogs = createWinterFogLayers(noiseScale)
        fogScratch = createFogScratch()
      }
      buffersWarmed = true
      stateRef.current.markBuffersReady?.(performance.now())
    }

    const scheduleIdleWarmup = () => {
      const run = () => {
        idleHandle = 0
        idleTimer = 0
        if (!cancelled) warmAllBuffersIdle()
      }
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(run, { timeout: 650 })
      } else {
        idleTimer = window.setTimeout(run, 180)
      }
    }

    let cancelled = false
    let fogPartX = -999
    let fogPartY = -999
    let fogPartAlpha = 0
    const shootingStar = { active: false, timer: 10 + Math.random() * 14, life: 0, dur: 0.75, x: 0, y: 0, vx: 0, vy: 0 }

    const testRainbow =
      typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('rainbow') === '1'

    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0
    let running = false
    let elapsedTime = 0
    let isScrolling = false
    let scrollIdleTimer = 0
    let resizeTimer = 0
    let inView = true

    // Cached last-written CSS custom property values so style writes happen only when delta > 0.05px
    let lastWrittenPx = NaN
    let lastWrittenPy = NaN
    let lastWrittenGx = NaN
    let lastWrittenGy = NaN

    // Parallax & pointer interaction state
    let pointerX = 0
    let pointerY = 0
    let lastPtrClientX = -999
    let scrollYOffset = 0
    let tiltX = 0
    let tiltY = 0
    let baseBeta = null
    let baseGamma = null
    let curPx = 0
    let curPy = 0
    let cloudGustX = 0
    let cloudGustY = 0
    let cloudGustVx = 0
    let cloudGustVy = 0
    let lastPointerFxMs = -Infinity
    let fxTriggerCount = 0
    let pendingTouch = null

    let pointerWindTarget = 0.14
    let windAngle = 0.16
    let nextBoltTimer = 10 + Math.random() * 15
    let rainCycleTime = testRainbow ? 162 : 0

    let summerLayerFade = stateRef.current.season === 'summer' ? 1 : 0
    let monsoonLayerFade = stateRef.current.season === 'monsoon' ? 1 : 0
    let autumnLayerFade = stateRef.current.season === 'autumn' ? 1 : 0
    let winterLayerFade = stateRef.current.season === 'winter' ? 1 : 0

    const writeParallaxVars = (px, py, gx, gy) => {
      if (isNaN(lastWrittenPx) || Math.abs(px - lastWrittenPx) > CSS_VAR_EPSILON) {
        lastWrittenPx = px
        skyEl.style.setProperty('--px', `${px.toFixed(2)}px`)
      }
      if (isNaN(lastWrittenPy) || Math.abs(py - lastWrittenPy) > CSS_VAR_EPSILON) {
        lastWrittenPy = py
        skyEl.style.setProperty('--py', `${py.toFixed(2)}px`)
      }
      if (isNaN(lastWrittenGx) || Math.abs(gx - lastWrittenGx) > CSS_VAR_EPSILON) {
        lastWrittenGx = gx
        skyEl.style.setProperty('--cloud-gust-x', `${gx.toFixed(2)}px`)
      }
      if (isNaN(lastWrittenGy) || Math.abs(gy - lastWrittenGy) > CSS_VAR_EPSILON) {
        lastWrittenGy = gy
        skyEl.style.setProperty('--cloud-gust-y', `${gy.toFixed(2)}px`)
      }
    }

    const flock = { active: false, timer: 3.5, x: -160, y: 120, vx: 72, vy: -6 }
    const startFlock = () => {
      flock.active = true
      const fromLeft = Math.random() > 0.35
      flock.x = fromLeft ? -140 : width + 140
      flock.y = height * (0.16 + Math.random() * 0.2)
      flock.vx = (fromLeft ? 1 : -1) * (62 + Math.random() * 24)
      flock.vy = -4 - Math.random() * 8
      for (let i = 0; i < birdCount; i++) {
        const row = Math.ceil(i / 2)
        const side = i % 2 === 0 ? -1 : 1
        birds[i].ox = -Math.sign(flock.vx) * row * (20 + Math.random() * 10)
        birds[i].oy = side * row * (10 + Math.random() * 5) + (Math.random() - 0.5) * 6
        birds[i].scale = 0.72 + (1 - row / Math.max(1, birdCount)) * 0.42
        birds[i].flapSpeed = 5.4 + Math.random() * 2.2
        birds[i].phase = Math.random() * Math.PI * 2
      }
    }

    const getMoodParticleBoost = () => {
      const m = stateRef.current.mood
      if (m === 'good') return 1.12
      if (m === 'low') return 1.06
      return 1
    }

    const currentTarget = () => {
      const st = stateRef.current
      return targetCountForSeason(st.season, st.tierConfig.particleScale * getMoodParticleBoost(), st.frost)
    }

    const syncDatasetStats = () => {
      const st = stateRef.current
      const { active, stale } = countActiveSeasonParticles(pool, st.season, MAX_POOL)
      canvas.dataset.season = st.season
      canvas.dataset.activeParticles = String(active)
      canvas.dataset.staleParticles = String(stale)
      canvas.dataset.targetParticles = String(currentTarget())
      canvas.dataset.fxCount = String(fxTriggerCount)
    }

    const seedFn = (slot, targetSeason, fadeIn) => {
      seedParticle(
        slot,
        targetSeason,
        width || window.innerWidth,
        height || window.innerHeight,
        true,
        fadeIn,
        stateRef.current.lightX
      )
    }

    const seedInitial = (activeSeason) => {
      for (let i = 0; i < MAX_POOL; i++) pool[i].active = false
      const target = currentTarget()
      topUpSeasonParticles({
        pool,
        season: activeSeason,
        targetCount: target,
        spawnBudget: MAX_POOL,
        seedFn: (slot, s) => seedFn(slot, s, false),
        fadeIn: false,
      })
      summerLayerFade = activeSeason === 'summer' ? 1 : 0
      monsoonLayerFade = activeSeason === 'monsoon' ? 1 : 0
      autumnLayerFade = activeSeason === 'autumn' ? 1 : 0
      winterLayerFade = activeSeason === 'winter' ? 1 : 0
      syncDatasetStats()
    }

    const applySeasonChange = (nextSeason, frostEnabled) => {
      if (stateRef.current.reducedMotion) {
        seedInitial(nextSeason)
        renderFrame(0.016, true)
        return
      }
      beginSeasonTransition(pool, nextSeason, frostEnabled, MAX_POOL)
      topUpSeasonParticles({
        pool,
        season: nextSeason,
        targetCount: currentTarget(),
        spawnBudget: 24,
        seedFn,
        fadeIn: true,
      })
      ensureSeasonalBuffers(nextSeason)
      syncDatasetStats()
    }

    stateRef.current.onSeasonChange = (nextSeason, frostEnabled) => {
      applySeasonChange(nextSeason, frostEnabled)
    }

    stateRef.current.onFrostChange = (enabled) => {
      if (stateRef.current.season !== 'winter') return
      if (!enabled) {
        beginSeasonTransition(pool, 'winter', false, MAX_POOL)
      } else {
        beginSeasonTransition(pool, 'winter', true, MAX_POOL)
        topUpSeasonParticles({
          pool,
          season: 'winter',
          targetCount: currentTarget(),
          spawnBudget: 20,
          seedFn,
          fadeIn: true,
        })
      }
      syncDatasetStats()
    }

    const applyTierConfig = () => {
      const cfg = stateRef.current.tierConfig
      grassCount = Math.max(24, Math.round(90 * cfg.grassScale))
      birdCount = cfg.birdCount
      dropletCount = cfg.dropletCount
      paddyCount = Math.max(48, Math.round(160 * cfg.paddyScale))
      if (diyas.length !== cfg.diyaCount) diyas = createDiyaRow(cfg.diyaCount)
      if (dewPts.length !== cfg.dewCount) dewPts = createDewPoints(cfg.dewCount)
      const target = currentTarget()
      trimSeasonParticles(pool, stateRef.current.season, target, MAX_POOL)
      resize(false)
      syncDatasetStats()
    }

    stateRef.current.onTierChange = () => {
      applyTierConfig()
      syncRunState()
    }

    stateRef.current.onLifecycleChange = () => {
      syncRunState()
    }

    const resize = (force = false) => {
      const rect = skyEl.getBoundingClientRect()
      const maxDpr = stateRef.current.tierConfig.maxDpr
      const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr)
      const nextW = Math.max(300, Math.round(rect.width || window.innerWidth))
      const rawH = Math.round(rect.height || window.innerHeight)
      const stableH =
        stateRef.current.isMobile || stateRef.current.isTouch ? stateRef.current.getStableViewportHeight() : rawH
      const nextH = Math.max(300, Math.max(rawH, stableH))

      const dw = Math.abs(nextW - width)
      const dh = Math.abs(nextH - height)
      const dprChanged = Math.abs(nextDpr - dpr) > 0.01
      if (!force && width > 0 && dw <= 2 && dh <= 2 && !dprChanged) {
        return
      }

      const oldW = width
      const oldH = height
      width = nextW
      height = nextH
      dpr = nextDpr
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      markCardRectsDirty(cardFrost)

      if (oldW === 0 || oldH === 0) {
        seedDroplets(droplets, MAX_DROPLETS, width, height)
      } else {
        // Rescale positions proportionally instead of reseeding droplets or particles on resize
        rescaleParticles(pool, oldW, oldH, width, height, MAX_POOL)
        rescaleDroplets(droplets, MAX_DROPLETS, oldW, oldH, width, height)
      }

      if (stateRef.current.reducedMotion) renderFrame(0.016, true)
    }

    const renderFrame = (dt, isStatic = false) => {
      const st = stateRef.current
      const cfg = st.tierConfig
      if (!isStatic) elapsedTime += dt
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, width, height)

      // Smoothly top up particles for active season within per-frame spawn budget
      if (!isStatic) {
        topUpSeasonParticles({
          pool,
          season: st.season,
          targetCount: currentTarget(),
          spawnBudget: 16,
          seedFn,
          fadeIn: true,
        })
      }

      if (st.reducedMotion) {
        if (curPx !== 0 || curPy !== 0 || cloudGustX !== 0 || cloudGustY !== 0) {
          curPx = 0
          curPy = 0
          cloudGustX = 0
          cloudGustY = 0
          writeParallaxVars(0, 0, 0, 0)
        }
      } else {
        const targetPx = Math.max(-18, Math.min(18, pointerX + tiltX))
        const targetPy = Math.max(-12, Math.min(12, pointerY + tiltY + scrollYOffset))
        curPx += (targetPx - curPx) * Math.min(1, dt * 8)
        curPy += (targetPy - curPy) * Math.min(1, dt * 8)

        cloudGustVx += (-cloudGustX * 3.2 - cloudGustVx * 2.8) * dt
        cloudGustVy += (-cloudGustY * 3.2 - cloudGustVy * 2.8) * dt
        cloudGustX += cloudGustVx * dt
        cloudGustY += cloudGustVy * dt

        writeParallaxVars(curPx, curPy, cloudGustX, cloudGustY)
      }

      const fadeRate = dt / 0.9
      if (!isStatic) {
        summerLayerFade =
          st.season === 'summer' ? Math.min(1, summerLayerFade + fadeRate) : Math.max(0, summerLayerFade - fadeRate)
        monsoonLayerFade =
          st.season === 'monsoon' ? Math.min(1, monsoonLayerFade + fadeRate) : Math.max(0, monsoonLayerFade - fadeRate)
        autumnLayerFade =
          st.season === 'autumn' ? Math.min(1, autumnLayerFade + fadeRate) : Math.max(0, autumnLayerFade - fadeRate)
        winterLayerFade =
          st.season === 'winter' ? Math.min(1, winterLayerFade + fadeRate) : Math.max(0, winterLayerFade - fadeRate)
      } else {
        summerLayerFade = st.season === 'summer' ? 1 : 0
        monsoonLayerFade = st.season === 'monsoon' ? 1 : 0
        autumnLayerFade = st.season === 'autumn' ? 1 : 0
        winterLayerFade = st.season === 'winter' ? 1 : 0
      }

      // Summer additive-bloom sun
      drawSummerSunBloom(ctx, width, height, st.sunPos, curPx, curPy, summerLayerFade)

      // Autumn low golden sun & drifting volumetric god-rays
      drawGodRays(ctx, width, height, st.sunPos, st.lightColor, elapsedTime, curPx, curPy, autumnLayerFade)

      // Winter Milky Way band (night), rare shooting star, low sun, & scrolling valley fog
      if (winterLayerFade > 0.01) {
        if (!milkyWayCanvas) milkyWayCanvas = createMilkyWayCanvas(noiseScale)
        if (cfg.winterFog && !winterFogs) {
          winterFogs = createWinterFogLayers(noiseScale)
          fogScratch = createFogScratch()
        }
        if (!isStatic && fogPartAlpha > 0) {
          fogPartAlpha = Math.max(0, fogPartAlpha - dt * 0.45)
        }
        drawMilkyWay(ctx, milkyWayCanvas, width, height, st.starAlpha, curPx, curPy, winterLayerFade)
        drawRareShootingStar(ctx, width, height, shootingStar, dt, isStatic, st.starAlpha, winterLayerFade)
        drawWinterSun(ctx, width, height, st.sunPos, curPx, curPy, winterLayerFade)
        if (cfg.winterFog && winterFogs?.length) {
          const fogDayFade = st.isNight ? 0.12 : Math.max(0.18, 1 - st.starAlpha * 0.85)
          drawWinterFog(
            ctx,
            winterFogs,
            fogScratch,
            width,
            height,
            elapsedTime,
            curPx,
            curPy,
            fogPartX,
            fogPartY,
            fogPartAlpha,
            winterLayerFade * fogDayFade
          )
        }
      }

      // Monsoon: 3-min rain cycle, smooth wind gusts, lightning (10-25s), 3 offscreen thunderhead layers
      let sunbreak = 0
      if (monsoonLayerFade > 0.01) {
        if (!thunderheads) thunderheads = createThunderheadLayers(noiseScale)
        if (!isStatic) {
          rainCycleTime = (rainCycleTime + dt) % 180
          const ambientGust = Math.sin(elapsedTime * 0.27) * 0.16 + Math.sin(elapsedTime * 0.68) * 0.07
          const moodTension = st.mood === 'low' ? 0.08 : st.mood === 'good' ? -0.04 : 0
          const targetWind = Math.max(-0.46, Math.min(0.46, pointerWindTarget + ambientGust + moodTension))
          windAngle += (targetWind - windAngle) * Math.min(1, dt * 3.5)

          if (st.season === 'monsoon') {
            nextBoltTimer -= dt
            if (nextBoltTimer <= 0) {
              const bx = width * (0.14 + Math.random() * 0.72)
              triggerLightningBolt(bolt, bx, height * 0.18, height * 0.78)
              nextBoltTimer = (st.mood === 'low' ? 8 : 11) + Math.random() * 14
            }
          }
          if (bolt.alpha > 0) {
            bolt.alpha = Math.max(0, bolt.alpha - dt / 0.65)
          }
        }

        if (rainCycleTime >= 160) {
          const p = rainCycleTime - 160
          sunbreak = p < 4 ? p / 4 : p > 16 ? (20 - p) / 4 : 1
          sunbreak = Math.max(0, Math.min(1, sunbreak))
        }
        // Good attendance mood gently brings out a whisper of rainbow warmth during daytime
        const rainbowStrength = Math.max(sunbreak, st.mood === 'good' && !st.isNight ? 0.22 : 0)

        const nightFactor = st.isNight ? 1 : Math.max(0, Math.min(1, st.starAlpha * 0.85))
        drawSunbreakAndRainbow(ctx, width, height, st.lightX, rainbowStrength * monsoonLayerFade, st.isNight)

        ctx.save()
        ctx.globalAlpha = monsoonLayerFade
        drawThunderheads(ctx, thunderheads, width, height, elapsedTime, curPx, curPy, nightFactor, bolt, sunbreak)
        drawLightningBolt(ctx, bolt, width, height, st.isNight)
        ctx.restore()
      }

      // Dusk hero flock (more lively when attendance mood is good)
      const activeDuskFade = Math.max(summerLayerFade, autumnLayerFade)
      const moodRoostBoost = st.mood === 'good' ? 0.16 : 0
      const isDuskRoost =
        activeDuskFade > 0.2 &&
        st.sunPos?.visible &&
        st.sunPos.altitude <= 0.35 + moodRoostBoost &&
        st.sunPos.altitude >= -0.08
      if (isDuskRoost) {
        if (!isStatic) {
          if (!flock.active) {
            flock.timer -= dt
            if (flock.timer <= 0) {
              startFlock()
              flock.timer = st.mood === 'good' ? 45 : 90
            }
          } else {
            flock.x += flock.vx * dt
            flock.y += flock.vy * dt
            if (flock.x < -220 || flock.x > width + 220) flock.active = false
          }
        }
        if (flock.active || isStatic) {
          const fx = isStatic ? width * 0.52 : flock.x + curPx * 0.3
          const fy = isStatic ? height * 0.24 : flock.y + curPy * 0.2
          ctx.strokeStyle = st.groundColor
          ctx.globalAlpha = 0.78 * activeDuskFade
          for (let i = 0; i < birdCount; i++) {
            const b = birds[i]
            const bx = fx + (isStatic ? (i - birdCount / 2) * 24 : b.ox)
            const by = fy + (isStatic ? Math.abs(i - birdCount / 2) * 10 : b.oy)
            const wing = isStatic ? 0.5 : elapsedTime * b.flapSpeed + b.phase
            drawBird(ctx, bx, by, b.scale, wing)
          }
          ctx.globalAlpha = 1
        }
      }

      // Continuous smoothstep blend between summer dust (0) and night fireflies (1)
      const fireflyBlend = computeFireflyBlend(st.starAlpha)
      const windSlope = Math.tan(windAngle)
      const rainScale = 1 - sunbreak * 0.55
      const nightRainDim = st.isNight ? 0.28 + bolt.alpha * 0.72 : 1
      const rainRot = -Math.atan(windSlope)

      // First pass: update particles + draw non-batched particles (snow, autumn, summer)
      // Rain strokes are batched by depth plane below to minimize state changes and allocations.
      let hasFarRain = false
      let hasMidRain = false
      const moodSparkle = st.mood === 'good' ? 1.18 : 1

      for (let i = 0; i < MAX_POOL; i++) {
        const p = pool[i]
        if (!p.active) continue

        if (!isStatic) {
          if (p.fadingOut) {
            p.fade -= fadeRate
            if (p.fade <= 0) {
              p.active = false
              continue
            }
          } else if (p.fade < 1) {
            p.fade = Math.min(1, p.fade + fadeRate)
          }

          p.gx *= Math.max(0, 1 - dt * 2.4)
          p.gy *= Math.max(0, 1 - dt * 2.4)
          p.phase += dt * (p.season === 'summer' ? 1.9 - 0.5 * fireflyBlend : 1.6)

          if (p.season === 'winter') {
            p.x += (p.vx + p.gx + Math.sin(p.phase) * 12) * dt
            p.y += (p.vy + p.gy) * dt
          } else if (p.season === 'monsoon') {
            p.x += windSlope * p.vy * dt
            p.y += p.vy * dt
          } else if (p.season === 'autumn') {
            p.x += (p.vx + p.gx + Math.sin(p.phase * 1.15) * 22) * dt
            p.y += (p.vy + p.gy) * dt
            p.rot += p.vrot * dt
          } else {
            // Smoothly blend velocity between rising sunlit dust and hovering low fireflies
            const dustVx = p.vx + p.gx + Math.sin(p.phase) * 9
            const dustVy = p.vy + p.gy + Math.cos(p.phase * 0.7) * 4
            const targetLow = height * 0.78
            const pull = (targetLow - p.y) * 0.14
            const flyVx = Math.sin(p.phase * 0.75) * 14 + Math.cos(p.phase * p.freq2) * 8 + p.gx
            const flyVy = Math.cos(p.phase * 0.6) * 8 + pull + p.gy
            p.x += (dustVx + (flyVx - dustVx) * fireflyBlend) * dt
            p.y += (dustVy + (flyVy - dustVy) * fireflyBlend) * dt
          }

          if (p.y > height + 40 || p.y < -50 || p.x > width + 110 || p.x < -110) {
            if (p.fadingOut || p.burst) {
              p.active = false
              continue
            }
            seedParticle(p, p.season, width, height, p.season === 'summer', false, st.lightX)
            if (p.season === 'winter' || p.season === 'monsoon' || p.season === 'autumn') {
              p.y = -25
              p.x = Math.random() * (width + 140) - 70
            } else if (p.season === 'summer' && fireflyBlend < 0.5) {
              p.y = height - 10 - Math.random() * 80
            }
          }
        }

        const parallaxX = curPx * 0.55 * p.depth
        const parallaxY = curPy * 0.45 * p.depth
        const drawX = p.x + parallaxX
        const drawY = p.y + parallaxY
        const a = p.alpha * p.fade
        if (a <= 0.01) continue

        if (p.season === 'winter') {
          if (p.size > 2.4) {
            ctx.globalAlpha = a * 0.28 * moodSparkle
            ctx.fillStyle = st.lightColor
            ctx.beginPath()
            ctx.arc(drawX, drawY, p.size * 2.1, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.globalAlpha = Math.min(1, a * moodSparkle)
          ctx.fillStyle = p.kind === 0 ? '#f0f9ff' : st.lightColor
          ctx.beginPath()
          ctx.arc(drawX, drawY, p.size, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.season === 'monsoon') {
          if (sunbreak > 0.1 && i % 4 !== 0) continue
          if (p.kind === 0) hasFarRain = true
          else if (p.kind === 1) hasMidRain = true
          else if (rainStreakSprite) {
            // Near plane rain uses pre-rendered streak sprite with setTransform (zero per-particle gradient!)
            const cos = Math.cos(rainRot) * dpr
            const sin = Math.sin(rainRot) * dpr
            ctx.setTransform(cos, sin, -sin, cos, drawX * dpr, drawY * dpr)
            ctx.globalAlpha = Math.min(1, a * rainScale * nightRainDim)
            ctx.drawImage(rainStreakSprite, -3, 0, 6, p.size)
          }
        } else if (p.season === 'autumn') {
          // Use setTransform directly instead of save/restore per autumn particle
          const cos = Math.cos(p.rot) * dpr
          const sin = Math.sin(p.rot) * dpr
          ctx.setTransform(cos, sin, -sin, cos, drawX * dpr, drawY * dpr)
          ctx.globalAlpha = a
          drawAutumnParticle(ctx, p.size, p.kind, p.color, p.phase * p.freq2)
        } else {
          // Continuous dust <-> firefly glow transition
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          if (fireflyBlend < 0.99) {
            const dxSun = Math.abs(drawX / Math.max(1, width) - st.lightX)
            const beamBoost = Math.max(0.35, 1 - dxSun * 1.6)
            const shimmer = 0.55 + 0.45 * Math.sin(p.phase * 1.3)
            ctx.globalAlpha = a * 0.58 * beamBoost * shimmer * (1 - fireflyBlend) * moodSparkle
            ctx.fillStyle = st.lightColor
            ctx.beginPath()
            ctx.arc(drawX, drawY, p.size, 0, Math.PI * 2)
            ctx.fill()
          }
          if (fireflyBlend > 0.01) {
            const pulse = Math.pow(0.5 + 0.5 * Math.sin(p.phase * 1.5), 1.6)
            const glowAlpha = a * (0.22 + 0.78 * pulse) * fireflyBlend * moodSparkle
            const rOuter = p.size * (3.0 + pulse * 1.6)
            ctx.globalCompositeOperation = 'lighter'
            ctx.globalAlpha = Math.min(1, glowAlpha * 0.52)
            ctx.fillStyle = '#d9f99d'
            ctx.beginPath()
            ctx.arc(drawX, drawY, rOuter, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalAlpha = Math.min(1, glowAlpha * 1.1)
            ctx.fillStyle = '#fffde0'
            ctx.beginPath()
            ctx.arc(drawX, drawY, p.size * 0.82, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalCompositeOperation = 'source-over'
          }
        }
      }

      // Restore base DPR transform after per-particle transforms
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalCompositeOperation = 'source-over'

      // Batched far-plane and mid-plane rain strokes (2 draw calls total instead of 100+)
      if (hasFarRain) {
        ctx.beginPath()
        for (let i = 0; i < MAX_POOL; i++) {
          const p = pool[i]
          if (!p.active || p.season !== 'monsoon' || p.kind !== 0) continue
          if (sunbreak > 0.1 && i % 4 !== 0) continue
          const drawX = p.x + curPx * 0.55 * p.depth
          const drawY = p.y + curPy * 0.45 * p.depth
          ctx.moveTo(drawX, drawY)
          ctx.lineTo(drawX + windSlope * p.size, drawY + p.size)
        }
        ctx.strokeStyle = '#87a8c4'
        ctx.lineWidth = 0.8
        ctx.globalAlpha = Math.min(1, 0.3 * rainScale * nightRainDim * monsoonLayerFade)
        ctx.stroke()
      }

      if (hasMidRain) {
        ctx.beginPath()
        for (let i = 0; i < MAX_POOL; i++) {
          const p = pool[i]
          if (!p.active || p.season !== 'monsoon' || p.kind !== 1) continue
          if (sunbreak > 0.1 && i % 4 !== 0) continue
          const drawX = p.x + curPx * 0.55 * p.depth
          const drawY = p.y + curPy * 0.45 * p.depth
          ctx.moveTo(drawX, drawY)
          ctx.lineTo(drawX + windSlope * p.size, drawY + p.size)
        }
        ctx.strokeStyle = '#b2d5ef'
        ctx.lineWidth = 1.2
        ctx.globalAlpha = Math.min(1, 0.45 * rainScale * nightRainDim * monsoonLayerFade)
        ctx.stroke()
      }

      ctx.globalAlpha = 1

      // Summer foreground tall dry grass
      drawDryGrass(ctx, grass, grassCount, width, height, elapsedTime, dt, isStatic, curPx, st, summerLayerFade)

      // Autumn golden paddy/millet field + dusk/night Diwali diya rows
      if (autumnLayerFade > 0.01) {
        drawPaddyField(
          ctx,
          paddy,
          paddyCount,
          width,
          height,
          elapsedTime,
          dt,
          isStatic,
          curPx,
          st.groundColor,
          st.lightColor,
          st.isNight,
          autumnLayerFade
        )
        const diyaFactor = st.isNight ? 1 : Math.max(0, Math.min(1, (0.28 - (st.sunPos?.altitude ?? 1)) / 0.3))
        drawDiyas(ctx, diyas, width, height, elapsedTime, curPx, diyaFactor, autumnLayerFade)
      }

      // Winter foreground grass + dew-sparkle points, and optional frost card snow
      if (winterLayerFade > 0.01) {
        drawWinterGrassAndDew(
          ctx,
          dewPts,
          width,
          height,
          elapsedTime,
          curPx,
          st.groundColor,
          st.lightColor,
          st.isNight,
          winterLayerFade
        )
        if (st.frost && cfg.cardFrost && !st.isTouch) {
          updateAndDrawCardFrost(
            ctx,
            cardFrost,
            pool,
            MAX_POOL,
            dt,
            elapsedTime,
            width,
            height,
            isStatic,
            winterLayerFade
          )
        }
      }

      // Monsoon wet glossy foreground, swaying coconut/banana palms, and glass droplets
      if (monsoonLayerFade > 0.01) {
        drawWetGroundAndPalms(
          ctx,
          width,
          height,
          windAngle,
          elapsedTime,
          curPx,
          st.groundColor,
          st.lightColor,
          bolt.alpha,
          sunbreak,
          monsoonLayerFade
        )
        drawGlassDroplets(
          ctx,
          droplets,
          dropletCount,
          width,
          height,
          dt,
          isStatic,
          st.lightX,
          st.lightColor,
          monsoonLayerFade
        )
      }

      if (!isStatic) {
        syncDatasetStats()
      }
    }

    const tick = (now) => {
      if (!running) return
      const cfg = stateRef.current.tierConfig
      const targetFps = isScrolling && cfg.tier === 'low' ? cfg.scrollThrottleFps : cfg.targetFps
      const step = limiter.consume(now, targetFps)
      if (!step.shouldDraw) {
        raf = window.requestAnimationFrame(tick)
        return
      }
      if (buffersWarmed) {
        stateRef.current.reportFrameSample?.(step.elapsedMs, now)
      }
      renderFrame(step.dt, false)
      raf = window.requestAnimationFrame(tick)
    }

    const syncRunState = () => {
      const st = stateRef.current
      const shouldRun = !st.paused && inView && !st.reducedMotion && st.effectsMode !== 'off'
      if (shouldRun && !running) {
        running = true
        limiter.reset(performance.now())
        raf = window.requestAnimationFrame(tick)
      } else if (!shouldRun && running) {
        running = false
        if (raf) window.cancelAnimationFrame(raf)
        raf = 0
      }
      if (st.reducedMotion) {
        renderFrame(0.016, true)
      }
    }

    resize(true)
    seedInitial(stateRef.current.season)
    syncRunState()
    scheduleIdleWarmup()

    const unsubResume = stateRef.current.subscribeResume?.(() => {
      limiter.reset(performance.now())
      syncRunState()
    })

    const ro = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        resizeTimer = 0
        resize(false)
      }, RESIZE_DEBOUNCE_MS)
    })
    ro.observe(skyEl)

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true
        syncRunState()
      },
      { threshold: 0.01 }
    )
    io.observe(skyEl)

    const triggerSceneEffectAt = (cx, cy) => {
      const now = performance.now()
      if (now - lastPointerFxMs < POINTER_FX_COOLDOWN_MS) return
      lastPointerFxMs = now
      fxTriggerCount++
      const st = stateRef.current

      if (st.season === 'summer') {
        const dirX = cx < width * 0.5 ? 1 : -1
        for (let i = 0; i < MAX_POOL; i++) {
          const p = pool[i]
          if (!p.active || p.season !== 'summer') continue
          const dx = p.x - cx
          const dy = p.y - cy
          const d = Math.hypot(dx, dy)
          const falloff = Math.max(0.25, 1 - d / (Math.max(width, height) * 0.65))
          const ux = d > 1 ? dx / d : dirX
          const uy = d > 1 ? dy / d : -0.4
          p.gx += (ux * 140 + dirX * 55) * falloff
          p.gy += (uy * 110 - 35) * falloff
        }
        for (let i = 0; i < grassCount; i++) {
          const b = grass[i]
          const bx = b.xNorm * width
          const dist = Math.abs(bx - cx)
          const falloff = Math.max(0.2, 1 - dist / (width * 0.55))
          const pushDir = bx >= cx ? 1 : -1
          b.vel += pushDir * 6.5 * falloff
        }
        cloudGustVx += dirX * 42
        cloudGustVy += (cy < height * 0.5 ? 1 : -1) * 8
      } else if (st.season === 'monsoon') {
        const bx = Math.max(40, Math.min(width - 40, cx + (Math.random() - 0.5) * 40))
        triggerLightningBolt(bolt, bx, height * 0.16, height * 0.8)
        nextBoltTimer = 10 + Math.random() * 15
      } else if (st.season === 'autumn') {
        let spawned = 0
        const burstMax = st.tierConfig.tier === 'low' ? 7 : 14
        for (let i = 0; i < MAX_POOL && spawned < burstMax; i++) {
          const p = pool[i]
          if (p.active) continue
          seedParticle(p, 'autumn', width, height, false, false, st.lightX)
          p.burst = true
          p.x = cx + (Math.random() - 0.5) * 20
          p.y = cy + (Math.random() - 0.5) * 20
          const ang = Math.random() * Math.PI * 2
          const spd = 65 + Math.random() * 125
          p.gx = Math.cos(ang) * spd
          p.gy = Math.sin(ang) * spd - 45
          spawned++
        }
      } else if (st.season === 'winter') {
        fogPartX = cx
        fogPartY = cy
        fogPartAlpha = 1
      }
      syncDatasetStats()
    }

    const onPointerMove = (e) => {
      const st = stateRef.current
      if (st.reducedMotion || st.isTouch || e.pointerType === 'touch') return
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const nx = (e.clientX / w - 0.5) * 2
      const ny = (e.clientY / h - 0.5) * 2
      pointerX = nx * 14
      pointerY = ny * 7

      if (st.season === 'summer') {
        const vx = lastPtrClientX < 0 ? 0 : e.clientX - lastPtrClientX
        const sweep = Math.max(-36, Math.min(36, vx))
        const proxY = e.clientY > h * 0.45 ? 1 : 0.35
        if (Math.abs(sweep) > 0.5) {
          for (let i = 0; i < grassCount; i++) {
            const b = grass[i]
            const bx = b.xNorm * width
            const dist = Math.abs(bx - e.clientX)
            if (dist < 150) {
              b.vel += sweep * 0.16 * (1 - dist / 150) * proxY
            }
          }
        }
      } else if (st.season === 'monsoon') {
        pointerWindTarget = nx * 0.34
      } else if (st.season === 'autumn') {
        const vx = lastPtrClientX < 0 ? 0 : e.clientX - lastPtrClientX
        const sweep = Math.max(-32, Math.min(32, vx))
        if (Math.abs(sweep) > 0.5) {
          for (let i = 0; i < MAX_POOL; i++) {
            const p = pool[i]
            if (!p.active || p.season !== 'autumn') continue
            const dx = p.x - e.clientX
            const dy = p.y - e.clientY
            const dist = Math.hypot(dx, dy)
            if (dist < 160) {
              const f = 1 - dist / 160
              p.gx += (sweep * 2.2 + (dx / (dist + 6)) * 24) * f
              p.gy += (-18 + (dy / (dist + 6)) * 12) * f
            }
          }
          for (let i = 0; i < paddyCount; i++) {
            const g = paddy[i]
            const gx = g.xNorm * width
            const dist = Math.abs(gx - e.clientX)
            if (dist < 150) g.stirVel += sweep * 0.14 * (1 - dist / 150)
          }
        }
      } else if (st.season === 'winter') {
        fogPartX = e.clientX
        fogPartY = e.clientY
        fogPartAlpha = 1
        if (st.frost && st.tierConfig.cardFrost) {
          brushCardFrost(cardFrost, e.clientX, e.clientY)
          const vx = lastPtrClientX < 0 ? 0 : e.clientX - lastPtrClientX
          const sweep = Math.max(-28, Math.min(28, vx))
          if (Math.abs(sweep) > 0.5) {
            for (let i = 0; i < MAX_POOL; i++) {
              const p = pool[i]
              if (!p.active || p.season !== 'winter') continue
              const dx = p.x - e.clientX
              const dy = p.y - e.clientY
              const dist = Math.hypot(dx, dy)
              if (dist < 130) {
                const f = 1 - dist / 130
                p.gx += (sweep * 1.8 + (dx / (dist + 6)) * 18) * f
                p.gy += (-14 + (dy / (dist + 6)) * 10) * f
              }
            }
          }
        }
      }
      lastPtrClientX = e.clientX
    }

    const onPointerDown = (e) => {
      if (stateRef.current.reducedMotion) return
      if (!shouldTriggerScenePointer(e.target)) {
        pendingTouch = null
        return
      }
      if (e.pointerType === 'touch') {
        // Require a deliberate tap on empty background (verified on pointerup so scrolling never fires FX)
        pendingTouch = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }
        return
      }
      triggerSceneEffectAt(e.clientX, e.clientY)
    }

    const onPointerUp = (e) => {
      if (!pendingTouch || e.pointerId !== pendingTouch.id) return
      const pt = pendingTouch
      pendingTouch = null
      const dist = Math.hypot(e.clientX - pt.x, e.clientY - pt.y)
      const dur = performance.now() - pt.t
      if (dist <= TOUCH_TAP_MAX_MOVE_PX && dur <= TOUCH_TAP_MAX_MS && shouldTriggerScenePointer(e.target)) {
        triggerSceneEffectAt(e.clientX, e.clientY)
      }
    }

    const onPointerCancel = () => {
      pendingTouch = null
    }

    const onScroll = () => {
      const st = stateRef.current
      if (st.reducedMotion) return
      markCardRectsDirty(cardFrost)
      // Never pause on scroll; low tier only reduces frame rate during active scroll.
      if (!isScrolling) {
        isScrolling = true
      }
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer)
      scrollIdleTimer = window.setTimeout(() => {
        scrollIdleTimer = 0
        isScrolling = false
      }, 160)
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      scrollYOffset = (ratio - 0.5) * -8
    }

    const onTilt = (e) => {
      const st = stateRef.current
      if (st.reducedMotion || st.isTouch || e.gamma == null || e.beta == null) return
      if (baseGamma === null) baseGamma = e.gamma
      if (baseBeta === null) baseBeta = e.beta
      const dg = Math.max(-30, Math.min(30, e.gamma - baseGamma))
      const db = Math.max(-30, Math.min(30, e.beta - baseBeta))
      tiltX = (dg / 30) * 10
      tiltY = (db / 30) * 6
    }

    const onScenePulse = (e) => {
      if (stateRef.current.reducedMotion) return
      const kind = e?.detail?.kind || 'soft'
      if (kind === 'celebrate') {
        cloudGustVx += 28
        if (stateRef.current.season === 'monsoon') rainCycleTime = 164
        triggerSceneEffectAt(width * 0.5, height * 0.34)
      } else {
        cloudGustVx += (Math.random() > 0.5 ? 1 : -1) * 14
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('pointerup', onPointerUp, { passive: true })
    window.addEventListener('pointercancel', onPointerCancel, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('deviceorientation', onTilt, { passive: true })
    window.addEventListener('att:scene-pulse', onScenePulse)

    return () => {
      cancelled = true
      running = false
      if (raf) window.cancelAnimationFrame(raf)
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer)
      if (resizeTimer) window.clearTimeout(resizeTimer)
      if (idleHandle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleHandle)
      if (idleTimer) window.clearTimeout(idleTimer)
      unsubResume?.()
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('deviceorientation', onTilt)
      window.removeEventListener('att:scene-pulse', onScenePulse)
      stateObj.onSeasonChange = null
      stateObj.onFrostChange = null
      stateObj.onTierChange = null
      stateObj.onLifecycleChange = null
    }
  }, [skyRef])

  return <canvas ref={canvasRef} className="scene-canvas" aria-hidden="true" />
}

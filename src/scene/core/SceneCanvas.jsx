import { useEffect, useRef } from 'react'
import {
  createBoltBuffer,
  createDropletPool,
  createThunderheadLayers,
  drawGlassDroplets,
  drawLightningBolt,
  drawSunbreakAndRainbow,
  drawThunderheads,
  drawWetGroundAndPalms,
  seedDroplets,
  triggerLightningBolt,
} from '../seasons/monsoon'

const MAX_POOL = 220
const MAX_GRASS = 96
const MAX_BIRDS = 9
const MAX_DROPLETS = 10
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
import { detectDeviceLowPower, isTouchDevice } from './effects'
const GRASS_PALETTE = ['#7a6139', '#947849', '#b08f57', '#5c4828', '#c4a46a']

const SEASON_COUNTS = {
  winter: 118,
  monsoon: 165,
  autumn: 44, // 25-45 range for amaltas/gulmohar petals & peepal leaves
  summer: 46,
}

function targetCountFor(season, lite, mobile) {
  const base = SEASON_COUNTS[season] || 60
  if (lite) return Math.max(10, Math.floor(base * 0.35))
  if (mobile) return Math.max(14, Math.floor(base * 0.55))
  return base
}

function createPool() {
  const pool = new Array(MAX_POOL)
  for (let i = 0; i < MAX_POOL; i++) {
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

function createGrassPool() {
  const blades = new Array(MAX_GRASS)
  for (let i = 0; i < MAX_GRASS; i++) {
    blades[i] = {
      xNorm: i / (MAX_GRASS - 1),
      height: 44,
      width: 2.2,
      lean: 0,
      angle: 0,
      vel: 0,
      phase: 0,
      color: GRASS_PALETTE[0],
      tipHighlight: false,
    }
  }
  return blades
}

function seedGrassPool(blades, count) {
  for (let i = 0; i < MAX_GRASS; i++) {
    const b = blades[i]
    const slot = i < count ? i / Math.max(1, count - 1) : 0
    b.xNorm = Math.min(1, Math.max(0, slot + (Math.random() - 0.5) * 0.025))
    b.height = 42 + Math.random() * 58
    b.width = 1.6 + Math.random() * 1.9
    b.lean = (Math.random() - 0.5) * 0.24
    b.angle = b.lean
    b.vel = 0
    b.phase = Math.random() * Math.PI * 2
    b.color = GRASS_PALETTE[Math.floor(Math.random() * GRASS_PALETTE.length)]
    b.tipHighlight = Math.random() > 0.45
  }
}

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
    // 3 depth planes: 0 = far (thin, slow, blue-grey), 1 = mid (normal), 2 = near (long, fast, bright streak)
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
    // 0 = amaltas petal (golden-yellow), 1 = gulmohar petal (orange-red), 2 = heart-shaped peepal leaf
    const r = Math.random()
    p.kind = r < 0.34 ? 0 : r < 0.68 ? 1 : 2
    p.size = p.kind === 2 ? 6.5 + Math.random() * 4.5 * p.depth : 5.0 + Math.random() * 4.0 * p.depth
    p.vx = 16 + Math.random() * 26
    p.vy = (26 + Math.random() * 34) * p.depth
    p.alpha = 0.84 + Math.random() * 0.16
    p.rot = Math.random() * Math.PI * 2
    p.vrot = (Math.random() - 0.5) * 2.4
    p.freq2 = 1.4 + Math.random() * 1.4 // 3D flip speed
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

export default function SceneCanvas({ skyRef, season, skyClock, palette, frost = true, effectsMode = 'full', onMeasuredLowPower }) {
  const canvasRef = useRef(null)
  const stateRef = useRef({
    season,
    frost,
    effectsMode,
    isNight: skyClock.isNight,
    starAlpha: skyClock.starAlpha,
    sunPos: skyClock.sunPos,
    lightColor: palette.lightColor,
    groundColor: palette.ground,
    ridge3Color: palette.ridge3,
    lightX: skyClock.lightPos.x,
    lightY: skyClock.lightPos.y,
  })

  const prevSeasonRef = useRef(season)
  const prevFrostRef = useRef(frost)
  const prevEffectsRef = useRef(effectsMode)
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

    if (prevSeasonRef.current !== season) {
      prevSeasonRef.current = season
      s.season = season
      s.onSeasonChange?.(season)
    } else if (prevFrostRef.current !== frost) {
      prevFrostRef.current = frost
      s.onFrostChange?.(frost)
    }
    if (prevEffectsRef.current !== effectsMode) {
      prevEffectsRef.current = effectsMode
      s.onEffectsChange?.(effectsMode)
    }
  }, [
    season,
    frost,
    effectsMode,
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
    if (!canvas || !skyEl) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const touch = isTouchDevice()
    const mobile = touch || window.innerWidth <= 768
    let lowPower = stateRef.current.effectsMode === 'lite' || detectDeviceLowPower()
    const pool = createPool()
    const grass = createGrassPool()
    let grassCount = lowPower ? 32 : mobile ? 52 : 90
    seedGrassPool(grass, grassCount)
    const birds = createBirdPool()
    const birdCount = lowPower ? 5 : 9

    // Lazy-allocated seasonal buffers so inactive seasons incur zero FBM startup cost
    const noiseScale = lowPower || mobile ? 0.5 : 1
    let thunderheads = null
    const bolt = createBoltBuffer(48)
    const droplets = createDropletPool(MAX_DROPLETS)
    let dropletCount = lowPower ? 3 : mobile ? 5 : 8
    seedDroplets(droplets, dropletCount, window.innerWidth, window.innerHeight)

    const paddy = createPaddyPool()
    let paddyCount = lowPower ? 56 : mobile ? 90 : 160
    seedPaddyPool(paddy, paddyCount)
    const diyas = createDiyaRow(lowPower ? 8 : 16)

    let winterFogs = null
    let fogScratch = null
    let milkyWayCanvas = null
    const dewPts = createDewPoints(lowPower ? 12 : mobile ? 20 : 34)
    const shootingStar = { active: false, timer: 10 + Math.random() * 14, life: 0, dur: 0.75, x: 0, y: 0, vx: 0, vy: 0 }
    const cardFrost = createCardFrostState()
    let fogPartX = -999
    let fogPartY = -999
    let fogPartAlpha = 0

    const testRainbow =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('rainbow') === '1'

    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0
    let running = false
    let lastTime = performance.now()
    let elapsedTime = 0
    let isScrolling = false
    let scrollIdleTimer = 0
    let slowFrameCount = 0
    let sampledFrames = 0
    let measuredDowngraded = false

    let tabHidden = typeof document !== 'undefined' && document.hidden
    let inView = true
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let reducedMotion = Boolean(motionQuery?.matches)

    // Parallax + interaction state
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

    // Monsoon wind angle, lightning cadence (10-25s), and 3-min rain cycle (20s sunbreak + rainbow)
    let pointerWindTarget = 0.14
    let windAngle = 0.16
    let nextBoltTimer = 10 + Math.random() * 15
    let rainCycleTime = testRainbow ? 162 : 0

    let summerLayerFade = stateRef.current.season === 'summer' ? 1 : 0
    let monsoonLayerFade = stateRef.current.season === 'monsoon' ? 1 : 0
    let autumnLayerFade = stateRef.current.season === 'autumn' ? 1 : 0
    let winterLayerFade = stateRef.current.season === 'winter' ? 1 : 0

    const flock = {
      active: false,
      timer: 3.5,
      x: -160,
      y: 120,
      vx: 72,
      vy: -6,
    }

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
        birds[i].scale = 0.72 + (1 - row / birdCount) * 0.42
        birds[i].flapSpeed = 5.4 + Math.random() * 2.2
        birds[i].phase = Math.random() * Math.PI * 2
      }
    }

    const seedInitial = (activeSeason) => {
      for (let i = 0; i < MAX_POOL; i++) pool[i].active = false
      const count = activeSeason === 'winter' && !stateRef.current.frost ? 0 : targetCountFor(activeSeason, lowPower, mobile)
      for (let i = 0; i < count; i++) {
        seedParticle(
          pool[i],
          activeSeason,
          width || window.innerWidth,
          height || window.innerHeight,
          true,
          false,
          stateRef.current.lightX
        )
      }
      summerLayerFade = activeSeason === 'summer' ? 1 : 0
      monsoonLayerFade = activeSeason === 'monsoon' ? 1 : 0
      autumnLayerFade = activeSeason === 'autumn' ? 1 : 0
      winterLayerFade = activeSeason === 'winter' ? 1 : 0
    }

    stateRef.current.onSeasonChange = (nextSeason) => {
      if (reducedMotion) {
        seedInitial(nextSeason)
        renderFrame(0.016, true)
        return
      }
      for (let i = 0; i < MAX_POOL; i++) {
        if (pool[i].active && pool[i].season !== nextSeason) {
          pool[i].fadingOut = true
        }
      }
      let spawned = 0
      const target = nextSeason === 'winter' && !stateRef.current.frost ? 0 : targetCountFor(nextSeason, lowPower, mobile)
      for (let i = 0; i < MAX_POOL && spawned < target; i++) {
        if (!pool[i].active) {
          seedParticle(pool[i], nextSeason, width, height, true, true, stateRef.current.lightX)
          spawned++
        }
      }
    }

    stateRef.current.onFrostChange = (enabled) => {
      if (stateRef.current.season !== 'winter') return
      if (!enabled) {
        for (let i = 0; i < MAX_POOL; i++) {
          if (pool[i].active && pool[i].season === 'winter') pool[i].fadingOut = true
        }
      } else {
        let spawned = 0
        const target = targetCountFor('winter', lowPower, mobile)
        for (let i = 0; i < MAX_POOL && spawned < target; i++) {
          if (!pool[i].active) {
            seedParticle(pool[i], 'winter', width, height, true, true, stateRef.current.lightX)
            spawned++
          }
        }
      }
    }

    const resize = () => {
      const rect = skyEl.getBoundingClientRect()
      const maxDpr = mobile || lowPower ? 1.5 : 2
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
      width = Math.max(300, Math.round(rect.width || window.innerWidth))
      height = Math.max(300, Math.round(rect.height || window.innerHeight))
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      markCardRectsDirty(cardFrost)
      seedDroplets(droplets, dropletCount, width, height)
      if (reducedMotion) renderFrame(0.016, true)
    }

    stateRef.current.onEffectsChange = (mode) => {
      lowPower = mode === 'lite' || (mode !== 'full' && (detectDeviceLowPower() || measuredDowngraded))
      grassCount = lowPower ? 32 : mobile ? 52 : 90
      dropletCount = lowPower ? 3 : mobile ? 5 : 8
      paddyCount = lowPower ? 56 : mobile ? 90 : 160
      resize()
      seedInitial(stateRef.current.season)
      syncRunState()
    }

    const drawSummerSunBloom = (st, fade) => {
      if (fade <= 0.01 || !st.sunPos?.visible) return
      const elev = st.sunPos.altitude
      const vis = Math.min(1, Math.max(0, (elev + 0.1) / 0.16)) * fade
      if (vis <= 0.01) return

      const sx = st.sunPos.x * width + curPx * 0.18
      const sy = st.sunPos.y * height + curPy * 0.14
      const minDim = Math.min(width, height)
      const isLow = elev < 0.28

      ctx.save()
      ctx.globalCompositeOperation = 'lighter'

      const outerR = minDim * (isLow ? 0.44 : 0.36)
      const gOuter = ctx.createRadialGradient(sx, sy, 0, sx, sy, outerR)
      if (isLow) {
        gOuter.addColorStop(0, `rgba(255, 224, 150, ${(0.42 * vis).toFixed(3)})`)
        gOuter.addColorStop(0.35, `rgba(251, 146, 60, ${(0.22 * vis).toFixed(3)})`)
        gOuter.addColorStop(0.7, `rgba(217, 70, 110, ${(0.08 * vis).toFixed(3)})`)
        gOuter.addColorStop(1, 'rgba(0, 0, 0, 0)')
      } else {
        gOuter.addColorStop(0, `rgba(255, 253, 240, ${(0.48 * vis).toFixed(3)})`)
        gOuter.addColorStop(0.3, `rgba(254, 243, 199, ${(0.22 * vis).toFixed(3)})`)
        gOuter.addColorStop(0.7, `rgba(253, 224, 71, ${(0.07 * vis).toFixed(3)})`)
        gOuter.addColorStop(1, 'rgba(0, 0, 0, 0)')
      }
      ctx.fillStyle = gOuter
      ctx.beginPath()
      ctx.arc(sx, sy, outerR, 0, Math.PI * 2)
      ctx.fill()

      const coreR = minDim * (isLow ? 0.095 : 0.075)
      const gCore = ctx.createRadialGradient(sx, sy, 0, sx, sy, coreR)
      gCore.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * vis).toFixed(3)})`)
      gCore.addColorStop(
        0.32,
        isLow ? `rgba(255, 232, 175, ${(0.72 * vis).toFixed(3)})` : `rgba(255, 252, 230, ${(0.76 * vis).toFixed(3)})`
      )
      gCore.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = gCore
      ctx.beginPath()
      ctx.arc(sx, sy, coreR, 0, Math.PI * 2)
      ctx.fill()

      const discR = isLow ? 25 : 20
      ctx.globalAlpha = 0.92 * vis
      ctx.fillStyle = isLow ? '#fff5d6' : '#ffffff'
      ctx.beginPath()
      ctx.arc(sx, sy, discR, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const drawDryGrass = (st, dt, isStatic, fade) => {
      if (fade <= 0.01) return
      ctx.save()
      ctx.globalAlpha = 0.88 * fade
      const baseY = height + 4

      for (let i = 0; i < grassCount; i++) {
        const b = grass[i]
        if (!isStatic) {
          const breeze =
            Math.sin(elapsedTime * 1.15 + b.phase + b.xNorm * 6) * 0.07 +
            Math.sin(elapsedTime * 2.3 + b.xNorm * 14) * 0.025
          const target = b.lean + breeze
          const force = (target - b.angle) * 28 - b.vel * 4.6
          b.vel += force * dt
          b.angle += b.vel * dt
        }

        const bx = b.xNorm * width + curPx * 1.05
        const tipX = bx + Math.sin(b.angle) * b.height
        const tipY = baseY - Math.cos(b.angle) * b.height
        const ctrlX = bx + Math.sin(b.angle * 0.45) * b.height * 0.52
        const ctrlY = baseY - b.height * 0.55

        ctx.strokeStyle = b.tipHighlight && !st.isNight ? b.color : st.groundColor
        ctx.lineWidth = b.width
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(bx, baseY)
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY)
        ctx.stroke()

        if (b.tipHighlight && !st.isNight) {
          ctx.fillStyle = st.lightColor
          ctx.globalAlpha = 0.28 * fade
          ctx.beginPath()
          ctx.arc(tipX, tipY, b.width * 0.65, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = 0.88 * fade
        }
      }
      ctx.restore()
    }

    const renderFrame = (dt, isStatic = false) => {
      const st = stateRef.current
      if (!isStatic) elapsedTime += dt
      ctx.clearRect(0, 0, width, height)

      if (reducedMotion) {
        if (curPx !== 0 || curPy !== 0 || cloudGustX !== 0 || cloudGustY !== 0) {
          curPx = 0
          curPy = 0
          cloudGustX = 0
          cloudGustY = 0
          skyEl.style.setProperty('--px', '0px')
          skyEl.style.setProperty('--py', '0px')
          skyEl.style.setProperty('--cloud-gust-x', '0px')
          skyEl.style.setProperty('--cloud-gust-y', '0px')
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

        skyEl.style.setProperty('--px', `${curPx.toFixed(2)}px`)
        skyEl.style.setProperty('--py', `${curPy.toFixed(2)}px`)
        skyEl.style.setProperty('--cloud-gust-x', `${cloudGustX.toFixed(2)}px`)
        skyEl.style.setProperty('--cloud-gust-y', `${cloudGustY.toFixed(2)}px`)
      }

      const fadeRate = dt / 0.9
      if (!isStatic) {
        summerLayerFade = st.season === 'summer' ? Math.min(1, summerLayerFade + fadeRate) : Math.max(0, summerLayerFade - fadeRate)
        monsoonLayerFade = st.season === 'monsoon' ? Math.min(1, monsoonLayerFade + fadeRate) : Math.max(0, monsoonLayerFade - fadeRate)
        autumnLayerFade = st.season === 'autumn' ? Math.min(1, autumnLayerFade + fadeRate) : Math.max(0, autumnLayerFade - fadeRate)
        winterLayerFade = st.season === 'winter' ? Math.min(1, winterLayerFade + fadeRate) : Math.max(0, winterLayerFade - fadeRate)
      } else {
        summerLayerFade = st.season === 'summer' ? 1 : 0
        monsoonLayerFade = st.season === 'monsoon' ? 1 : 0
        autumnLayerFade = st.season === 'autumn' ? 1 : 0
        winterLayerFade = st.season === 'winter' ? 1 : 0
      }

      // Summer additive-bloom white-hot sun
      drawSummerSunBloom(st, summerLayerFade)

      // Autumn low golden sun & drifting volumetric god-rays
      drawGodRays(ctx, width, height, st.sunPos, st.lightColor, elapsedTime, curPx, curPy, autumnLayerFade)

      // Winter Milky Way band (night), rare shooting star, low pale-gold sun, & scrolling valley fog
      if (winterLayerFade > 0.01) {
        if (!winterFogs) {
          winterFogs = lowPower ? [] : createWinterFogLayers(noiseScale)
          fogScratch = lowPower ? null : createFogScratch()
          milkyWayCanvas = createMilkyWayCanvas(noiseScale)
        }
        if (!isStatic && fogPartAlpha > 0) {
          fogPartAlpha = Math.max(0, fogPartAlpha - dt * 0.45)
        }
        drawMilkyWay(ctx, milkyWayCanvas, width, height, st.starAlpha, curPx, curPy, winterLayerFade)
        drawRareShootingStar(ctx, width, height, shootingStar, dt, isStatic, st.starAlpha, winterLayerFade)
        drawWinterSun(ctx, width, height, st.sunPos, curPx, curPy, winterLayerFade)
        if (!lowPower && winterFogs.length) {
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
        if (!thunderheads) {
          thunderheads = createThunderheadLayers(noiseScale)
        }
        if (!isStatic) {
          rainCycleTime = (rainCycleTime + dt) % 180
          const ambientGust =
            Math.sin(elapsedTime * 0.27) * 0.16 +
            Math.sin(elapsedTime * 0.68) * 0.07
          const targetWind = Math.max(-0.46, Math.min(0.46, pointerWindTarget + ambientGust))
          windAngle += (targetWind - windAngle) * Math.min(1, dt * 3.5)

          if (st.season === 'monsoon') {
            nextBoltTimer -= dt
            if (nextBoltTimer <= 0) {
              const bx = width * (0.14 + Math.random() * 0.72)
              triggerLightningBolt(bolt, bx, height * 0.18, height * 0.78)
              nextBoltTimer = 10 + Math.random() * 15
            }
          }
          if (bolt.alpha > 0) {
            bolt.alpha = Math.max(0, bolt.alpha - dt / 0.6) // ~600ms decay
          }
        }

        // 20s sunbreak window at 160..180s with 4s ease-in / 4s ease-out
        if (rainCycleTime >= 160) {
          const p = rainCycleTime - 160
          sunbreak = p < 4 ? p / 4 : p > 16 ? (20 - p) / 4 : 1
          sunbreak = Math.max(0, Math.min(1, sunbreak))
        }

        const nightFactor = st.isNight ? 1 : Math.max(0, Math.min(1, st.starAlpha * 0.85))
        drawSunbreakAndRainbow(ctx, width, height, st.lightX, sunbreak * monsoonLayerFade, st.isNight)

        ctx.save()
        ctx.globalAlpha = monsoonLayerFade
        drawThunderheads(ctx, thunderheads, width, height, elapsedTime, curPx, curPy, nightFactor, bolt, sunbreak)
        drawLightningBolt(ctx, bolt, width, height)
        ctx.restore()
      }

      // Dusk hero flock: summer parakeets/crows OR autumn birds returning to roost
      const activeDuskFade = Math.max(summerLayerFade, autumnLayerFade)
      const isDuskRoost =
        activeDuskFade > 0.2 &&
        st.sunPos?.visible &&
        st.sunPos.altitude <= 0.35 &&
        st.sunPos.altitude >= -0.08
      if (isDuskRoost) {
        if (!isStatic) {
          if (!flock.active) {
            flock.timer -= dt
            if (flock.timer <= 0) {
              startFlock()
              flock.timer = 90
            }
          } else {
            flock.x += flock.vx * dt
            flock.y += flock.vy * dt
            if (flock.x < -220 || flock.x > width + 220) {
              flock.active = false
            }
          }
        }
        if (flock.active || isStatic) {
          const fx = isStatic ? width * 0.52 : flock.x + curPx * 0.3
          const fy = isStatic ? height * 0.24 : flock.y + curPy * 0.2
          ctx.save()
          ctx.strokeStyle = st.groundColor
          ctx.globalAlpha = 0.78 * activeDuskFade
          for (let i = 0; i < birdCount; i++) {
            const b = birds[i]
            const bx = fx + (isStatic ? (i - birdCount / 2) * 24 : b.ox)
            const by = fy + (isStatic ? Math.abs(i - birdCount / 2) * 10 : b.oy)
            const wing = isStatic ? 0.5 : elapsedTime * b.flapSpeed + b.phase
            drawBird(ctx, bx, by, b.scale, wing)
          }
          ctx.restore()
        }
      }

      const fireflyMode = st.season === 'summer' && st.starAlpha > 0.2
      const windSlope = Math.tan(windAngle)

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
          p.phase += dt * (p.season === 'summer' ? (fireflyMode ? 1.4 : 1.9) : 1.6)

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
          } else if (fireflyMode) {
            const targetLow = height * 0.78
            const pull = (targetLow - p.y) * 0.14
            p.x += (Math.sin(p.phase * 0.75) * 14 + Math.cos(p.phase * p.freq2) * 8 + p.gx) * dt
            p.y += (Math.cos(p.phase * 0.6) * 8 + pull + p.gy) * dt
          } else {
            p.x += (p.vx + p.gx + Math.sin(p.phase) * 9) * dt
            p.y += (p.vy + p.gy + Math.cos(p.phase * 0.7) * 4) * dt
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
            } else if (p.season === 'summer' && !fireflyMode) {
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
            ctx.globalAlpha = a * 0.28
            ctx.fillStyle = st.lightColor
            ctx.beginPath()
            ctx.arc(drawX, drawY, p.size * 2.1, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.globalAlpha = a
          ctx.fillStyle = p.kind === 0 ? '#f0f9ff' : st.lightColor
          ctx.beginPath()
          ctx.arc(drawX, drawY, p.size, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.season === 'monsoon') {
          // Thin rain during the ~20s sunbreak
          if (sunbreak > 0.1 && (i % 4 !== 0)) continue
          const rainScale = 1 - sunbreak * 0.55
          const dx = windSlope * p.size
          const dy = p.size
          const nightDim = st.isNight ? (0.28 + bolt.alpha * 0.72) : 1

          if (p.kind === 2) {
            // Near plane: long, fast, bright with motion-blur streak gradient
            const grad = ctx.createLinearGradient(drawX, drawY, drawX + dx, drawY + dy)
            grad.addColorStop(0, 'rgba(224, 244, 255, 0)')
            grad.addColorStop(0.65, `rgba(224, 244, 255, ${(a * rainScale * nightDim * 0.75).toFixed(3)})`)
            grad.addColorStop(1, `rgba(255, 255, 255, ${(a * rainScale * nightDim).toFixed(3)})`)
            ctx.strokeStyle = grad
            ctx.lineWidth = 2.0
            ctx.beginPath()
            ctx.moveTo(drawX, drawY)
            ctx.lineTo(drawX + dx, drawY + dy)
            ctx.stroke()
          } else {
            ctx.globalAlpha = a * rainScale * nightDim
            ctx.strokeStyle = p.color
            ctx.lineWidth = p.kind === 0 ? 0.75 : 1.2
            ctx.beginPath()
            ctx.moveTo(drawX, drawY)
            ctx.lineTo(drawX + dx, drawY + dy)
            ctx.stroke()
          }
        } else if (p.season === 'autumn') {
          ctx.save()
          ctx.translate(drawX, drawY)
          ctx.rotate(p.rot)
          ctx.globalAlpha = a
          drawAutumnParticle(ctx, p.size, p.kind, p.color, p.phase * p.freq2)
          ctx.restore()
        } else if (fireflyMode) {
          const pulse = Math.pow(0.5 + 0.5 * Math.sin(p.phase * 1.5), 1.6)
          const glowAlpha = a * (0.22 + 0.78 * pulse) * Math.min(1, st.starAlpha * 1.25)
          const rOuter = p.size * (3.0 + pulse * 1.6)
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = glowAlpha * 0.55
          ctx.fillStyle = '#d9f99d'
          ctx.beginPath()
          ctx.arc(drawX, drawY, rOuter, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = Math.min(1, glowAlpha * 1.15)
          ctx.fillStyle = '#fffde0'
          ctx.beginPath()
          ctx.arc(drawX, drawY, p.size * 0.8, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        } else {
          const dxSun = Math.abs(drawX / Math.max(1, width) - st.lightX)
          const beamBoost = Math.max(0.35, 1 - dxSun * 1.6)
          const shimmer = 0.55 + 0.45 * Math.sin(p.phase * 1.3)
          ctx.globalAlpha = a * 0.58 * beamBoost * shimmer
          ctx.fillStyle = st.lightColor
          ctx.beginPath()
          ctx.arc(drawX, drawY, p.size, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1

      // Summer foreground tall dry grass
      drawDryGrass(st, dt, isStatic, summerLayerFade)

      // Autumn mid-ground golden paddy/millet field + dusk/night Diwali diya rows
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
        const diyaFactor = st.isNight
          ? 1
          : Math.max(0, Math.min(1, (0.28 - (st.sunPos?.altitude ?? 1)) / 0.30))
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
        if (st.frost && !touch && !lowPower) {
          updateAndDrawCardFrost(ctx, cardFrost, pool, MAX_POOL, dt, elapsedTime, width, height, isStatic, winterLayerFade)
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
    }

    const tick = (now) => {
      if (!running) return
      const deltaMs = now - lastTime
      const minFrameMs = mobile || lowPower ? 33 : 0
      if (deltaMs < minFrameMs) {
        raf = window.requestAnimationFrame(tick)
        return
      }
      lastTime = now
      const dt = Math.min(0.06, Math.max(0.001, deltaMs / 1000))
      if (!measuredDowngraded && !lowPower && stateRef.current.effectsMode !== 'full' && sampledFrames < 24) {
        sampledFrames++
        if (deltaMs > 55) slowFrameCount++
        if (sampledFrames >= 12 && slowFrameCount >= 5) {
          measuredDowngraded = true
          lowPower = true
          onMeasuredLowPower?.()
          stateRef.current.onEffectsChange?.('lite')
        }
      }
      renderFrame(dt, false)
      raf = window.requestAnimationFrame(tick)
    }

    const syncRunState = () => {
      const appEl = skyEl.closest('.app')
      if (appEl) appEl.setAttribute('data-paused', tabHidden || isScrolling ? 'true' : 'false')
      const shouldRun = !tabHidden && inView && !reducedMotion && !isScrolling && stateRef.current.effectsMode !== 'off'
      if (shouldRun && !running) {
        running = true
        lastTime = performance.now()
        raf = window.requestAnimationFrame(tick)
      } else if (!shouldRun && running) {
        running = false
        if (raf) window.cancelAnimationFrame(raf)
        raf = 0
      }
      if (reducedMotion) {
        renderFrame(0.016, true)
      }
    }

    resize()
    seedInitial(stateRef.current.season)
    syncRunState()

    const ro = new ResizeObserver(resize)
    ro.observe(skyEl)

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true
        syncRunState()
      },
      { threshold: 0.01 }
    )
    io.observe(skyEl)

    const onVis = () => {
      tabHidden = document.hidden
      syncRunState()
    }
    document.addEventListener('visibilitychange', onVis)

    const onMotionChange = (e) => {
      reducedMotion = e.matches
      syncRunState()
    }
    motionQuery?.addEventListener?.('change', onMotionChange)

    const onPointerMove = (e) => {
      if (reducedMotion || touch || e.pointerType === 'touch') return
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const nx = (e.clientX / w - 0.5) * 2
      const ny = (e.clientY / h - 0.5) * 2
      pointerX = nx * 14
      pointerY = ny * 7

      if (stateRef.current.season === 'summer') {
        const vx = lastPtrClientX < 0 ? 0 : e.clientX - lastPtrClientX
        const sweep = Math.max(-36, Math.min(36, vx))
        const proxY = e.clientY > h * 0.45 ? 1 : 0.35
        if (Math.abs(sweep) > 0.5) {
          for (let i = 0; i < grassCount; i++) {
            const b = grass[i]
            const bx = b.xNorm * width
            const dist = Math.abs(bx - e.clientX)
            if (dist < 150) {
              const falloff = 1 - dist / 150
              b.vel += sweep * 0.16 * falloff * proxY
            }
          }
        }
      } else if (stateRef.current.season === 'monsoon') {
        // Pointer drags the wind direction across the storm
        pointerWindTarget = nx * 0.34
      } else if (stateRef.current.season === 'autumn') {
        // Pointer stirs falling petals & the golden paddy/millet grain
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
            if (dist < 150) {
              g.stirVel += sweep * 0.14 * (1 - dist / 150)
            }
          }
        }
      } else if (stateRef.current.season === 'winter') {
        // Pointer locally parts the valley fog, swirls nearby snowflakes, and brushes card snow
        fogPartX = e.clientX
        fogPartY = e.clientY
        fogPartAlpha = 1
        if (stateRef.current.frost) {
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
      if (reducedMotion) return
      const cx = e.clientX
      const cy = e.clientY

      if (stateRef.current.season === 'summer') {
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
      } else if (stateRef.current.season === 'monsoon') {
        // Click triggers an immediate lightning strike near the pointer
        const bx = Math.max(40, Math.min(width - 40, cx + (Math.random() - 0.5) * 40))
        triggerLightningBolt(bolt, bx, height * 0.16, height * 0.80)
        nextBoltTimer = 10 + Math.random() * 15
      } else if (stateRef.current.season === 'autumn') {
        // Click scatters a burst of amaltas, gulmohar & peepal petals
        let spawned = 0
        const burstMax = lowPower ? 7 : 14
        for (let i = 0; i < MAX_POOL && spawned < burstMax; i++) {
          const p = pool[i]
          if (p.active) continue
          seedParticle(p, 'autumn', width, height, false, false, stateRef.current.lightX)
          p.burst = true
          p.x = cx + (Math.random() - 0.5) * 20
          p.y = cy + (Math.random() - 0.5) * 20
          const ang = Math.random() * Math.PI * 2
          const spd = 65 + Math.random() * 125
          p.gx = Math.cos(ang) * spd
          p.gy = Math.sin(ang) * spd - 45
          spawned++
        }
      }
    }

    const onScroll = () => {
      if (reducedMotion) return
      markCardRectsDirty(cardFrost)
      if (!isScrolling && (mobile || lowPower)) {
        isScrolling = true
        syncRunState()
      }
      if (scrollIdleTimer) clearTimeout(scrollIdleTimer)
      scrollIdleTimer = setTimeout(() => {
        scrollIdleTimer = 0
        if (isScrolling) {
          isScrolling = false
          syncRunState()
        }
      }, 150)
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      scrollYOffset = (ratio - 0.5) * -8
    }

    const onTilt = (e) => {
      if (reducedMotion || touch || e.gamma == null || e.beta == null) return
      if (baseGamma === null) baseGamma = e.gamma
      if (baseBeta === null) baseBeta = e.beta
      const dg = Math.max(-30, Math.min(30, e.gamma - baseGamma))
      const db = Math.max(-30, Math.min(30, e.beta - baseBeta))
      tiltX = (dg / 30) * 10
      tiltY = (db / 30) * 6
    }

    if (!touch) {
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('deviceorientation', onTilt, { passive: true })
    }
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      running = false
      if (raf) window.cancelAnimationFrame(raf)
      if (scrollIdleTimer) clearTimeout(scrollIdleTimer)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      motionQuery?.removeEventListener?.('change', onMotionChange)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('deviceorientation', onTilt)
    }
  }, [skyRef])

  return <canvas ref={canvasRef} className="scene-canvas" aria-hidden="true" />
}

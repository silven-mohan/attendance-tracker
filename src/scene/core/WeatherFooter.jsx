// SPDX-License-Identifier: MIT

import { useEffect, useRef } from 'react'
import { AMALTAS_COLORS, drawAutumnParticle, GULMOHAR_COLORS, PEEPAL_COLORS } from '../seasons/autumn'
import { formatRgb, lerpOklch, parseColor } from './palettes'
import { generateSeasonRidges } from './ridges'
import { createFixedStepLimiter } from './runtime'
import { useSceneRuntime } from './SceneRuntimeContext'

const BOTANICAL_COLORS = [...AMALTAS_COLORS, ...GULMOHAR_COLORS, ...PEEPAL_COLORS]
const OVERHANG = 56
const CROSSFADE_SEC = 0.9
const RESIZE_DEBOUNCE_MS = 120

function withAlpha(colorStr, alpha) {
  const c = parseColor(colorStr)
  c.a = Math.max(0, Math.min(1, alpha))
  return formatRgb(c)
}

function readSceneVars(el) {
  const sky = document.querySelector('.sky') || el.closest('.app') || document.documentElement
  const app = el.closest('.app')
  const cs = getComputedStyle(sky)
  const get = (k, fb) => cs.getPropertyValue(k).trim() || fb
  const lightXStr = get('--light-x', '50%')
  const lightX = Math.max(0, Math.min(1, parseFloat(lightXStr) / 100 || 0.5))
  const sceneLum = Math.max(0, Math.min(1, parseFloat(get('--scene-lum', '0.2')) || 0.2))
  const tod = app?.getAttribute('data-tod') || 'day'
  const frostParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('frost') : null
  const fAttr = app?.getAttribute('data-frost')
  const frost = frostParam === '0' ? false : fAttr !== null && fAttr !== undefined ? fAttr !== 'false' : true

  return {
    ground: get('--ground', '#061322'),
    ridge3: get('--ridge-3', '#0e2238'),
    ridge2: get('--ridge-2', '#1f3e5e'),
    lightColor: get('--light-color', '#dbeafe'),
    glow: get('--glow', '#93c5fd'),
    acc: get('--acc', '#7dd3fc'),
    lightX,
    sceneLum,
    tod,
    frost,
  }
}

function sampleContourY(normPts, xNorm) {
  if (!normPts?.length) return 0.85
  const n = normPts.length
  const scaled = Math.max(0, Math.min(n - 1, xNorm * (n - 1)))
  const i0 = Math.floor(scaled)
  const i1 = Math.min(n - 1, i0 + 1)
  const f = scaled - i0
  return normPts[i0].yNorm + (normPts[i1].yNorm - normPts[i0].yNorm) * f
}

export default function WeatherFooter({ season, todayMd = '', effectsMode = 'auto' }) {
  const footerRef = useRef(null)
  const canvasRef = useRef(null)
  const runtime = useSceneRuntime()

  const propRef = useRef({
    season,
    todayMd,
    effectsMode,
    fxTier: runtime.fxTier,
    tierConfig: runtime.tierConfig,
    paused: runtime.paused,
    reducedMotion: runtime.reducedMotion,
    isTouch: runtime.isTouch,
    subscribeResume: runtime.subscribeResume,
  })

  useEffect(() => {
    const prevSeason = propRef.current.season
    propRef.current = {
      ...propRef.current,
      season,
      todayMd,
      effectsMode,
      fxTier: runtime.fxTier,
      tierConfig: runtime.tierConfig,
      paused: runtime.paused,
      reducedMotion: runtime.reducedMotion,
      isTouch: runtime.isTouch,
      subscribeResume: runtime.subscribeResume,
    }
    if (prevSeason !== season) {
      propRef.current.onSeasonSwitch?.(season)
    }
    propRef.current.onRuntimeChange?.()
  }, [
    season,
    todayMd,
    effectsMode,
    runtime.fxTier,
    runtime.tierConfig,
    runtime.paused,
    runtime.reducedMotion,
    runtime.isTouch,
    runtime.subscribeResume,
  ])

  useEffect(() => {
    const footer = footerRef.current
    const canvas = canvasRef.current
    if (!footer || !canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    const limiter = createFixedStepLimiter(30)
    const outgoingCanvas = document.createElement('canvas')
    const outgoingCtx = outgoingCanvas.getContext('2d')
    const incomingCanvas = document.createElement('canvas')
    const incomingCtx = incomingCanvas.getContext('2d')

    let activeSeason = propRef.current.season
    let geo = generateSeasonRidges(activeSeason)
    let fadeProgress = 1
    let width = 0
    let height = 0
    let dpr = 1
    let floorY = 0
    let raf = 0
    let running = false
    let inView = true
    let isScrolling = false
    let scrollIdleTimer = 0
    let resizeTimer = 0
    let elapsed = 0

    let scene = readSceneVars(footer)
    let windPhase = 0
    let windGust = 0

    let snowHeights = []
    let snowPuffs = []
    let leaves = []
    let splashes = []
    let ripples = []
    let grass = []
    let mistPuffs = []
    let diyas = []

    const contourYAt = (x, targetGeo = geo) => {
      const t = width > 0 ? x / width : 0.5
      const yn = sampleContourY(targetGeo.groundNorm, t)
      return Math.max(8, Math.min(floorY + 6, (yn - 0.72) * 190 + OVERHANG * 0.55))
    }

    const seedSeasonState = (targetSeason) => {
      const lowPower = propRef.current.fxTier === 'low'
      const cols = Math.max(40, Math.ceil(width / 6))
      if (targetSeason === 'winter') {
        snowHeights = Array.from({ length: cols }, (_, i) => {
          const t = i / cols
          return 12 + Math.sin(t * Math.PI * 4) * 4 + Math.cos(t * Math.PI * 9) * 2
        })
        snowPuffs = []
        const bladeCount = lowPower ? 36 : 72
        grass = Array.from({ length: bladeCount }, (_, i) => ({
          x: (i / Math.max(1, bladeCount - 1)) * width,
          h: 14 + Math.random() * 20,
          lean: (Math.random() - 0.5) * 0.28,
          vel: 0,
          ang: 0,
          phase: Math.random() * Math.PI * 2,
        }))
        mistPuffs = Array.from({ length: lowPower ? 5 : 9 }, (_, i) => ({
          x: (i / 8) * width,
          y: floorY - 6 + Math.random() * 22,
          rx: 80 + Math.random() * 90,
          ry: 16 + Math.random() * 14,
          vx: 8 + Math.random() * 10,
          a: 0.16 + Math.random() * 0.14,
          part: 0,
        }))
      } else if (targetSeason === 'autumn') {
        const cap = lowPower ? 70 : 120
        const count = Math.min(cap, Math.max(42, Math.floor(width / 9)))
        leaves = Array.from({ length: count }, () => {
          const x = Math.random() * width
          const cy = contourYAt(x)
          return {
            x,
            y: cy + 6 + Math.random() * Math.max(12, height - cy - 18),
            vx: 0,
            vy: 0,
            rot: Math.random() * Math.PI * 2,
            vr: 0,
            flip: Math.random() * Math.PI * 2,
            size: 5 + Math.random() * 4.5,
            kind: Math.floor(Math.random() * 3),
            color: BOTANICAL_COLORS[Math.floor(Math.random() * BOTANICAL_COLORS.length)],
            restY: cy + 6 + Math.random() * Math.max(12, height - cy - 18),
            settled: true,
          }
        })
        const diyaCount = lowPower ? 6 : 10
        diyas = Array.from({ length: diyaCount }, (_, i) => {
          const x = width * (0.06 + (i / Math.max(1, diyaCount - 1)) * 0.88)
          return { x, y: contourYAt(x) + 12 + (i % 2) * 8, phase: i * 1.4 }
        })
      } else if (targetSeason === 'monsoon') {
        splashes = []
        ripples = []
      } else {
        const bladeCount = lowPower ? 48 : 96
        grass = Array.from({ length: bladeCount }, (_, i) => ({
          x: (i / Math.max(1, bladeCount - 1)) * width,
          h: 22 + Math.random() * 28,
          lean: (Math.random() - 0.5) * 0.25,
          vel: 0,
          ang: 0,
          phase: Math.random() * Math.PI * 2,
        }))
      }
    }

    const rescaleSeasonState = (oldW, oldH, newW, newH) => {
      if (oldW <= 0 || oldH <= 0) return
      const sx = newW / oldW
      const sy = newH / oldH
      for (let i = 0; i < grass.length; i++) grass[i].x *= sx
      for (let i = 0; i < mistPuffs.length; i++) {
        mistPuffs[i].x *= sx
        mistPuffs[i].y = floorY - 6 + (mistPuffs[i].y - oldH * 0.5) * 0.25
      }
      for (let i = 0; i < leaves.length; i++) {
        leaves[i].x *= sx
        leaves[i].y *= sy
        leaves[i].restY = Math.max(contourYAt(leaves[i].x) + 6, Math.min(newH - 12, leaves[i].restY * sy))
      }
      for (let i = 0; i < diyas.length; i++) {
        diyas[i].x *= sx
        diyas[i].y = contourYAt(diyas[i].x) + 12 + (i % 2) * 8
      }
      for (let i = 0; i < ripples.length; i++) {
        ripples[i].x *= sx
        ripples[i].y = Math.max(contourYAt(ripples[i].x) + 10, floorY - 2)
      }
    }

    const resize = (force = false) => {
      const rect = footer.getBoundingClientRect()
      const maxDpr = propRef.current.tierConfig.maxDpr
      const nextDpr = Math.min(window.devicePixelRatio || 1, maxDpr)
      const nextW = Math.max(300, Math.floor(rect.width))
      const nextH = Math.floor(rect.height + OVERHANG)
      const dw = Math.abs(nextW - width)
      const dh = Math.abs(nextH - height)
      const dprChanged = Math.abs(nextDpr - dpr) > 0.01
      if (!force && width > 0 && dw <= 2 && dh <= 2 && !dprChanged) return

      const oldW = width
      const oldH = height
      width = nextW
      height = nextH
      dpr = nextDpr
      floorY = OVERHANG + Math.max(20, Math.floor(rect.height * 0.42))

      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      outgoingCanvas.width = canvas.width
      outgoingCanvas.height = canvas.height
      incomingCanvas.width = canvas.width
      incomingCanvas.height = canvas.height
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (oldW === 0 || oldH === 0) {
        seedSeasonState(activeSeason)
      } else {
        rescaleSeasonState(oldW, oldH, width, height)
      }
      if (propRef.current.reducedMotion) drawFrame(0.016)
    }

    const spawnSplash = (x, power = 1) => {
      if (splashes.length > 80 || ripples.length > 24) return
      const y = Math.max(contourYAt(x) + 10, floorY - 2 + Math.random() * 8)
      ripples.push({ x, y, rx: 3, ry: 1.2, maxRx: (16 + Math.random() * 14) * power, alpha: 0.8 })
      const drops = Math.floor(4 * power) + 2
      for (let i = 0; i < drops; i++) {
        const ang = -Math.PI * (0.15 + Math.random() * 0.7)
        const spd = (1.6 + Math.random() * 2.5) * power
        splashes.push({
          x,
          y,
          vx: Math.cos(ang) * spd * 45,
          vy: Math.sin(ang) * spd * 45,
          r: 1.2 + Math.random() * 1.4,
          alpha: 0.88,
        })
      }
    }

    const renderSeasonTo = (targetCtx, dt, reduced) => {
      const lowPower = propRef.current.fxTier === 'low'
      const todayMdCur = propRef.current.todayMd

      // 1. Seamless procedural ground contour matching scene's nearest layer
      const groundGrad = targetCtx.createLinearGradient(0, OVERHANG * 0.35, 0, height)
      groundGrad.addColorStop(0, lerpOklch(scene.ridge3, scene.ground, 0.45))
      groundGrad.addColorStop(0.45, scene.ground)
      groundGrad.addColorStop(1, scene.ground)

      targetCtx.beginPath()
      targetCtx.moveTo(0, height)
      const steps = 48
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * width
        targetCtx.lineTo(x, contourYAt(x))
      }
      targetCtx.lineTo(width, height)
      targetCtx.closePath()
      targetCtx.fillStyle = groundGrad
      targetCtx.fill()

      targetCtx.beginPath()
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * width
        const y = contourYAt(x)
        if (i === 0) targetCtx.moveTo(x, y)
        else targetCtx.lineTo(x, y)
      }
      targetCtx.strokeStyle = withAlpha(scene.lightColor, 0.16)
      targetCtx.lineWidth = 1.2
      targetCtx.stroke()

      // 2. Season-specific living ground plane
      if (activeSeason === 'summer') {
        const tipCol = lerpOklch(scene.ridge3, scene.lightColor, 0.36)
        targetCtx.lineCap = 'round'
        for (let i = 0; i < grass.length; i++) {
          const g = grass[i]
          const baseY = contourYAt(g.x) + 10
          if (!reduced) {
            const breeze =
              Math.sin(windPhase + g.phase + g.x * 0.015) * 0.11 +
              Math.sin(elapsed * 2.1 + g.x * 0.03) * 0.04 +
              windGust
            const target = g.lean + breeze
            g.vel += ((target - g.ang) * 26 - g.vel * 4.5) * dt
            g.ang += g.vel * dt
          }
          const tipX = g.x + Math.sin(g.ang) * g.h
          const tipY = baseY - Math.cos(g.ang) * g.h
          targetCtx.strokeStyle = i % 3 === 0 ? withAlpha(tipCol, 0.85) : withAlpha(scene.ground, 0.92)
          targetCtx.lineWidth = 1.7
          targetCtx.beginPath()
          targetCtx.moveTo(g.x, baseY)
          targetCtx.quadraticCurveTo(g.x + Math.sin(g.ang * 0.45) * g.h * 0.5, baseY - g.h * 0.55, tipX, tipY)
          targetCtx.stroke()
        }
      } else if (activeSeason === 'monsoon') {
        const puddleTop = floorY - 6
        const puddleH = height - puddleTop
        targetCtx.save()
        targetCtx.beginPath()
        targetCtx.rect(0, puddleTop, width, puddleH)
        targetCtx.clip()

        const puddleBg = targetCtx.createLinearGradient(0, puddleTop, 0, height)
        puddleBg.addColorStop(0, withAlpha(scene.ridge3, 0.72))
        puddleBg.addColorStop(0.45, withAlpha(scene.ground, 0.88))
        puddleBg.addColorStop(1, withAlpha(scene.ground, 0.98))
        targetCtx.fillStyle = puddleBg
        targetCtx.fillRect(0, puddleTop, width, puddleH)

        const strips = lowPower ? 6 : 10
        const mirrorH = puddleH * 0.88
        for (let s = 0; s < strips; s++) {
          const sy = puddleTop + (s / strips) * mirrorH
          const sh = mirrorH / strips + 1
          const dx = Math.sin(elapsed * 2.8 + s * 0.9) * (2.5 + s * 0.45)
          targetCtx.save()
          targetCtx.beginPath()
          targetCtx.rect(0, sy, width, sh)
          targetCtx.clip()
          targetCtx.beginPath()
          targetCtx.moveTo(0, puddleTop)
          for (let i = 0; i <= 32; i++) {
            const t = i / 32
            const ry = sampleContourY(geo.ridge3Norm, t)
            const depth = Math.max(6, (1 - ry) * mirrorH * 1.45)
            targetCtx.lineTo(t * width + dx, puddleTop + depth)
          }
          targetCtx.lineTo(width, puddleTop)
          targetCtx.closePath()
          targetCtx.fillStyle = withAlpha(scene.lightColor, 0.14 - s * 0.008)
          targetCtx.fill()
          targetCtx.restore()
        }

        const lx = scene.lightX * width
        const sheen = targetCtx.createRadialGradient(lx, puddleTop + 6, 8, lx, puddleTop + 14, width * 0.42)
        sheen.addColorStop(0, withAlpha(scene.lightColor, 0.24))
        sheen.addColorStop(1, withAlpha(scene.lightColor, 0))
        targetCtx.fillStyle = sheen
        targetCtx.fillRect(0, puddleTop, width, puddleH)
        targetCtx.restore()

        if (!reduced && Math.random() < dt * (lowPower ? 5 : 9)) {
          spawnSplash(Math.random() * width, 0.7 + Math.random() * 0.5)
        }

        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i]
          if (!reduced) {
            rp.rx += 34 * dt
            rp.ry += 10 * dt
            rp.alpha -= 0.95 * dt
            if (rp.alpha <= 0 || rp.rx > rp.maxRx) {
              ripples.splice(i, 1)
              continue
            }
          }
          targetCtx.beginPath()
          targetCtx.ellipse(rp.x, rp.y, rp.rx, rp.ry, 0, 0, Math.PI * 2)
          targetCtx.strokeStyle = withAlpha(scene.lightColor, Math.max(0, rp.alpha * 0.65))
          targetCtx.lineWidth = 1.3
          targetCtx.stroke()
        }

        for (let i = splashes.length - 1; i >= 0; i--) {
          const sp = splashes[i]
          if (!reduced) {
            sp.x += sp.vx * dt
            sp.y += sp.vy * dt
            sp.vy += 320 * dt
            sp.alpha -= 1.4 * dt
            if (sp.alpha <= 0) {
              splashes.splice(i, 1)
              continue
            }
          }
          targetCtx.beginPath()
          targetCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2)
          targetCtx.fillStyle = withAlpha(scene.lightColor, Math.max(0, sp.alpha))
          targetCtx.fill()
        }
      } else if (activeSeason === 'autumn') {
        const cap = lowPower ? 80 : 140
        if (!reduced && Math.random() < dt * 2.2 && leaves.length < cap) {
          const x = Math.random() * width
          const cy = contourYAt(x)
          leaves.push({
            x,
            y: 4,
            vx: (Math.random() - 0.5) * 35,
            vy: 38 + Math.random() * 34,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 3,
            flip: Math.random() * Math.PI * 2,
            size: 5 + Math.random() * 4.5,
            kind: Math.floor(Math.random() * 3),
            color: BOTANICAL_COLORS[Math.floor(Math.random() * BOTANICAL_COLORS.length)],
            restY: cy + 8 + Math.random() * Math.max(12, height - cy - 20),
            settled: false,
          })
        }

        for (let i = 0; i < leaves.length; i++) {
          const lf = leaves[i]
          if (!lf.settled && !reduced) {
            lf.x += (lf.vx + Math.sin(elapsed * 2 + lf.restY) * 18) * dt
            lf.y += lf.vy * dt
            lf.vy += 120 * dt
            lf.vx *= Math.max(0, 1 - dt * 1.4)
            lf.rot += lf.vr * dt
            lf.flip += dt * 3.2
            if (lf.y >= lf.restY && lf.vy > 0) {
              lf.y = lf.restY
              lf.vx = 0
              lf.vy = 0
              lf.vr = 0
              lf.settled = true
            }
          }
          const cos = Math.cos(lf.rot) * dpr
          const sin = Math.sin(lf.rot) * dpr
          targetCtx.setTransform(cos, sin, -sin, cos, lf.x * dpr, lf.y * dpr)
          targetCtx.globalAlpha = 0.88
          drawAutumnParticle(targetCtx, lf.size, lf.kind, lf.color, lf.flip)
        }
        targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        targetCtx.globalAlpha = 1

        const isDuskOrNight = scene.tod === 'dusk' || scene.tod === 'night' || scene.sceneLum < 0.45
        if (isDuskOrNight) {
          for (let i = 0; i < diyas.length; i++) {
            const d = diyas[i]
            const flicker = 0.86 + 0.14 * Math.sin(elapsed * 7.4 + d.phase)
            targetCtx.globalCompositeOperation = 'lighter'
            const pg = targetCtx.createRadialGradient(d.x, d.y, 1, d.x, d.y + 3, 28 * flicker)
            pg.addColorStop(0, withAlpha(scene.acc, 0.45))
            pg.addColorStop(0.5, withAlpha(scene.glow, 0.22))
            pg.addColorStop(1, withAlpha(scene.acc, 0))
            targetCtx.fillStyle = pg
            targetCtx.beginPath()
            targetCtx.ellipse(d.x, d.y + 3, 30 * flicker, 11 * flicker, 0, 0, Math.PI * 2)
            targetCtx.fill()
            targetCtx.globalCompositeOperation = 'source-over'

            targetCtx.fillStyle = withAlpha(scene.acc, 0.92)
            targetCtx.beginPath()
            targetCtx.ellipse(d.x, d.y - 3 * flicker, 2.1, 4.4 * flicker, 0, 0, Math.PI * 2)
            targetCtx.fill()
          }
        }
      } else if (activeSeason === 'winter') {
        const frostTip = lerpOklch(scene.ridge3, scene.lightColor, 0.65)
        targetCtx.lineCap = 'round'
        for (let i = 0; i < grass.length; i++) {
          const g = grass[i]
          const baseY = contourYAt(g.x) + 8
          if (!reduced) {
            const target = g.lean + Math.sin(windPhase + g.phase) * 0.06
            g.vel += ((target - g.ang) * 24 - g.vel * 5) * dt
            g.ang += g.vel * dt
          }
          const tipX = g.x + Math.sin(g.ang) * g.h
          const tipY = baseY - Math.cos(g.ang) * g.h
          targetCtx.strokeStyle = withAlpha(frostTip, 0.55)
          targetCtx.lineWidth = 1.4
          targetCtx.beginPath()
          targetCtx.moveTo(g.x, baseY)
          targetCtx.lineTo(tipX, tipY)
          targetCtx.stroke()
        }

        for (let i = 0; i < mistPuffs.length; i++) {
          const m = mistPuffs[i]
          if (!reduced) {
            m.x += m.vx * dt
            m.part *= Math.max(0, 1 - dt * 1.2)
            if (m.x - m.rx > width) m.x = -m.rx
          }
          const a = m.a * (1 - m.part * 0.8)
          if (a <= 0.01) continue
          const mg = targetCtx.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.rx)
          mg.addColorStop(0, withAlpha(scene.lightColor, a))
          mg.addColorStop(0.6, withAlpha(scene.ridge3, a * 0.45))
          mg.addColorStop(1, withAlpha(scene.ground, 0))
          targetCtx.fillStyle = mg
          targetCtx.beginPath()
          targetCtx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2)
          targetCtx.fill()
        }

        if (scene.frost) {
          if (!reduced && snowHeights.length > 2 && Math.random() < dt * 20) {
            const rx = Math.floor(Math.random() * snowHeights.length)
            snowHeights[rx] = Math.min(34, snowHeights[rx] + 0.65)
            for (let i = 1; i < snowHeights.length - 1; i++) {
              snowHeights[i] = snowHeights[i] * 0.94 + (snowHeights[i - 1] + snowHeights[i + 1]) * 0.03
            }
          }
          const colW = width / Math.max(1, snowHeights.length - 1)
          targetCtx.beginPath()
          targetCtx.moveTo(0, height)
          for (let i = 0; i < snowHeights.length; i++) {
            targetCtx.lineTo(i * colW, floorY - snowHeights[i])
          }
          targetCtx.lineTo(width, height)
          targetCtx.closePath()
          targetCtx.fillStyle = withAlpha(scene.lightColor, 0.72)
          targetCtx.fill()

          for (let i = snowPuffs.length - 1; i >= 0; i--) {
            const p = snowPuffs[i]
            if (!reduced) {
              p.x += p.vx * dt
              p.y += p.vy * dt
              p.vy += 240 * dt
              p.alpha -= 1.5 * dt
              if (p.alpha <= 0) {
                snowPuffs.splice(i, 1)
                continue
              }
            }
            targetCtx.beginPath()
            targetCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
            targetCtx.fillStyle = withAlpha(scene.lightColor, Math.max(0, p.alpha))
            targetCtx.fill()
          }
        }
      }

      if (todayMdCur === '01-26' || todayMdCur === '08-15') {
        const tri = targetCtx.createLinearGradient(0, 0, width, 0)
        tri.addColorStop(0, '#ff9933')
        tri.addColorStop(0.5, '#ffffff')
        tri.addColorStop(1, '#138808')
        targetCtx.globalAlpha = 0.45
        targetCtx.fillStyle = tri
        targetCtx.fillRect(0, height - 4, width, 4)
        targetCtx.globalAlpha = 1
      }
    }

    const drawFrame = (dt) => {
      const reduced = propRef.current.reducedMotion
      elapsed += dt
      windPhase = elapsed * 1.15
      windGust *= Math.max(0, 1 - dt * 2.5)

      if (fadeProgress < 1 && !reduced && outgoingCtx && incomingCtx) {
        fadeProgress = Math.min(1, fadeProgress + dt / CROSSFADE_SEC)
        incomingCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        incomingCtx.clearRect(0, 0, width, height)
        renderSeasonTo(incomingCtx, dt, reduced)

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, width, height)
        ctx.globalAlpha = 1 - fadeProgress
        ctx.drawImage(outgoingCanvas, 0, 0, width, height)
        ctx.globalAlpha = fadeProgress
        ctx.drawImage(incomingCanvas, 0, 0, width, height)
        ctx.globalAlpha = 1
      } else {
        fadeProgress = 1
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, width, height)
        renderSeasonTo(ctx, dt, reduced)
      }
    }

    const switchSeason = (nextSeason) => {
      if (nextSeason === activeSeason) return
      // Snapshot outgoing frame for a seamless 900ms crossfade
      if (!propRef.current.reducedMotion && outgoingCtx && width > 0 && height > 0) {
        outgoingCtx.setTransform(1, 0, 0, 1, 0, 0)
        outgoingCtx.clearRect(0, 0, outgoingCanvas.width, outgoingCanvas.height)
        outgoingCtx.drawImage(canvas, 0, 0)
        fadeProgress = 0
      } else {
        fadeProgress = 1
      }
      activeSeason = nextSeason
      geo = generateSeasonRidges(activeSeason)
      scene = readSceneVars(footer)
      seedSeasonState(activeSeason)
      if (propRef.current.reducedMotion) drawFrame(0.016)
    }

    const interactAt = (clientX, clientY, strong = false) => {
      const rect = canvas.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      if (x < 0 || x > width || y < 0 || y > height + 20) return

      if (activeSeason === 'summer') {
        const radius = strong ? 150 : 95
        windGust += strong ? 0.55 : 0.15
        for (let i = 0; i < grass.length; i++) {
          const g = grass[i]
          const dist = Math.abs(g.x - x)
          if (dist < radius) {
            g.vel += (g.x >= x ? 1 : -1) * (strong ? 5.2 : 2.1) * (1 - dist / radius)
          }
        }
      } else if (activeSeason === 'winter') {
        for (let i = 0; i < mistPuffs.length; i++) {
          const m = mistPuffs[i]
          if (Math.abs(m.x - x) < 120) m.part = Math.min(1, m.part + (strong ? 0.9 : 0.45))
        }
        for (let i = 0; i < grass.length; i++) {
          const g = grass[i]
          const dist = Math.abs(g.x - x)
          if (dist < 90) g.vel += (g.x >= x ? 1 : -1) * (strong ? 3.5 : 1.4) * (1 - dist / 90)
        }
        if (scene.frost) {
          const idx = Math.floor((x / width) * snowHeights.length)
          const rad = strong ? 8 : 5
          for (let i = Math.max(0, idx - rad); i < Math.min(snowHeights.length, idx + rad); i++) {
            const falloff = 1 - Math.abs(i - idx) / rad
            snowHeights[i] = Math.max(4, snowHeights[i] - falloff * (strong ? 8 : 2.8))
          }
          const burst = strong ? 14 : 5
          for (let i = 0; i < burst && snowPuffs.length < 48; i++) {
            snowPuffs.push({
              x: x + (Math.random() - 0.5) * 18,
              y: floorY - (snowHeights[idx] || 10),
              vx: (Math.random() - 0.5) * (strong ? 180 : 90),
              vy: -55 - Math.random() * (strong ? 130 : 70),
              r: 1.5 + Math.random() * 2.2,
              alpha: 0.9,
            })
          }
        }
      } else if (activeSeason === 'autumn') {
        const radius = strong ? 115 : 72
        for (let i = 0; i < leaves.length; i++) {
          const lf = leaves[i]
          const dx = lf.x - x
          const dy = lf.y - y
          const dist = Math.hypot(dx, dy)
          if (dist < radius) {
            const force = (1 - dist / radius) * (strong ? 220 : 110)
            lf.settled = false
            lf.vx += (dx / (dist + 6)) * force + (Math.random() - 0.5) * 65
            lf.vy = -80 - Math.random() * force * 0.9
            lf.vr = (Math.random() - 0.5) * 7
          }
        }
      } else if (activeSeason === 'monsoon') {
        spawnSplash(x, strong ? 1.5 : 1.0)
        if (strong) {
          spawnSplash(Math.max(12, x - 20), 1.1)
          spawnSplash(Math.min(width - 12, x + 20), 1.1)
        }
      }
    }

    const onPointerMove = (e) => {
      if (propRef.current.reducedMotion || propRef.current.isTouch || e.pointerType === 'touch') return
      interactAt(e.clientX, e.clientY, false)
    }
    const onPointerDown = (e) => {
      if (propRef.current.reducedMotion) return
      interactAt(e.clientX, e.clientY, true)
    }
    footer.addEventListener('pointermove', onPointerMove, { passive: true })
    footer.addEventListener('pointerdown', onPointerDown, { passive: true })

    const onScroll = () => {
      isScrolling = true
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer)
      scrollIdleTimer = window.setTimeout(() => {
        scrollIdleTimer = 0
        isScrolling = false
      }, 160)
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const tick = (now) => {
      if (!running) return
      const cfg = propRef.current.tierConfig
      const targetFps = isScrolling && cfg.tier === 'low' ? cfg.scrollThrottleFps : Math.min(30, cfg.targetFps)
      const step = limiter.consume(now, targetFps)
      if (!step.shouldDraw) {
        raf = window.requestAnimationFrame(tick)
        return
      }
      drawFrame(step.dt)
      raf = window.requestAnimationFrame(tick)
    }

    const syncRun = () => {
      const st = propRef.current
      const shouldRun = !st.reducedMotion && inView && !st.paused && st.effectsMode !== 'off'
      if (shouldRun && !running) {
        running = true
        limiter.reset(performance.now())
        raf = window.requestAnimationFrame(tick)
      } else if (!shouldRun && running) {
        running = false
        if (raf) window.cancelAnimationFrame(raf)
        raf = 0
      }
      if (st.reducedMotion || st.effectsMode === 'off') drawFrame(0.016)
    }

    propRef.current.onSeasonSwitch = switchSeason
    propRef.current.onRuntimeChange = () => {
      resize(false)
      syncRun()
    }

    resize(true)
    const ro = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer)
      resizeTimer = window.setTimeout(() => {
        resizeTimer = 0
        resize(false)
      }, RESIZE_DEBOUNCE_MS)
    })
    ro.observe(footer)

    const skyEl = document.querySelector('.sky')
    const appEl = footer.closest('.app')
    const syncScene = () => {
      scene = readSceneVars(footer)
    }
    const mo = new MutationObserver(syncScene)
    if (skyEl) mo.observe(skyEl, { attributes: true, attributeFilter: ['style', 'data-season-scene'] })
    if (appEl)
      mo.observe(appEl, { attributes: true, attributeFilter: ['data-tod', 'data-tone', 'data-frost', 'data-season'] })

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true
        syncRun()
      },
      { threshold: 0.01 }
    )
    io.observe(footer)

    const unsubResume = propRef.current.subscribeResume?.(() => {
      limiter.reset(performance.now())
      syncRun()
    })

    syncRun()

    return () => {
      running = false
      if (raf) window.cancelAnimationFrame(raf)
      if (resizeTimer) window.clearTimeout(resizeTimer)
      if (scrollIdleTimer) window.clearTimeout(scrollIdleTimer)
      unsubResume?.()
      ro.disconnect()
      mo.disconnect()
      io.disconnect()
      window.removeEventListener('scroll', onScroll)
      footer.removeEventListener('pointermove', onPointerMove)
      footer.removeEventListener('pointerdown', onPointerDown)
      propRef.current.onSeasonSwitch = null
      propRef.current.onRuntimeChange = null
    }
  }, [])

  return (
    <footer
      ref={footerRef}
      className={`site-footer footer-${season}`}
      data-weather-surface
      aria-label="Interactive weather footer"
    >
      <canvas ref={canvasRef} className="footer-fx" aria-hidden="true" />
    </footer>
  )
}

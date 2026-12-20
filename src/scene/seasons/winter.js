// SPDX-License-Identifier: MIT

// Winter (Dec-Feb India) canvas modules:
// - 3 pre-rendered offscreen soft-noise fog layers with local pointer parting
// - Pre-rendered Milky Way band (layered FBM nebula + dense tiny stars)
// - Low pale-gold winter sun burning through mist
// - Foreground grass with glistening dew-sparkle points
// - Rare shooting star at night
// - Diurnal snowfall with accumulation on tops of .card elements + hover brush

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function createNoise2D(seed, size = 64) {
  const rand = mulberry32(seed)
  const grid = new Float32Array(size * size)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()
  return (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const u = xf * xf * (3 - 2 * xf)
    const v = yf * yf * (3 - 2 * yf)
    const x0 = ((xi % size) + size) % size
    const x1 = (x0 + 1) % size
    const y0 = ((yi % size) + size) % size
    const y1 = (y0 + 1) % size
    const a = grid[y0 * size + x0]
    const b = grid[y0 * size + x1]
    const c = grid[y1 * size + x0]
    const d = grid[y1 * size + x1]
    return a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v
  }
}

function fbm2D(noise, x, y, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq, y * freq)
    norm += amp
    amp *= 0.5
    freq *= 2.02
  }
  return sum / norm
}

// 3 scrolling soft-noise fog layers pre-rendered ONCE
export function createWinterFogLayers(scale = 1) {
  if (typeof document === 'undefined') return []
  const s = Math.max(0.4, Math.min(1, scale))
  const specs = [
    {
      w: Math.round(640 * s),
      h: Math.round(130 * s),
      seed: 4111,
      rgb: [216, 224, 244],
      opacity: 0.36,
      speed: 9,
      yRatio: 0.58,
    },
    {
      w: Math.round(720 * s),
      h: Math.round(150 * s),
      seed: 5231,
      rgb: [204, 216, 240],
      opacity: 0.48,
      speed: 16,
      yRatio: 0.64,
    },
    {
      w: Math.round(800 * s),
      h: Math.round(170 * s),
      seed: 6353,
      rgb: [194, 208, 236],
      opacity: 0.58,
      speed: 24,
      yRatio: 0.7,
    },
  ]

  return specs.map((spec) => {
    const c = document.createElement('canvas')
    c.width = spec.w
    c.height = spec.h
    const ctx = c.getContext('2d')
    if (!ctx) return { canvas: c, ...spec }

    const img = ctx.createImageData(spec.w, spec.h)
    const data = img.data
    const noise = createNoise2D(spec.seed, 64)

    for (let y = 0; y < spec.h; y++) {
      const ny = y / spec.h
      const vEnv = Math.sin(ny * Math.PI)
      for (let x = 0; x < spec.w; x++) {
        const ang = (x / spec.w) * Math.PI * 2
        const nx = Math.cos(ang) * 2.1 + 3.5
        const nz = Math.sin(ang) * 2.1 + 3.5
        const n = fbm2D(noise, nx + ny * 1.2, nz + ny * 2.1, 4)
        const density = Math.max(0, Math.min(1, (n - 0.32) * 2.2)) * vEnv
        if (density <= 0.01) continue
        const idx = (y * spec.w + x) * 4
        data[idx] = spec.rgb[0]
        data[idx + 1] = spec.rgb[1]
        data[idx + 2] = spec.rgb[2]
        data[idx + 3] = Math.round(density * 210)
      }
    }
    ctx.putImageData(img, 0, 0)
    return { canvas: c, ...spec }
  })
}

export function createFogScratch() {
  if (typeof document === 'undefined') return null
  return document.createElement('canvas')
}

export function drawWinterFog(
  ctx,
  layers,
  scratch,
  width,
  height,
  elapsed,
  curPx,
  curPy,
  partX,
  partY,
  partAlpha,
  fogFade
) {
  if (!layers.length || !scratch || fogFade <= 0.01) return
  const bandTop = Math.floor(height * 0.5)
  const bandH = Math.max(120, height - bandTop)

  if (scratch.width !== width || scratch.height !== bandH) {
    scratch.width = width
    scratch.height = bandH
  }
  const sctx = scratch.getContext('2d')
  if (!sctx) return
  sctx.clearRect(0, 0, width, bandH)

  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]
    const cw = l.canvas.width
    const ch = l.canvas.height
    const drawH = Math.max(ch, bandH * 0.62)
    const drawW = cw * (drawH / ch)
    const scroll = (elapsed * l.speed) % drawW
    const px = curPx * (0.28 + i * 0.22)
    const py = curPy * (0.2 + i * 0.16)
    const y = l.yRatio * height - bandTop + py

    sctx.save()
    sctx.globalAlpha = l.opacity * fogFade
    let xStart = -scroll + (px % drawW)
    if (xStart > 0) xStart -= drawW
    for (let x = xStart; x < width + drawW; x += drawW) {
      sctx.drawImage(l.canvas, x, y, drawW + 1, drawH)
    }
    sctx.restore()
  }

  // Pointer locally parts the valley fog
  if (partAlpha > 0.01) {
    const localY = partY - bandTop
    if (localY > -140 && localY < bandH + 140) {
      sctx.save()
      sctx.globalCompositeOperation = 'destination-out'
      const r = Math.min(200, Math.max(120, width * 0.16))
      const g = sctx.createRadialGradient(partX, localY, r * 0.12, partX, localY, r)
      g.addColorStop(0, `rgba(0, 0, 0, ${(0.92 * partAlpha).toFixed(3)})`)
      g.addColorStop(0.55, `rgba(0, 0, 0, ${(0.48 * partAlpha).toFixed(3)})`)
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      sctx.fillStyle = g
      sctx.beginPath()
      sctx.arc(partX, localY, r, 0, Math.PI * 2)
      sctx.fill()
      sctx.restore()
    }
  }

  ctx.drawImage(scratch, 0, bandTop)
}

// Pre-rendered Milky Way band (layered soft FBM dust + dense tiny stars)
export function createMilkyWayCanvas(scale = 1) {
  if (typeof document === 'undefined') return null
  const s = Math.max(0.4, Math.min(1, scale))
  const w = Math.round(960 * s)
  const h = Math.round(340 * s)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) return c

  const img = ctx.createImageData(w, h)
  const data = img.data
  const cloudNoise = createNoise2D(7717, 64)
  const dustNoise = createNoise2D(8821, 64)

  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.5) * 2 // -1..1 across band thickness
    const bandFalloff = Math.exp(-ny * ny * 3.8)
    for (let x = 0; x < w; x++) {
      const nx = x / w
      const core = fbm2D(cloudNoise, nx * 5.2, (y / h) * 3.4, 4)
      const dustRift = fbm2D(dustNoise, nx * 7.5 + 2.1, (y / h) * 5.0 + 1.4, 3)
      // Dark dust lane carving subtly along galactic equator
      const riftMask = 1 - Math.exp(-ny * ny * 18) * Math.max(0, (dustRift - 0.36) * 1.9)
      const val = Math.max(0, (core - 0.3) * 1.8) * bandFalloff * Math.max(0.18, riftMask)
      if (val <= 0.01) continue

      const idx = (y * w + x) * 4
      // Cool silver-lavender & pale indigo galactic haze
      data[idx] = Math.round(170 + core * 55)
      data[idx + 1] = Math.round(186 + core * 50)
      data[idx + 2] = Math.round(235 + core * 20)
      data[idx + 3] = Math.round(Math.min(1, val) * 115)
    }
  }
  ctx.putImageData(img, 0, 0)

  // Dense tiny star clusters embedded inside the Milky Way band
  const rand = mulberry32(9901)
  for (let i = 0; i < 260; i++) {
    const sx = rand() * w
    // Gaussian-like concentration toward center of band
    const sy = h * (0.5 + ((rand() + rand() + rand()) / 3 - 0.5) * 0.85)
    const sr = 0.45 + rand() * 0.95
    const sa = 0.25 + rand() * 0.65
    ctx.globalAlpha = sa
    ctx.fillStyle = rand() > 0.7 ? '#fef3c7' : '#e0eaff'
    ctx.beginPath()
    ctx.arc(sx, sy, sr, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  return c
}

export function drawMilkyWay(ctx, mwCanvas, width, height, starAlpha, curPx, curPy, fade) {
  const alpha = starAlpha * fade
  if (!mwCanvas || alpha <= 0.02) return
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = Math.min(0.85, alpha * 0.92)
  ctx.translate(width * 0.52 + curPx * 0.12, height * 0.28 + curPy * 0.1)
  ctx.rotate(-0.34)
  const drawW = Math.max(width * 1.25, 960)
  const drawH = drawW * (mwCanvas.height / mwCanvas.width)
  ctx.drawImage(mwCanvas, -drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()
}

export function drawWinterSun(ctx, width, height, sunPos, curPx, curPy, fade) {
  if (fade <= 0.01 || !sunPos?.visible) return
  const elev = sunPos.altitude
  const vis = Math.min(1, Math.max(0, (elev + 0.1) / 0.18)) * fade
  if (vis <= 0.01) return

  // Low pale-gold winter sun burning softly through valley mist
  const sx = sunPos.x * width + curPx * 0.16
  const sy = Math.max(height * 0.24, sunPos.y * height + 34 + curPy * 0.12)
  const minDim = Math.min(width, height)

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'

  const outerR = minDim * 0.28
  const g1 = ctx.createRadialGradient(sx, sy, 0, sx, sy, outerR)
  g1.addColorStop(0, `rgba(255, 245, 208, ${(0.34 * vis).toFixed(3)})`)
  g1.addColorStop(0.4, `rgba(252, 231, 178, ${(0.14 * vis).toFixed(3)})`)
  g1.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g1
  ctx.beginPath()
  ctx.arc(sx, sy, outerR, 0, Math.PI * 2)
  ctx.fill()

  const coreR = minDim * 0.06
  const g2 = ctx.createRadialGradient(sx, sy, 0, sx, sy, coreR)
  g2.addColorStop(0, `rgba(255, 252, 235, ${(0.88 * vis).toFixed(3)})`)
  g2.addColorStop(0.5, `rgba(254, 240, 184, ${(0.44 * vis).toFixed(3)})`)
  g2.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g2
  ctx.beginPath()
  ctx.arc(sx, sy, coreR, 0, Math.PI * 2)
  ctx.fill()

  ctx.globalAlpha = 0.85 * vis
  ctx.fillStyle = '#fff9e6'
  ctx.beginPath()
  ctx.arc(sx, sy, 15, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

// Foreground grass + glistening morning dew-sparkle points
export function createDewPoints(count = 32) {
  const rand = mulberry32(3191)
  const pts = []
  for (let i = 0; i < count; i++) {
    pts.push({
      xNorm: 0.02 + rand() * 0.96,
      h: 16 + rand() * 28,
      lean: (rand() - 0.5) * 0.35,
      phase: rand() * Math.PI * 2,
      sparkleFreq: 1.4 + rand() * 2.2,
    })
  }
  return pts
}

export function drawWinterGrassAndDew(
  ctx,
  dewPts,
  width,
  height,
  elapsed,
  curPx,
  groundColor,
  lightColor,
  isNight,
  fade
) {
  if (fade <= 0.01) return
  ctx.save()
  ctx.globalAlpha = fade
  const baseY = height + 3

  // Crisp foreground grass silhouettes
  ctx.strokeStyle = groundColor
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  for (let i = 0; i < dewPts.length; i++) {
    const d = dewPts[i]
    const bx = d.xNorm * width + curPx * 1.05
    const sway = Math.sin(elapsed * 1.2 + d.phase) * 0.06
    const ang = d.lean + sway
    const tx = bx + Math.sin(ang) * d.h
    const ty = baseY - Math.cos(ang) * d.h
    ctx.beginPath()
    ctx.moveTo(bx, baseY)
    ctx.quadraticCurveTo(bx + Math.sin(ang * 0.5) * d.h * 0.5, baseY - d.h * 0.5, tx, ty)
    ctx.stroke()

    // Glistening dew-sparkle point at blade tip catching low morning/day sun
    if (!isNight) {
      const glint = Math.pow(0.5 + 0.5 * Math.sin(elapsed * d.sparkleFreq + d.phase), 3)
      if (glint > 0.25) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = glint * 0.85 * fade
        ctx.fillStyle = lightColor
        ctx.beginPath()
        ctx.arc(tx, ty, 1.5 + glint * 1.2, 0, Math.PI * 2)
        ctx.fill()
        // Tiny 4-point star glint on peak sparkles
        if (glint > 0.72) {
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = 0.8
          const arm = 4.2 * glint
          ctx.beginPath()
          ctx.moveTo(tx - arm, ty)
          ctx.lineTo(tx + arm, ty)
          ctx.moveTo(tx, ty - arm)
          ctx.lineTo(tx, ty + arm)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
  }
  ctx.restore()
}

export function drawRareShootingStar(ctx, width, height, starState, dt, isStatic, starAlpha, fade) {
  const alpha = starAlpha * fade
  if (alpha <= 0.35 || isStatic) return

  if (!starState.active) {
    starState.timer -= dt
    if (starState.timer <= 0) {
      starState.active = true
      starState.life = 0
      starState.dur = 0.75
      starState.x = width * (0.12 + Math.random() * 0.55)
      starState.y = height * (0.06 + Math.random() * 0.18)
      starState.vx = 420 + Math.random() * 180
      starState.vy = 145 + Math.random() * 75
      starState.timer = 18 + Math.random() * 18 // rare: every 18-36s
    }
    return
  }

  starState.life += dt
  if (starState.life >= starState.dur) {
    starState.active = false
    return
  }

  const p = starState.life / starState.dur
  const x = starState.x + starState.vx * starState.life
  const y = starState.y + starState.vy * starState.life
  const fadeEnv = Math.sin(p * Math.PI) * alpha

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const tx = x - starState.vx * 0.14
  const ty = y - starState.vy * 0.14
  const g = ctx.createLinearGradient(tx, ty, x, y)
  g.addColorStop(0, 'rgba(224, 242, 254, 0)')
  g.addColorStop(1, `rgba(255, 255, 255, ${(0.9 * fadeEnv).toFixed(3)})`)
  ctx.strokeStyle = g
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(tx, ty)
  ctx.lineTo(x, y)
  ctx.stroke()
  ctx.restore()
}

// Optional frost: true card accumulation & hover brush
const CARD_BINS = 24

export function createCardFrostState() {
  return {
    cards: new Map(), // Element -> { rect, bins: Float32Array(24) }
    puffs: [],
    dirty: true,
    lastScan: -1,
  }
}

export function markCardRectsDirty(frostState) {
  if (frostState) frostState.dirty = true
}

export function syncCardRects(frostState, nowSec) {
  if (typeof document === 'undefined') return
  const needRescan = nowSec - frostState.lastScan > 1.5
  if (!frostState.dirty && !needRescan) return
  frostState.dirty = false
  if (needRescan) {
    frostState.lastScan = nowSec
    const els = document.querySelectorAll('.card:not(.login-preview):not(.public-landing)')
    const seen = new Set(els)
    for (const el of frostState.cards.keys()) {
      if (!seen.has(el)) frostState.cards.delete(el)
    }
    for (let i = 0; i < els.length; i++) {
      const el = els[i]
      if (!frostState.cards.has(el)) {
        frostState.cards.set(el, { rect: el.getBoundingClientRect(), bins: new Float32Array(CARD_BINS) })
      }
    }
  }
  for (const [el, entry] of frostState.cards.entries()) {
    entry.rect = el.getBoundingClientRect()
  }
}

export function brushCardFrost(frostState, cx, cy) {
  for (const entry of frostState.cards.values()) {
    const r = entry.rect
    if (!r || r.width < 20) continue
    if (cy < r.top - 22 || cy > r.top + 28 || cx < r.left - 30 || cx > r.right + 30) continue
    const rel = (cx - r.left) / r.width
    const centerBin = Math.floor(rel * CARD_BINS)
    const span = Math.max(2, Math.round((52 / r.width) * CARD_BINS))
    for (let b = Math.max(0, centerBin - span); b <= Math.min(CARD_BINS - 1, centerBin + span); b++) {
      const falloff = 1 - Math.abs(b - centerBin) / (span + 1)
      const cleared = entry.bins[b] * falloff * 0.75
      if (cleared > 0.3 && frostState.puffs.length < 48) {
        frostState.puffs.push({
          x: r.left + ((b + 0.5) / CARD_BINS) * r.width,
          y: r.top,
          vx: (Math.random() - 0.5) * 48,
          vy: -18 - Math.random() * 34,
          r: 1.5 + Math.random() * 2,
          alpha: 0.85,
        })
      }
      entry.bins[b] = Math.max(0, entry.bins[b] - cleared)
    }
  }
}

export function updateAndDrawCardFrost(ctx, frostState, pool, maxPool, dt, nowSec, width, height, isStatic, fade) {
  if (fade <= 0.01) return
  syncCardRects(frostState, nowSec)

  // Gentle accumulation from falling snowflakes near card tops
  if (!isStatic) {
    for (let i = 0; i < maxPool; i++) {
      const p = pool[i]
      if (!p.active || p.season !== 'winter') continue
      for (const entry of frostState.cards.values()) {
        const r = entry.rect
        if (r.top < 0 || r.top > height || r.width < 40) continue
        if (p.x >= r.left + 12 && p.x <= r.right - 12 && Math.abs(p.y - r.top) < 5) {
          const bin = Math.min(CARD_BINS - 1, Math.max(0, Math.floor(((p.x - r.left) / r.width) * CARD_BINS)))
          entry.bins[bin] = Math.min(13, entry.bins[bin] + 0.75)
          p.y = -15
          p.x = Math.random() * width
          break
        }
      }
    }
  }

  // Draw rounded snow drift along top of each visible .card
  ctx.save()
  ctx.globalAlpha = 0.9 * fade
  ctx.fillStyle = '#f0f9ff'
  for (const entry of frostState.cards.values()) {
    const r = entry.rect
    if (r.bottom < 0 || r.top > height || r.width < 40) continue
    let hasSnow = false
    for (let b = 0; b < CARD_BINS; b++) {
      if (entry.bins[b] > 0.15) {
        hasSnow = true
        break
      }
    }
    if (!hasSnow) continue

    const left = r.left + 14
    const usableW = Math.max(20, r.width - 28)
    const step = usableW / (CARD_BINS - 1)
    ctx.beginPath()
    ctx.moveTo(left, r.top + 1)
    for (let b = 0; b < CARD_BINS; b++) {
      const sx = left + b * step
      const sy = r.top - entry.bins[b]
      ctx.lineTo(sx, sy)
    }
    ctx.lineTo(left + usableW, r.top + 1)
    ctx.closePath()
    ctx.fill()
  }

  // Brushed snow puffs
  for (let i = frostState.puffs.length - 1; i >= 0; i--) {
    const pf = frostState.puffs[i]
    if (!isStatic) {
      pf.x += pf.vx * dt
      pf.y += pf.vy * dt
      pf.vy += 85 * dt
      pf.alpha -= dt * 1.4
      if (pf.alpha <= 0) {
        frostState.puffs.splice(i, 1)
        continue
      }
    }
    ctx.globalAlpha = Math.max(0, pf.alpha) * fade
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

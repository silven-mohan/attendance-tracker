// SPDX-License-Identifier: MIT

// Monsoon scene helpers: pre-rendered offscreen thunderheads, branching lightning,
// 3-minute sunbreak rainbow, wet glossy foreground with swaying coconut & banana palms,
// and viewport glass water droplets.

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
    freq *= 2.04
  }
  return sum / norm
}

// Pre-render 3 parallax thunderhead layers ONCE from soft 2D FBM noise.
// Returns array of 3 offscreen <canvas> elements (seamless horizontal wrap).
export function createThunderheadLayers(scale = 1) {
  if (typeof document === 'undefined') return []
  const s = Math.max(0.4, Math.min(1, scale))
  const specs = [
    {
      w: Math.round(720 * s),
      h: Math.round(190 * s),
      seed: 1103,
      baseSlate: [86, 108, 130],
      underViolet: [54, 42, 72],
      rim: [220, 234, 248],
      density: 0.44,
    },
    {
      w: Math.round(800 * s),
      h: Math.round(220 * s),
      seed: 2207,
      baseSlate: [64, 84, 106],
      underViolet: [46, 33, 66],
      rim: [228, 240, 252],
      density: 0.48,
    },
    {
      w: Math.round(880 * s),
      h: Math.round(245 * s),
      seed: 3313,
      baseSlate: [46, 62, 82],
      underViolet: [36, 24, 54],
      rim: [236, 246, 255],
      density: 0.52,
    },
  ]

  return specs.map((spec) => {
    const c = document.createElement('canvas')
    c.width = spec.w
    c.height = spec.h
    const ctx = c.getContext('2d')
    if (!ctx) return c

    const img = ctx.createImageData(spec.w, spec.h)
    const data = img.data
    const noise = createNoise2D(spec.seed, 64)

    for (let y = 0; y < spec.h; y++) {
      const ny = y / spec.h
      // Vertical cloud envelope: tapered top billows, fuller mid-belly, soft fade bottom
      const env = ny < 0.25 ? ny / 0.25 : ny > 0.72 ? (1 - ny) / 0.28 : 1
      for (let x = 0; x < spec.w; x++) {
        // Tileable horizontal coordinate via cos/sin mapping onto noise torus
        const ang = (x / spec.w) * Math.PI * 2
        const nx = Math.cos(ang) * 2.2 + 4.0
        const nz = Math.sin(ang) * 2.2 + 4.0
        const n = fbm2D(noise, nx + ny * 1.4, nz + ny * 2.4, 4)
        const billow = n * env
        const alpha = Math.max(0, Math.min(1, (billow - (1 - spec.density)) * 3.1))

        if (alpha <= 0.01) continue

        // Silver rim along upper crest where light breaks through, bruised-violet underbelly below
        const rimWeight = Math.max(0, Math.min(1, (0.42 - ny) * 2.4)) * Math.max(0, n - 0.35) * 1.6
        const violetWeight = Math.max(0, Math.min(1, (ny - 0.46) * 2.1))

        let r = spec.baseSlate[0] * (1 - violetWeight) + spec.underViolet[0] * violetWeight
        let g = spec.baseSlate[1] * (1 - violetWeight) + spec.underViolet[1] * violetWeight
        let b = spec.baseSlate[2] * (1 - violetWeight) + spec.underViolet[2] * violetWeight

        const rw = Math.min(0.88, rimWeight)
        r = r * (1 - rw) + spec.rim[0] * rw
        g = g * (1 - rw) + spec.rim[1] * rw
        b = b * (1 - rw) + spec.rim[2] * rw

        const idx = (y * spec.w + x) * 4
        data[idx] = Math.round(r)
        data[idx + 1] = Math.round(g)
        data[idx + 2] = Math.round(b)
        data[idx + 3] = Math.round(alpha * 235)
      }
    }

    ctx.putImageData(img, 0, 0)
    return c
  })
}

export function createBoltBuffer(maxSegments = 48) {
  const segs = new Array(maxSegments)
  for (let i = 0; i < maxSegments; i++) {
    segs[i] = { x1: 0, y1: 0, x2: 0, y2: 0, width: 2, alpha: 1 }
  }
  return { segs, count: 0, originX: 0, originY: 0, alpha: 0 }
}

export function triggerLightningBolt(bolt, startX, startY, endY) {
  let idx = 0
  const max = bolt.segs.length
  let cx = startX
  let cy = startY
  const steps = 14
  const dy = (endY - startY) / steps

  for (let i = 0; i < steps && idx < max; i++) {
    const nx = cx + (Math.random() - 0.5) * 44
    const ny = cy + dy * (0.85 + Math.random() * 0.3)
    const s = bolt.segs[idx++]
    s.x1 = cx
    s.y1 = cy
    s.x2 = nx
    s.y2 = ny
    s.width = 2.4 - (i / steps) * 0.9
    s.alpha = 1

    // Add 2-3 branching forks
    if (i > 1 && i < steps - 3 && Math.random() < 0.42 && idx + 3 < max) {
      let bx = nx
      let by = ny
      const dir = Math.random() > 0.5 ? 1 : -1
      const bSteps = 2 + Math.floor(Math.random() * 3)
      for (let k = 0; k < bSteps && idx < max; k++) {
        const bnx = bx + dir * (14 + Math.random() * 24)
        const bny = by + dy * (0.65 + Math.random() * 0.45)
        const bs = bolt.segs[idx++]
        bs.x1 = bx
        bs.y1 = by
        bs.x2 = bnx
        bs.y2 = bny
        bs.width = 1.2 - k * 0.25
        bs.alpha = 0.78 - k * 0.14
        bx = bnx
        by = bny
      }
    }
    cx = nx
    cy = ny
  }

  bolt.count = idx
  bolt.originX = startX
  bolt.originY = startY
  bolt.alpha = 1
}

export function drawThunderheads(ctx, layers, width, height, elapsed, curPx, curPy, nightFactor, bolt, sunbreak) {
  if (!layers.length) return
  const yOffsets = [0.0, 0.03, 0.06]
  const speeds = [6, 11, 17]
  const paraFactors = [0.22, 0.45, 0.72]

  // Thunderheads part slightly & thin during the 20s sunbreak
  const baseAlpha = (1 - sunbreak * 0.36) * (1 - nightFactor * 0.68)

  for (let i = 0; i < layers.length; i++) {
    const cloud = layers[i]
    if (!cloud.width) continue
    const scaleY = Math.max(0.85, (height * 0.34) / cloud.height)
    const drawW = cloud.width * scaleY
    const drawH = cloud.height * scaleY
    const scroll = (elapsed * speeds[i]) % drawW
    const px = curPx * paraFactors[i]
    const py = curPy * paraFactors[i]
    const y = height * yOffsets[i] + py - 12

    ctx.save()
    ctx.globalAlpha = Math.max(0.18, baseAlpha * (0.72 + i * 0.12))
    let startX = -scroll + (px % drawW)
    if (startX > 0) startX -= drawW
    for (let x = startX; x < width + drawW; x += drawW) {
      ctx.drawImage(cloud, x, y, drawW + 1, drawH)
    }

    // Internal cloud illumination from lightning strike (radial brighten fading over ~600ms)
    if (bolt.alpha > 0.01) {
      ctx.globalCompositeOperation = 'lighter'
      const glowR = Math.min(width, height) * (0.42 + i * 0.08)
      const lx = bolt.originX + px * 0.5
      const ly = Math.min(y + drawH * 0.62, Math.max(y + 30, bolt.originY))
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, glowR)
      const peak = bolt.alpha * (0.58 - i * 0.08)
      g.addColorStop(0, `rgba(225, 240, 255, ${peak.toFixed(3)})`)
      g.addColorStop(0.35, `rgba(165, 190, 255, ${(peak * 0.55).toFixed(3)})`)
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, Math.max(0, y - 20), width, drawH + 40)
    }
    ctx.restore()
  }
}

export function drawSunbreakAndRainbow(ctx, width, height, lightX, sunbreak, isNight) {
  if (sunbreak <= 0.01 || isNight) return
  ctx.save()

  // Low sun breaks through beneath the thunderheads
  const sx = lightX * width
  const sy = height * 0.38
  ctx.globalCompositeOperation = 'lighter'
  const sunR = Math.min(width, height) * 0.48
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sunR)
  sg.addColorStop(0, `rgba(255, 248, 224, ${(0.36 * sunbreak).toFixed(3)})`)
  sg.addColorStop(0.4, `rgba(253, 224, 150, ${(0.16 * sunbreak).toFixed(3)})`)
  sg.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = sg
  ctx.beginPath()
  ctx.arc(sx, sy, sunR, 0, Math.PI * 2)
  ctx.fill()

  // Soft misty rainbow arc across opposite quadrant
  const rx = width * (lightX < 0.5 ? 0.62 : 0.38)
  const ry = height * 0.74
  const radius = Math.min(width * 0.44, height * 0.56)
  const bandW = Math.max(22, radius * 0.11)
  const rg = ctx.createRadialGradient(rx, ry, radius - bandW, rx, ry, radius + bandW)
  const a = sunbreak * 0.24
  rg.addColorStop(0.0, 'rgba(0,0,0,0)')
  rg.addColorStop(0.18, `rgba(139, 92, 246, ${(a * 0.7).toFixed(3)})`)
  rg.addColorStop(0.32, `rgba(56, 189, 248, ${(a * 0.85).toFixed(3)})`)
  rg.addColorStop(0.48, `rgba(74, 222, 128, ${(a * 0.8).toFixed(3)})`)
  rg.addColorStop(0.64, `rgba(250, 204, 21, ${(a * 0.9).toFixed(3)})`)
  rg.addColorStop(0.8, `rgba(244, 63, 94, ${(a * 0.85).toFixed(3)})`)
  rg.addColorStop(1.0, 'rgba(0,0,0,0)')

  ctx.strokeStyle = rg
  ctx.lineWidth = bandW * 2
  ctx.beginPath()
  ctx.arc(rx, ry, radius, Math.PI * 1.06, Math.PI * 1.94)
  ctx.stroke()

  ctx.restore()
}

/** Pre-render a single reusable vertical rain streak sprite to avoid per-particle createLinearGradient. */
export function createRainStreakSprite() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 6
  c.height = 64
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const grad = ctx.createLinearGradient(0, 0, 0, 64)
  grad.addColorStop(0, 'rgba(224, 244, 255, 0)')
  grad.addColorStop(0.65, 'rgba(224, 244, 255, 0.78)')
  grad.addColorStop(1, 'rgba(255, 255, 255, 1)')
  ctx.fillStyle = grad
  ctx.fillRect(2, 0, 2, 64)
  return c
}

export function drawLightningBolt(ctx, bolt, width, height, isNight = false) {
  if (bolt.alpha <= 0.01 || bolt.count === 0) return
  ctx.save()

  // Softened page-wide atmospheric flash (capped below WCAG flash discomfort, softer at night)
  const flashPeak = isNight ? 0.055 : 0.095
  ctx.fillStyle = `rgba(214, 236, 255, ${(bolt.alpha * flashPeak).toFixed(3)})`
  ctx.fillRect(0, 0, width, height)

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Outer electric glow stroke
  for (let i = 0; i < bolt.count; i++) {
    const s = bolt.segs[i]
    ctx.globalAlpha = bolt.alpha * s.alpha * 0.36
    ctx.strokeStyle = '#93c5fd'
    ctx.lineWidth = s.width * 4.2
    ctx.beginPath()
    ctx.moveTo(s.x1, s.y1)
    ctx.lineTo(s.x2, s.y2)
    ctx.stroke()
  }

  // Crisp white-hot core stroke
  for (let i = 0; i < bolt.count; i++) {
    const s = bolt.segs[i]
    ctx.globalAlpha = bolt.alpha * s.alpha
    ctx.strokeStyle = '#f8fbff'
    ctx.lineWidth = s.width
    ctx.beginPath()
    ctx.moveTo(s.x1, s.y1)
    ctx.lineTo(s.x2, s.y2)
    ctx.stroke()
  }

  ctx.restore()
}

// Palm & banana silhouette positions (left/right edges so center cards remain legible)
const COCONUT_PALMS = [
  { xNorm: 0.045, hRatio: 0.24, lean: 0.18, fronds: 7 },
  { xNorm: 0.11, hRatio: 0.18, lean: -0.1, fronds: 6 },
  { xNorm: 0.91, hRatio: 0.23, lean: -0.22, fronds: 7 },
  { xNorm: 0.96, hRatio: 0.17, lean: 0.12, fronds: 6 },
]

const BANANA_CLUSTERS = [
  { xNorm: 0.02, scale: 1.0 },
  { xNorm: 0.16, scale: 0.85 },
  { xNorm: 0.84, scale: 0.88 },
  { xNorm: 0.975, scale: 1.02 },
]

export function drawWetGroundAndPalms(
  ctx,
  width,
  height,
  windAngle,
  elapsed,
  curPx,
  groundColor,
  lightColor,
  boltAlpha,
  sunbreak,
  fade
) {
  if (fade <= 0.01) return
  ctx.save()
  ctx.globalAlpha = fade

  const groundH = Math.max(38, height * 0.085)
  const gy = height - groundH

  // Wet, glossy foreground strip reflecting storm light, lightning, and sunbreak
  const sheen = Math.min(0.45, 0.14 + boltAlpha * 0.28 + sunbreak * 0.14)
  const gg = ctx.createLinearGradient(0, gy, 0, height)
  gg.addColorStop(0, 'rgba(0, 0, 0, 0)')
  gg.addColorStop(0.28, groundColor)
  gg.addColorStop(0.55, lightColor)
  gg.addColorStop(1, groundColor)

  ctx.fillStyle = groundColor
  ctx.fillRect(0, gy + groundH * 0.35, width, groundH * 0.7)

  ctx.save()
  ctx.globalAlpha = sheen * fade
  ctx.fillStyle = gg
  ctx.fillRect(0, gy + groundH * 0.25, width, groundH * 0.55)
  ctx.restore()

  // Subtle rain puddle specular ripples
  ctx.strokeStyle = lightColor
  ctx.lineWidth = 1
  ctx.globalAlpha = (0.14 + boltAlpha * 0.22) * fade
  for (let i = 0; i < 6; i++) {
    const rx = (i * 0.18 + 0.08) * width + curPx * 0.9
    const ry = height - groundH * (0.22 + (i % 3) * 0.14)
    const rw = 26 + ((i * 19) % 34)
    ctx.beginPath()
    ctx.ellipse(rx, ry, rw, 2.2, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Swaying coconut palms
  ctx.globalAlpha = 0.92 * fade
  const baseY = height + 4
  const swayBase = windAngle * 0.45

  for (let i = 0; i < COCONUT_PALMS.length; i++) {
    const palm = COCONUT_PALMS[i]
    const px = palm.xNorm * width + curPx * 1.05
    const trunkH = Math.min(240, Math.max(115, height * palm.hRatio))
    const gust = Math.sin(elapsed * 2.1 + i * 1.7) * 0.045
    const topLean = palm.lean + swayBase + gust
    const topX = px + Math.sin(topLean) * trunkH
    const topY = baseY - Math.cos(topLean * 0.5) * trunkH
    const ctrlX = px + Math.sin(topLean * 0.45) * trunkH * 0.45
    const ctrlY = baseY - trunkH * 0.52

    // Tapered curved trunk
    ctx.strokeStyle = groundColor
    ctx.lineWidth = 6.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(px, baseY)
    ctx.quadraticCurveTo(ctrlX, ctrlY, topX, topY)
    ctx.stroke()

    // Arching pinnate palm fronds bending with the wind
    for (let f = 0; f < palm.fronds; f++) {
      const spread = (f / (palm.fronds - 1) - 0.5) * 2.5
      const fAngle = spread + windAngle * 0.85 + Math.sin(elapsed * 2.8 + f + i) * 0.08
      const fLen = trunkH * (0.38 + (f % 2) * 0.08)
      const tipX = topX + Math.sin(fAngle) * fLen
      const tipY = topY - Math.cos(fAngle * 0.75) * fLen * 0.35 + Math.abs(Math.sin(fAngle)) * fLen * 0.45
      const midX = topX + Math.sin(fAngle * 0.65) * fLen * 0.55
      const midY = topY - fLen * 0.26

      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(topX, topY)
      ctx.quadraticCurveTo(midX, midY, tipX, tipY)
      ctx.stroke()

      // Leaflets drooping under rain & wind
      ctx.lineWidth = 1.1
      for (let l = 1; l <= 4; l++) {
        const t = l / 5
        const lx = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * midX + t * t * tipX
        const ly = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * midY + t * t * tipY
        ctx.beginPath()
        ctx.moveTo(lx, ly)
        ctx.lineTo(lx + Math.sin(windAngle) * 8 + (fAngle > 0 ? 4 : -4), ly + 11)
        ctx.stroke()
      }
    }
  }

  // Swaying banana leaf clusters near ground level
  ctx.fillStyle = groundColor
  for (let i = 0; i < BANANA_CLUSTERS.length; i++) {
    const bc = BANANA_CLUSTERS[i]
    const bx = bc.xNorm * width + curPx * 1.1
    const size = Math.min(72, Math.max(42, height * 0.085)) * bc.scale
    for (let k = -2; k <= 2; k++) {
      const ang = k * 0.38 + windAngle * 0.65 + Math.sin(elapsed * 2.4 + i + k) * 0.06
      const tipX = bx + Math.sin(ang) * size
      const tipY = baseY - Math.cos(ang * 0.7) * size * 0.92
      const perpX = Math.cos(ang) * size * 0.18
      const perpY = Math.sin(ang) * size * 0.18
      ctx.beginPath()
      ctx.moveTo(bx, baseY)
      ctx.quadraticCurveTo((bx + tipX) * 0.5 - perpX, (baseY + tipY) * 0.5 - perpY - 6, tipX, tipY)
      ctx.quadraticCurveTo((bx + tipX) * 0.5 + perpX, (baseY + tipY) * 0.5 + perpY + 4, bx, baseY)
      ctx.fill()
    }
  }

  ctx.restore()
}

export function createDropletPool(max = 10) {
  const arr = new Array(max)
  for (let i = 0; i < max; i++) {
    arr[i] = {
      x: 0,
      y: 0,
      r: 4,
      vy: 0,
      wait: 0,
      phase: 0,
      trailY: 0,
    }
  }
  return arr
}

export function seedDroplets(drops, count, width, height) {
  for (let i = 0; i < count; i++) {
    const d = drops[i]
    d.x = 40 + Math.random() * Math.max(200, width - 80)
    d.y = Math.random() * height * 0.85
    d.r = 3.2 + Math.random() * 3.8
    d.vy = 10 + Math.random() * 18
    d.wait = Math.random() * 2.5
    d.phase = Math.random() * Math.PI * 2
    d.trailY = d.y
  }
}

export function drawGlassDroplets(ctx, drops, count, width, height, dt, isStatic, lightX, lightColor, fade) {
  if (fade <= 0.01) return
  ctx.save()

  for (let i = 0; i < count; i++) {
    const d = drops[i]
    if (!isStatic) {
      if (d.wait > 0) {
        d.wait -= dt
      } else {
        d.phase += dt * 2.2
        d.y += d.vy * (0.7 + 0.4 * Math.sin(d.phase)) * dt
        d.x += Math.sin(d.phase * 1.3) * 3.2 * dt
        if (d.y - d.trailY > 68) d.trailY = d.y - 68
        if (d.y > height + 16) {
          d.x = 40 + Math.random() * Math.max(200, width - 80)
          d.y = -10 - Math.random() * 30
          d.trailY = d.y
          d.wait = 1.0 + Math.random() * 3.0
        }
      }
    }

    // Subtle wet condensation trail
    if (d.y - d.trailY > 4) {
      const tg = ctx.createLinearGradient(d.x, d.trailY, d.x, d.y)
      tg.addColorStop(0, 'rgba(220, 240, 255, 0)')
      tg.addColorStop(1, `rgba(220, 240, 255, ${(0.16 * fade).toFixed(3)})`)
      ctx.strokeStyle = tg
      ctx.lineWidth = Math.max(1, d.r * 0.35)
      ctx.beginPath()
      ctx.moveTo(d.x, d.trailY)
      ctx.lineTo(d.x, d.y)
      ctx.stroke()
    }

    // Small glass lens effect via radial gradient + lower caustic rim
    const gx = d.x + (lightX - 0.5) * d.r * 0.4
    const gy = d.y - d.r * 0.32
    const lg = ctx.createRadialGradient(gx, gy, d.r * 0.1, d.x, d.y, d.r * 1.15)
    lg.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * fade).toFixed(3)})`)
    lg.addColorStop(0.45, `rgba(186, 224, 252, ${(0.18 * fade).toFixed(3)})`)
    lg.addColorStop(0.82, `rgba(15, 30, 48, ${(0.32 * fade).toFixed(3)})`)
    lg.addColorStop(1, 'rgba(0, 0, 0, 0)')

    ctx.fillStyle = lg
    ctx.beginPath()
    ctx.ellipse(d.x, d.y, d.r * 0.92, d.r * 1.18, 0, 0, Math.PI * 2)
    ctx.fill()

    // Tiny lower-edge refracted light crescent
    ctx.strokeStyle = lightColor
    ctx.globalAlpha = 0.45 * fade
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.arc(d.x, d.y + d.r * 0.15, d.r * 0.78, 0.25, Math.PI - 0.25)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.restore()
}

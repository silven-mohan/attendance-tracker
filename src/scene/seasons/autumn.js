// SPDX-License-Identifier: MIT

// Autumn (Oct-Nov India) canvas modules:
// - Volumetric drifting god-rays & low golden sun
// - Golden paddy/millet field with visible wind waves & pointer stir
// - Amaltas petals, Gulmohar petals, and heart-shaped Peepal leaves
// - Dusk/night rows of flickering Diwali diyas with warm ground glow pools

export const AMALTAS_COLORS = ['#fde047', '#facc15', '#fbbf24']
export const GULMOHAR_COLORS = ['#fb923c', '#f97316', '#ef4444', '#ea580c']
export const PEEPAL_COLORS = ['#f59e0b', '#d97706', '#e76f51', '#eab308']

const MAX_PADDY = 160
const MAX_DIYAS = 16

export function createPaddyPool() {
  const arr = new Array(MAX_PADDY)
  for (let i = 0; i < MAX_PADDY; i++) {
    arr[i] = {
      xNorm: 0,
      row: 0,
      h: 34,
      lean: 0,
      stir: 0,
      stirVel: 0,
      phase: 0,
      goldTone: '#f59e0b',
    }
  }
  return arr
}

export function seedPaddyPool(paddy, count) {
  const tones = ['#fbbf24', '#f59e0b', '#fcd34d', '#d97706']
  for (let i = 0; i < count; i++) {
    const p = paddy[i]
    const slot = i / Math.max(1, count - 1)
    p.xNorm = Math.min(1, Math.max(0, slot + (Math.random() - 0.5) * 0.015))
    p.row = i % 3
    p.h = 26 + (2 - p.row) * 8 + Math.random() * 14
    p.lean = (Math.random() - 0.5) * 0.12
    p.stir = 0
    p.stirVel = 0
    p.phase = Math.random() * Math.PI * 2
    p.goldTone = tones[i % tones.length]
  }
}

export function createDiyaRow(count = MAX_DIYAS) {
  const diyas = []
  // Two symmetric foreground clusters framing the center cards, plus gentle edges
  const positions = [0.04, 0.09, 0.145, 0.2, 0.26, 0.32, 0.38, 0.62, 0.68, 0.74, 0.8, 0.855, 0.91, 0.96, 0.45, 0.55]
  for (let i = 0; i < Math.min(count, positions.length); i++) {
    diyas.push({
      xNorm: positions[i],
      yOffset: 10 + (i % 3) * 6,
      phase: i * 1.37 + Math.random() * 2,
      scale: 0.88 + (i % 2) * 0.16,
    })
  }
  return diyas
}

export function drawGodRays(ctx, width, height, sunPos, lightColor, elapsed, curPx, curPy, fade) {
  if (fade <= 0.01 || !sunPos?.visible) return
  const elev = sunPos.altitude
  const vis = Math.min(1, Math.max(0, (elev + 0.1) / 0.18)) * fade
  if (vis <= 0.01) return

  const sx = sunPos.x * width + curPx * 0.2
  const sy = sunPos.y * height + curPy * 0.15
  const len = Math.hypot(width, height) * 1.1

  ctx.save()
  ctx.globalCompositeOperation = 'lighter'

  // Soft low golden sun bloom
  const sunR = Math.min(width, height) * 0.28
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sunR)
  sg.addColorStop(0, `rgba(255, 244, 200, ${(0.36 * vis).toFixed(3)})`)
  sg.addColorStop(0.35, `rgba(251, 191, 36, ${(0.18 * vis).toFixed(3)})`)
  sg.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = sg
  ctx.beginPath()
  ctx.arc(sx, sy, sunR, 0, Math.PI * 2)
  ctx.fill()

  // 6 long volumetric god-ray wedges drifting slowly
  const rayCount = 6
  const baseDir = sunPos.x < 0.5 ? 0.95 : Math.PI - 0.95
  for (let i = 0; i < rayCount; i++) {
    const drift = Math.sin(elapsed * 0.16 + i * 1.4) * 0.07
    const angle = baseDir + (i - (rayCount - 1) / 2) * 0.21 + drift
    const spread = 0.065 + (i % 2) * 0.03
    const shimmer = 0.65 + 0.35 * Math.sin(elapsed * 0.42 + i * 2.1)
    const rayAlpha = (0.075 + (1 - Math.min(1, elev)) * 0.045) * vis * shimmer

    const x1 = sx + Math.cos(angle - spread) * len
    const y1 = sy + Math.sin(angle - spread) * len
    const x2 = sx + Math.cos(angle + spread) * len
    const y2 = sy + Math.sin(angle + spread) * len

    const rg = ctx.createRadialGradient(sx, sy, 12, sx, sy, len * 0.85)
    rg.addColorStop(0, `rgba(255, 224, 140, ${rayAlpha.toFixed(3)})`)
    rg.addColorStop(0.45, `rgba(245, 158, 11, ${(rayAlpha * 0.45).toFixed(3)})`)
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)')

    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.closePath()
    ctx.fill()
  }

  // Subtle evening haze band
  if (elev < 0.45) {
    const hazeA = Math.max(0, (0.45 - elev) * 0.4) * vis
    const hg = ctx.createLinearGradient(0, height * 0.55, 0, height * 0.92)
    hg.addColorStop(0, 'rgba(251, 191, 36, 0)')
    hg.addColorStop(0.5, `rgba(245, 158, 11, ${hazeA.toFixed(3)})`)
    hg.addColorStop(1, 'rgba(245, 158, 11, 0)')
    ctx.fillStyle = hg
    ctx.fillRect(0, height * 0.55, width, height * 0.37)
  }

  ctx.restore()
}

export function drawPaddyField(
  ctx,
  paddy,
  count,
  width,
  height,
  elapsed,
  dt,
  isStatic,
  curPx,
  groundColor,
  lightColor,
  isNight,
  fade
) {
  if (fade <= 0.01) return
  ctx.save()
  ctx.globalAlpha = fade

  // Mid-ground golden paddy/millet terrace band
  const fieldTop = height - Math.max(58, height * 0.115)
  const bandGrad = ctx.createLinearGradient(0, fieldTop - 8, 0, height)
  bandGrad.addColorStop(0, 'rgba(0, 0, 0, 0)')
  bandGrad.addColorStop(0.28, isNight ? groundColor : 'rgba(180, 108, 28, 0.34)')
  bandGrad.addColorStop(1, groundColor)
  ctx.fillStyle = bandGrad
  ctx.fillRect(0, fieldTop - 8, width, height - fieldTop + 8)

  const nightDim = isNight ? 0.35 : 0.92

  for (let i = 0; i < count; i++) {
    const p = paddy[i]
    const bx = p.xNorm * width + curPx * (0.72 + p.row * 0.1)
    const baseY = fieldTop + p.row * 16 + 18

    // Travelling wind wave across the golden paddy field
    const wave =
      Math.sin(p.xNorm * 14 - elapsed * 2.2) * 0.24 + Math.sin(p.xNorm * 29 - elapsed * 3.5 + p.phase * 0.3) * 0.09

    if (!isStatic) {
      const spring = -p.stir * 24 - p.stirVel * 4.4
      p.stirVel += spring * dt
      p.stir += p.stirVel * dt
    }

    const ang = p.lean + wave + p.stir
    const tipX = bx + Math.sin(ang) * p.h
    const tipY = baseY - Math.cos(ang) * p.h
    const ctrlX = bx + Math.sin(ang * 0.4) * p.h * 0.5
    const ctrlY = baseY - p.h * 0.55

    // Deep teal shadow stalk
    ctx.globalAlpha = (0.65 + p.row * 0.1) * fade
    ctx.strokeStyle = groundColor
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(bx, baseY)
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY)
    ctx.stroke()

    // Golden millet / paddy panicle head catching wind wave highlight
    const crestBoost = Math.max(0, Math.sin(p.xNorm * 14 - elapsed * 2.2)) * 0.28
    ctx.globalAlpha = Math.min(1, (0.58 + crestBoost) * nightDim * fade)
    ctx.strokeStyle = crestBoost > 0.18 && !isNight ? lightColor : p.goldTone
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    const panX = tipX + Math.sin(ang + 0.45) * 8
    const panY = tipY + Math.cos(ang + 0.45) * 5
    ctx.beginPath()
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(panX, panY)
    ctx.stroke()
  }

  ctx.restore()
}

export function drawAutumnParticle(ctx, size, kind, color, flipPhase) {
  const flip = Math.cos(flipPhase)
  ctx.scale(Math.abs(flip) < 0.18 ? (flip < 0 ? -0.18 : 0.18) : flip, 1)
  ctx.fillStyle = color

  if (kind === 0) {
    // Amaltas (Cassia fistula) golden-yellow cupped oval petal
    ctx.beginPath()
    ctx.ellipse(0, 0, size * 0.55, size * 0.92, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 1) {
    // Gulmohar (Delonix regia) flame orange-red spoon petal
    ctx.beginPath()
    ctx.moveTo(0, size * 0.85)
    ctx.quadraticCurveTo(-size * 0.18, size * 0.2, -size * 0.62, -size * 0.35)
    ctx.bezierCurveTo(-size * 0.45, -size * 0.95, size * 0.45, -size * 0.95, size * 0.62, -size * 0.35)
    ctx.quadraticCurveTo(size * 0.18, size * 0.2, 0, size * 0.85)
    ctx.closePath()
    ctx.fill()
  } else {
    // Heart-shaped Peepal leaf (Ficus religiosa) with slender drip-tip tail
    ctx.beginPath()
    ctx.moveTo(0, -size * 0.55)
    ctx.bezierCurveTo(-size * 0.45, -size * 1.0, -size * 1.05, -size * 0.35, -size * 0.65, size * 0.25)
    ctx.quadraticCurveTo(-size * 0.22, size * 0.65, 0, size * 1.25) // slender peepal tail
    ctx.quadraticCurveTo(size * 0.22, size * 0.65, size * 0.65, size * 0.25)
    ctx.bezierCurveTo(size * 1.05, -size * 0.35, size * 0.45, -size * 1.0, 0, -size * 0.55)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.35)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.moveTo(0, -size * 0.5)
    ctx.lineTo(0, size * 1.1)
    ctx.stroke()
  }
}

export function drawDiyas(ctx, diyas, width, height, elapsed, curPx, diyaFactor, fade) {
  const alpha = diyaFactor * fade
  if (alpha <= 0.02) return
  ctx.save()

  for (let i = 0; i < diyas.length; i++) {
    const d = diyas[i]
    const dx = d.xNorm * width + curPx * 1.08
    const dy = height - d.yOffset
    const s = d.scale

    const flicker = 0.86 + 0.14 * Math.sin(elapsed * 7.5 + d.phase) + 0.08 * Math.sin(elapsed * 13.2 + d.phase * 1.7)

    // Warm glow pool cast on the foreground ground
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    const poolR = 36 * s * flicker
    const pg = ctx.createRadialGradient(dx, dy - 4 * s, 1, dx, dy + 2 * s, poolR)
    pg.addColorStop(0, `rgba(253, 224, 71, ${(0.34 * alpha).toFixed(3)})`)
    pg.addColorStop(0.45, `rgba(249, 115, 22, ${(0.18 * alpha).toFixed(3)})`)
    pg.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = pg
    ctx.beginPath()
    ctx.ellipse(dx, dy + 2 * s, poolR * 1.35, poolR * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // Tiny terracotta clay diya bowl
    ctx.globalAlpha = 0.94 * alpha
    ctx.fillStyle = '#9a3412'
    ctx.beginPath()
    ctx.moveTo(dx - 8 * s, dy)
    ctx.quadraticCurveTo(dx, dy + 6.5 * s, dx + 8 * s, dy)
    ctx.lineTo(dx + 5.5 * s, dy - 1.5 * s)
    ctx.lineTo(dx - 5.5 * s, dy - 1.5 * s)
    ctx.closePath()
    ctx.fill()

    // Flickering teardrop diya flame (amber outer + white-gold core)
    const fH = 10.5 * s * flicker
    const sway = Math.sin(elapsed * 5.2 + d.phase) * 1.2 * s
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.moveTo(dx, dy - 1 * s)
    ctx.quadraticCurveTo(dx - 3.6 * s, dy - fH * 0.45, dx + sway, dy - fH)
    ctx.quadraticCurveTo(dx + 3.6 * s, dy - fH * 0.45, dx, dy - 1 * s)
    ctx.fill()

    ctx.fillStyle = '#fffbeb'
    ctx.beginPath()
    ctx.ellipse(dx + sway * 0.35, dy - fH * 0.36, 1.4 * s, 2.8 * s * flicker, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

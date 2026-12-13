// SPDX-License-Identifier: MIT

// Summer (Mar-May India) canvas modules:
// - Additive-bloom white-hot sun & warm marigold/rose dusk corona
// - Swaying foreground dry grass blades reacting to wind gusts & pointer sweeps

export const MAX_GRASS = 96
const GRASS_PALETTE = ['#7a6139', '#947849', '#b08f57', '#5c4828', '#c4a46a']

export function createGrassPool() {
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

export function seedGrassPool(blades, count) {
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

export function drawSummerSunBloom(ctx, width, height, sunPos, curPx, curPy, fade) {
  if (fade <= 0.01 || !sunPos?.visible) return
  const elev = sunPos.altitude
  const vis = Math.min(1, Math.max(0, (elev + 0.1) / 0.16)) * fade
  if (vis <= 0.01) return

  const sx = sunPos.x * width + curPx * 0.18
  const sy = sunPos.y * height + curPy * 0.14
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

export function drawDryGrass(ctx, grass, grassCount, width, height, elapsedTime, dt, isStatic, curPx, st, fade) {
  if (fade <= 0.01) return
  ctx.save()
  ctx.globalAlpha = 0.88 * fade
  const baseY = height + 4

  for (let i = 0; i < grassCount; i++) {
    const b = grass[i]
    if (!isStatic) {
      const breeze =
        Math.sin(elapsedTime * 1.15 + b.phase + b.xNorm * 6) * 0.07 + Math.sin(elapsedTime * 2.3 + b.xNorm * 14) * 0.025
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

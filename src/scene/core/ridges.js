// SPDX-License-Identifier: MIT

// Procedural seeded noise & SVG ridge/ground/tree path generator.
// Each season and layer uses a distinct deterministic seed so layers never look copy-pasted.

const SEASON_SEEDS = {
  winter: 104729,
  monsoon: 224737,
  autumn: 350377,
  summer: 479909,
}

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

function createNoise1D(seed, tableSize = 64) {
  const rand = mulberry32(seed)
  const table = new Float32Array(tableSize)
  for (let i = 0; i < tableSize; i++) table[i] = rand()
  return (x) => {
    const xi = Math.floor(x)
    const xf = x - xi
    const u = xf * xf * (3 - 2 * xf)
    const i0 = ((xi % tableSize) + tableSize) % tableSize
    const i1 = (i0 + 1) % tableSize
    return table[i0] + (table[i1] - table[i0]) * u
  }
}

function fbm(noise, x, octaves = 4, lacunarity = 2.05, gain = 0.5) {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq)
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}

function ridgedFbm(noise, x, octaves = 4, lacunarity = 2.1, gain = 0.52) {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    const n = noise(x * freq)
    const ridge = 1 - Math.abs(n * 2 - 1)
    sum += amp * ridge * ridge
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}

const VIEW_W = 1440
const VIEW_H = 360

function buildSmoothAreaPath(points, bottomY = VIEW_H) {
  if (!points.length) return ''
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const mx = ((p0.x + p1.x) * 0.5).toFixed(1)
    const my = ((p0.y + p1.y) * 0.5).toFixed(1)
    d += ` Q${p0.x.toFixed(1)},${p0.y.toFixed(1)} ${mx},${my}`
  }
  const last = points[points.length - 1]
  d += ` L${last.x.toFixed(1)},${last.y.toFixed(1)} L${VIEW_W},${bottomY} L0,${bottomY} Z`
  return d
}

function buildPolylineAreaPath(points, bottomY = VIEW_H) {
  if (!points.length) return ''
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i].x.toFixed(1)},${points[i].y.toFixed(1)}`
  }
  d += ` L${VIEW_W},${bottomY} L0,${bottomY} Z`
  return d
}

function buildRimStrokePath(points) {
  if (!points.length) return ''
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`
  for (let i = 1; i < points.length; i++) {
    d += ` L${points[i].x.toFixed(1)},${points[i].y.toFixed(1)}`
  }
  return d
}

function sampleLayerPoints({ seed, baseY, amp, freq, octaves, ridged, steps, drift = 0 }) {
  const noise = createNoise1D(seed)
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = t * VIEW_W
    const nx = t * freq + drift
    const val = ridged ? ridgedFbm(noise, nx, octaves) : fbm(noise, nx, octaves)
    const macro = Math.sin(t * Math.PI * 2 + drift) * 0.14
    const y = baseY - (val - 0.42 + macro) * amp
    pts.push({ x, y })
  }
  return pts
}

function buildWinterSnowCaps(points, rand) {
  const caps = []
  for (let i = 2; i < points.length - 2; i++) {
    const prev = points[i - 1]
    const curr = points[i]
    const next = points[i + 1]
    if (curr.y < prev.y && curr.y < next.y && curr.y < 185) {
      const span = 26 + rand() * 24
      const drop = 20 + rand() * 18
      const lx = curr.x - span
      const ly = curr.y + drop
      const rx = curr.x + span * 1.15
      const ry = curr.y + drop * 1.05
      const mx1 = curr.x - span * 0.35
      const my1 = curr.y + drop * 0.68
      const mx2 = curr.x + span * 0.38
      const my2 = curr.y + drop * 0.72
      caps.push(
        `M${curr.x.toFixed(1)},${curr.y.toFixed(1)} L${lx.toFixed(1)},${ly.toFixed(1)} L${mx1.toFixed(1)},${my1.toFixed(1)} L${curr.x.toFixed(1)},${(curr.y + drop * 0.92).toFixed(1)} L${mx2.toFixed(1)},${my2.toFixed(1)} L${rx.toFixed(1)},${ry.toFixed(1)} Z`
      )
    }
  }
  return caps.join(' ')
}

function buildPineTrees(points, seed) {
  const rand = mulberry32(seed)
  let d = ''
  for (let i = 1; i < points.length - 1; i++) {
    if (rand() > 0.55) continue
    const cluster = 1 + Math.floor(rand() * 3)
    for (let c = 0; c < cluster; c++) {
      const px = points[i].x + (rand() - 0.5) * 32
      if (px < 12 || px > VIEW_W - 12) continue
      const py = points[i].y + 4
      const h = 22 + rand() * 28
      const w = h * (0.32 + rand() * 0.12)
      // Two-tier conifer silhouette
      d += `M${px.toFixed(1)},${(py - h).toFixed(1)} L${(px - w * 0.72).toFixed(1)},${(py - h * 0.42).toFixed(1)} L${(px - w * 0.32).toFixed(1)},${(py - h * 0.42).toFixed(1)} L${(px - w).toFixed(1)},${py.toFixed(1)} L${(px + w).toFixed(1)},${py.toFixed(1)} L${(px + w * 0.32).toFixed(1)},${(py - h * 0.42).toFixed(1)} L${(px + w * 0.72).toFixed(1)},${(py - h * 0.42).toFixed(1)} Z `
    }
  }
  return d
}

function buildDeciduousCanopies(points, seed, density = 0.5) {
  const rand = mulberry32(seed)
  const circles = []
  for (let i = 1; i < points.length - 1; i++) {
    if (rand() > density) continue
    const cx = points[i].x + (rand() - 0.5) * 24
    const cy = points[i].y - 2 + (rand() - 0.5) * 6
    const r = 14 + rand() * 18
    circles.push({ cx: Number(cx.toFixed(1)), cy: Number(cy.toFixed(1)), r: Number(r.toFixed(1)) })
  }
  return circles
}

function buildOrchardTrees(points, seed) {
  const rand = mulberry32(seed)
  const trees = []
  for (let i = 1; i < points.length - 1; i++) {
    if (rand() > 0.68) continue
    const x = points[i].x + (rand() - 0.5) * 26
    if (x < 24 || x > VIEW_W - 24) continue
    const y = points[i].y + 4
    const h = 30 + rand() * 24
    const w = h * (1.05 + rand() * 0.45)
    const trunkH = h * (0.28 + rand() * 0.12)
    const trunkW = 2.6 + rand() * 1.8
    const cy = y - trunkH
    const r = w * 0.34
    const tilt = (rand() - 0.5) * 4

    const trunkD = `M${(x - trunkW).toFixed(1)},${(y + 4).toFixed(1)} L${(x - trunkW * 0.65).toFixed(1)},${(cy + 4).toFixed(1)} L${(x + trunkW * 0.65).toFixed(1)},${(cy + 4).toFixed(1)} L${(x + trunkW).toFixed(1)},${(y + 4).toFixed(1)} Z`

    // Broad multi-lobed neem/mango crown path
    const lx = x - w * 0.46
    const rx = x + w * 0.46
    const topY = cy - h * 0.72
    const canopyD = [
      `M${(x - w * 0.32).toFixed(1)},${(cy + 2).toFixed(1)}`,
      `C${(lx - r * 0.45).toFixed(1)},${(cy + 1).toFixed(1)} ${(lx - r * 0.35).toFixed(1)},${(cy - r * 1.15).toFixed(1)} ${(x - w * 0.24).toFixed(1)},${(cy - r * 1.35).toFixed(1)}`,
      `C${(x - w * 0.18 + tilt).toFixed(1)},${(topY - r * 0.35).toFixed(1)} ${(x + w * 0.18 + tilt).toFixed(1)},${(topY - r * 0.35).toFixed(1)} ${(x + w * 0.24).toFixed(1)},${(cy - r * 1.3).toFixed(1)}`,
      `C${(rx + r * 0.35).toFixed(1)},${(cy - r * 1.1).toFixed(1)} ${(rx + r * 0.45).toFixed(1)},${(cy + 1).toFixed(1)} ${(x + w * 0.32).toFixed(1)},${(cy + 2).toFixed(1)}`,
      'Z',
    ].join(' ')

    trees.push({
      baseX: Number(x.toFixed(1)),
      baseY: Number((y + 4).toFixed(1)),
      w: Number(w.toFixed(1)),
      h: Number(h.toFixed(1)),
      trunkD,
      canopyD,
    })
  }
  return trees
}

function buildAutumnTrees(points, seed) {
  const rand = mulberry32(seed)
  const banyans = []
  const peepals = []
  for (let i = 2; i < points.length - 2; i += 3) {
    const x = points[i].x + (rand() - 0.5) * 28
    if (x < 40 || x > VIEW_W - 40) continue
    const y = points[i].y + 4
    const isBanyan = i % 2 === 0

    if (isBanyan) {
      // Iconic wide-spreading Indian banyan with hanging aerial prop roots
      const w = 68 + rand() * 34
      const h = 38 + rand() * 18
      const trunkH = h * 0.42
      const cy = y - trunkH
      const trunkW = 4.2 + rand() * 2.2
      const trunkD = `M${(x - trunkW * 1.3).toFixed(1)},${(y + 5).toFixed(1)} L${(x - trunkW * 0.7).toFixed(1)},${cy.toFixed(1)} L${(x + trunkW * 0.7).toFixed(1)},${cy.toFixed(1)} L${(x + trunkW * 1.3).toFixed(1)},${(y + 5).toFixed(1)} Z`
      const canopyD = [
        `M${(x - w * 0.52).toFixed(1)},${(cy + 3).toFixed(1)}`,
        `C${(x - w * 0.58).toFixed(1)},${(cy - h * 0.45).toFixed(1)} ${(x - w * 0.34).toFixed(1)},${(cy - h * 0.85).toFixed(1)} ${(x - w * 0.14).toFixed(1)},${(cy - h * 0.78).toFixed(1)}`,
        `C${(x - w * 0.04).toFixed(1)},${(cy - h * 1.02).toFixed(1)} ${(x + w * 0.12).toFixed(1)},${(cy - h * 1.0).toFixed(1)} ${(x + w * 0.2).toFixed(1)},${(cy - h * 0.76).toFixed(1)}`,
        `C${(x + w * 0.38).toFixed(1)},${(cy - h * 0.82).toFixed(1)} ${(x + w * 0.58).toFixed(1)},${(cy - h * 0.42).toFixed(1)} ${(x + w * 0.52).toFixed(1)},${(cy + 3).toFixed(1)}`,
        'Z',
      ].join(' ')
      const roots = []
      const rootCount = 3 + Math.floor(rand() * 3)
      for (let r = 0; r < rootCount; r++) {
        const rx = x + (r / (rootCount - 1) - 0.5) * w * 0.68
        if (Math.abs(rx - x) < trunkW * 1.8) continue
        roots.push({
          x1: Number(rx.toFixed(1)),
          y1: Number((cy - 2).toFixed(1)),
          x2: Number((rx + (rand() - 0.5) * 3).toFixed(1)),
          y2: Number((y + 4).toFixed(1)),
        })
      }
      banyans.push({ trunkD, canopyD, roots })
    } else {
      // Graceful domed peepal tree silhouette with slender trunk and slight upper spire
      const w = 44 + rand() * 22
      const h = 46 + rand() * 20
      const trunkH = h * 0.38
      const cy = y - trunkH
      const trunkW = 2.8 + rand() * 1.5
      const trunkD = `M${(x - trunkW * 1.1).toFixed(1)},${(y + 5).toFixed(1)} L${(x - trunkW * 0.6).toFixed(1)},${cy.toFixed(1)} L${(x + trunkW * 0.6).toFixed(1)},${cy.toFixed(1)} L${(x + trunkW * 1.1).toFixed(1)},${(y + 5).toFixed(1)} Z`
      const canopyD = [
        `M${(x - w * 0.42).toFixed(1)},${(cy + 2).toFixed(1)}`,
        `C${(x - w * 0.52).toFixed(1)},${(cy - h * 0.36).toFixed(1)} ${(x - w * 0.28).toFixed(1)},${(cy - h * 0.72).toFixed(1)} ${x.toFixed(1)},${(cy - h * 0.96).toFixed(1)}`,
        `C${(x + w * 0.28).toFixed(1)},${(cy - h * 0.72).toFixed(1)} ${(x + w * 0.52).toFixed(1)},${(cy - h * 0.36).toFixed(1)} ${(x + w * 0.42).toFixed(1)},${(cy + 2).toFixed(1)}`,
        'Z',
      ].join(' ')
      peepals.push({ trunkD, canopyD })
    }
  }
  return { banyans, peepals }
}

export function generateSeasonRidges(season) {
  const baseSeed = SEASON_SEEDS[season] || SEASON_SEEDS.winter
  const rand = mulberry32(baseSeed + 17)

  const configs = {
    winter: [
      { baseY: 162, amp: 148, freq: 5.2, octaves: 4, ridged: true, steps: 42, drift: 0.4 },
      { baseY: 222, amp: 108, freq: 4.1, octaves: 4, ridged: true, steps: 36, drift: 2.1 },
      { baseY: 274, amp: 68, freq: 3.4, octaves: 3, ridged: false, steps: 32, drift: 4.3 },
      { baseY: 318, amp: 32, freq: 2.6, octaves: 2, ridged: false, steps: 24, drift: 1.7 },
    ],
    monsoon: [
      { baseY: 168, amp: 120, freq: 3.6, octaves: 4, ridged: false, steps: 34, drift: 1.1 },
      { baseY: 224, amp: 92, freq: 3.1, octaves: 4, ridged: false, steps: 30, drift: 3.4 },
      { baseY: 272, amp: 66, freq: 2.8, octaves: 3, ridged: false, steps: 28, drift: 5.2 },
      { baseY: 316, amp: 34, freq: 2.2, octaves: 2, ridged: false, steps: 24, drift: 2.9 },
    ],
    autumn: [
      { baseY: 174, amp: 112, freq: 3.2, octaves: 4, ridged: false, steps: 32, drift: 0.8 },
      { baseY: 226, amp: 86, freq: 2.9, octaves: 3, ridged: false, steps: 28, drift: 2.7 },
      { baseY: 276, amp: 60, freq: 2.5, octaves: 3, ridged: false, steps: 26, drift: 4.9 },
      { baseY: 320, amp: 28, freq: 2.0, octaves: 2, ridged: false, steps: 22, drift: 1.3 },
    ],
    summer: [
      { baseY: 184, amp: 94, freq: 2.6, octaves: 3, ridged: false, steps: 28, drift: 1.5 },
      { baseY: 234, amp: 76, freq: 2.4, octaves: 3, ridged: false, steps: 26, drift: 3.8 },
      { baseY: 280, amp: 52, freq: 2.2, octaves: 3, ridged: false, steps: 24, drift: 5.7 },
      { baseY: 322, amp: 26, freq: 1.9, octaves: 2, ridged: false, steps: 20, drift: 0.6 },
    ],
  }

  const cfg = configs[season] || configs.winter
  const pts1 = sampleLayerPoints({ ...cfg[0], seed: baseSeed + 101 })
  const pts2 = sampleLayerPoints({ ...cfg[1], seed: baseSeed + 211 })
  const pts3 = sampleLayerPoints({ ...cfg[2], seed: baseSeed + 307 })
  const ptsG = sampleLayerPoints({ ...cfg[3], seed: baseSeed + 409 })

  const area = (pts, ridged) => (ridged ? buildPolylineAreaPath(pts) : buildSmoothAreaPath(pts))

  const snowCaps = season === 'winter' ? buildWinterSnowCaps(pts1, rand) : ''
  const pines = season === 'winter' ? buildPineTrees(pts3, baseSeed + 503) : ''
  const canopies = season === 'monsoon' ? buildDeciduousCanopies(pts3, baseSeed + 709, 0.42) : []
  const orchardTrees = season === 'summer' ? buildOrchardTrees(pts3, baseSeed + 809) : []
  const autumnTrees = season === 'autumn' ? buildAutumnTrees(pts3, baseSeed + 607) : { banyans: [], peepals: [] }

  // Distant valley houses nestled on winter saddles with warm flickering windows
  const cabins =
    season === 'winter'
      ? [3, 9, 19, 26]
          .map((idx, k) => {
            const p = pts3[idx]
            if (!p) return null
            return {
              x: Math.round(p.x),
              y: Math.round(p.y + 4),
              scale: k % 2 === 0 ? 0.85 : 0.72,
              delay: (k * 0.9).toFixed(1),
            }
          })
          .filter(Boolean)
      : []

  const norm = (pts) =>
    pts.map((p) => ({
      xNorm: Number((p.x / VIEW_W).toFixed(4)),
      yNorm: Number((p.y / VIEW_H).toFixed(4)),
    }))

  return {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    layers: [
      { d: area(pts1, cfg[0].ridged), rim: buildRimStrokePath(pts1), depth: 1 },
      { d: area(pts2, cfg[1].ridged), rim: buildRimStrokePath(pts2), depth: 2 },
      { d: area(pts3, cfg[2].ridged), rim: buildRimStrokePath(pts3), depth: 3 },
    ],
    ground: {
      d: buildSmoothAreaPath(ptsG),
      rim: buildRimStrokePath(ptsG),
    },
    ridge3Norm: norm(pts3),
    groundNorm: norm(ptsG),
    snowCaps,
    pines,
    canopies,
    orchardTrees,
    autumnTrees,
    cabins,
  }
}

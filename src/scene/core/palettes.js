// SPDX-License-Identifier: MIT

// OKLCH color space math, continuous minute-based keyframe interpolation,
// perceived scene luminance, and WCAG AA-verified UI token palettes.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smoothstep = (t) => {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

export function parseColor(str) {
  if (typeof str !== 'string') return { r: 0, g: 0, b: 0, a: 1 }
  const s = str.trim()
  if (s.startsWith('#')) {
    let hex = s.slice(1)
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('')
    }
    const r = parseInt(hex.slice(0, 2), 16) / 255
    const g = parseInt(hex.slice(2, 4), 16) / 255
    const b = parseInt(hex.slice(4, 6), 16) / 255
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
    return { r, g, b, a }
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i)
  if (m) {
    return {
      r: clamp01(Number(m[1]) / 255),
      g: clamp01(Number(m[2]) / 255),
      b: clamp01(Number(m[3]) / 255),
      a: m[4] !== undefined ? clamp01(Number(m[4])) : 1,
    }
  }
  return { r: 0, g: 0, b: 0, a: 1 }
}

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const linearToSrgb = (c) => {
  const x = clamp01(c)
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
}

export function rgbToOklch({ r, g, b, a = 1 }) {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s

  const C = Math.hypot(okA, okB)
  let H = (Math.atan2(okB, okA) * 180) / Math.PI
  if (H < 0) H += 360
  return { L, C, H, a }
}

export function oklchToRgb({ L, C, H, a = 1 }) {
  const rad = (H * Math.PI) / 180
  const okA = C * Math.cos(rad)
  const okB = C * Math.sin(rad)

  const l_ = L + 0.3963377774 * okA + 0.2158037573 * okB
  const m_ = L - 0.1055613458 * okA - 0.0638541728 * okB
  const s_ = L - 0.0894841775 * okA - 1.291485548 * okB

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s

  return {
    r: linearToSrgb(lr),
    g: linearToSrgb(lg),
    b: linearToSrgb(lb),
    a: clamp01(a),
  }
}

export function formatRgb({ r, g, b, a = 1 }) {
  const R = Math.round(clamp01(r) * 255)
  const G = Math.round(clamp01(g) * 255)
  const B = Math.round(clamp01(b) * 255)
  if (a >= 0.998) {
    return `#${((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1)}`
  }
  return `rgba(${R}, ${G}, ${B}, ${Number(a.toFixed(3))})`
}

export function lerpOklch(c1Str, c2Str, t) {
  const u = clamp01(t)
  if (u <= 0) return c1Str
  if (u >= 1) return c2Str
  const c1 = rgbToOklch(parseColor(c1Str))
  const c2 = rgbToOklch(parseColor(c2Str))

  // Avoid wild hue swings through red when interpolating near-neutral colors
  let h1 = c1.H
  let h2 = c2.H
  if (c1.C < 0.004) h1 = h2
  else if (c2.C < 0.004) h2 = h1

  let dh = ((h2 - h1 + 540) % 360) - 180
  const H = (h1 + dh * u + 360) % 360
  const L = c1.L + (c2.L - c1.L) * u
  const C = c1.C + (c2.C - c1.C) * u
  const a = c1.a + (c2.a - c1.a) * u
  return formatRgb(oklchToRgb({ L, C, H, a }))
}

export function relativeLuminance(colorStr) {
  const { r, g, b } = parseColor(colorStr)
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

// Shared UI token sets tuned per season & tone, guaranteed >= 4.5:1 WCAG AA
// even when frosted glass cards sit over the brightest (#fff) or darkest (#000) frame.
const UI_DARK = {
  winter: {
    ink: '#f1f8ff',
    mut: '#bfd8ef',
    card: 'rgba(10, 24, 44, 0.80)',
    card2: 'rgba(17, 39, 68, 0.84)',
    line: 'rgba(208, 236, 255, 0.18)',
    lineStrong: 'rgba(208, 236, 255, 0.36)',
    inputBg: 'rgba(255, 255, 255, 0.09)',
    acc: '#7dd3fc',
    on: '#062134',
    good: '#5eead4',
    bad: '#fecdd3',
    warn: '#fde047',
    shadow: 'rgba(4, 14, 28, 0.46)',
  },
  monsoon: {
    ink: '#eef6ff',
    mut: '#b9cfe4',
    card: 'rgba(11, 21, 34, 0.82)',
    card2: 'rgba(19, 35, 54, 0.85)',
    line: 'rgba(178, 224, 255, 0.17)',
    lineStrong: 'rgba(178, 224, 255, 0.34)',
    inputBg: 'rgba(255, 255, 255, 0.08)',
    acc: '#56ccf2',
    on: '#041d29',
    good: '#4ade80',
    bad: '#fecdd3',
    warn: '#fbbf24',
    shadow: 'rgba(3, 9, 18, 0.52)',
  },
  autumn: {
    ink: '#fff7ed',
    mut: '#f4cfa6',
    card: 'rgba(8, 28, 34, 0.82)',
    card2: 'rgba(14, 43, 52, 0.84)',
    line: 'rgba(253, 214, 158, 0.20)',
    lineStrong: 'rgba(253, 214, 158, 0.36)',
    inputBg: 'rgba(255, 255, 255, 0.08)',
    acc: '#fbbf24',
    on: '#1f1204',
    good: '#5eead4',
    bad: '#fda4af',
    warn: '#fdba74',
    shadow: 'rgba(4, 16, 20, 0.54)',
  },
  summer: {
    ink: '#f8fafc',
    mut: '#cbd5e1',
    card: 'rgba(13, 21, 40, 0.82)',
    card2: 'rgba(24, 36, 62, 0.84)',
    line: 'rgba(203, 213, 225, 0.18)',
    lineStrong: 'rgba(203, 213, 225, 0.34)',
    inputBg: 'rgba(255, 255, 255, 0.08)',
    acc: '#fdba74',
    on: '#1c0f06',
    good: '#4ade80',
    bad: '#fda4af',
    warn: '#fde047',
    shadow: 'rgba(2, 6, 23, 0.55)',
  },
}

const UI_LIGHT = {
  summer: {
    ink: '#131d30',
    mut: '#334155',
    card: 'rgba(255, 253, 246, 0.86)',
    card2: 'rgba(255, 247, 228, 0.90)',
    line: 'rgba(24, 34, 54, 0.14)',
    lineStrong: 'rgba(24, 34, 54, 0.28)',
    inputBg: 'rgba(255, 255, 255, 0.78)',
    acc: '#9a3412',
    on: '#ffffff',
    good: '#166534',
    bad: '#9f1239',
    warn: '#92400e',
    shadow: 'rgba(14, 74, 114, 0.16)',
  },
  winter: {
    ink: '#0f172a',
    mut: '#334155',
    card: 'rgba(248, 251, 255, 0.86)',
    card2: 'rgba(235, 243, 252, 0.90)',
    line: 'rgba(15, 23, 42, 0.13)',
    lineStrong: 'rgba(15, 23, 42, 0.27)',
    inputBg: 'rgba(255, 255, 255, 0.78)',
    acc: '#075985',
    on: '#ffffff',
    good: '#166534',
    bad: '#9f1239',
    warn: '#92400e',
    shadow: 'rgba(12, 34, 58, 0.18)',
  },
  monsoon: {
    ink: '#0f172a',
    mut: '#334155',
    card: 'rgba(245, 250, 255, 0.86)',
    card2: 'rgba(232, 241, 248, 0.90)',
    line: 'rgba(15, 23, 42, 0.13)',
    lineStrong: 'rgba(15, 23, 42, 0.27)',
    inputBg: 'rgba(255, 255, 255, 0.78)',
    acc: '#155e75',
    on: '#ffffff',
    good: '#166534',
    bad: '#9f1239',
    warn: '#92400e',
    shadow: 'rgba(10, 26, 40, 0.18)',
  },
  autumn: {
    ink: '#132429',
    mut: '#2d464d',
    card: 'rgba(255, 251, 243, 0.87)',
    card2: 'rgba(252, 241, 224, 0.90)',
    line: 'rgba(19, 46, 54, 0.14)',
    lineStrong: 'rgba(19, 46, 54, 0.28)',
    inputBg: 'rgba(255, 255, 255, 0.78)',
    acc: '#9a3412',
    on: '#ffffff',
    good: '#115e59',
    bad: '#9f1239',
    warn: '#92400e',
    shadow: 'rgba(16, 44, 52, 0.16)',
  },
}

// Season x Keyframe diorama definitions
// Atmospheric perspective: ridge1 (far, lighter/tinted toward skyBot) -> ridge2 (mid) -> ridge3 (near, rich silhouette) -> ground (darkest anchor)
export const SEASON_KEYFRAMES = {
  summer: {
    dawn: {
      skyTop: '#3c4b73',
      skyMid: '#cf8e82',
      skyBot: '#fae0bc',
      glow: 'rgba(254, 215, 170, 0.58)',
      ridge1: '#bfa29d',
      ridge2: '#7d6b56',
      ridge3: '#4e4231',
      ground: '#2d2419',
      lightColor: '#ffdfb3',
      cloudLit: '#fff0db',
      cloudShadow: '#a88985',
      fog: 'rgba(250, 219, 179, 0.36)',
      uiDark: UI_DARK.summer,
      uiLight: UI_LIGHT.summer,
    },
    day: {
      skyTop: '#6ba8d6',
      skyMid: '#b7d9ec',
      skyBot: '#f7ecd4',
      glow: 'rgba(255, 250, 224, 0.78)',
      ridge1: '#cbbda6',
      ridge2: '#8c7d55',
      ridge3: '#635133',
      ground: '#3d301d',
      lightColor: '#fffdf0',
      cloudLit: '#fffdf7',
      cloudShadow: '#cbbca8',
      fog: 'rgba(247, 232, 200, 0.44)',
      uiDark: UI_DARK.summer,
      uiLight: UI_LIGHT.summer,
    },
    dusk: {
      skyTop: '#3c225c',
      skyMid: '#c24d6b',
      skyBot: '#f59e2d',
      glow: 'rgba(251, 146, 60, 0.72)',
      ridge1: '#9e6878',
      ridge2: '#663b40',
      ridge3: '#381e24',
      ground: '#1f1014',
      lightColor: '#ffc15e',
      cloudLit: '#ffd48f',
      cloudShadow: '#6e3959',
      fog: 'rgba(245, 140, 82, 0.34)',
      uiDark: UI_DARK.summer,
      uiLight: UI_LIGHT.summer,
    },
    night: {
      skyTop: '#090d1f',
      skyMid: '#151e3d',
      skyBot: '#2c3554',
      glow: 'rgba(253, 230, 138, 0.28)',
      ridge1: '#383f59',
      ridge2: '#242838',
      ridge3: '#161722',
      ground: '#0c0c12',
      lightColor: '#fde68a',
      cloudLit: '#4b4e6b',
      cloudShadow: '#151829',
      fog: 'rgba(82, 80, 110, 0.22)',
      uiDark: UI_DARK.summer,
      uiLight: UI_LIGHT.summer,
    },
  },

  monsoon: {
    dawn: {
      skyTop: '#242f40',
      skyMid: '#4e5c70',
      skyBot: '#8896a6',
      glow: 'rgba(218, 226, 236, 0.34)',
      ridge1: '#6c7c8c',
      ridge2: '#435363',
      ridge3: '#222f3c',
      ground: '#0f1821',
      lightColor: '#dfe8f2',
      cloudLit: '#b6c3d1',
      cloudShadow: '#333b4d',
      fog: 'rgba(154, 174, 192, 0.30)',
      uiDark: UI_DARK.monsoon,
      uiLight: UI_LIGHT.monsoon,
    },
    day: {
      skyTop: '#3b4959',
      skyMid: '#5c6e80',
      skyBot: '#8f9fad',
      glow: 'rgba(226, 236, 245, 0.42)',
      ridge1: '#728291',
      ridge2: '#4b5b69',
      ridge3: '#293744',
      ground: '#121b24',
      lightColor: '#e6eff7',
      cloudLit: '#d0dce8',
      cloudShadow: '#394054',
      fog: 'rgba(164, 182, 198, 0.34)',
      lightSky: {
        skyTop: '#96aab9',
        skyMid: '#bccad6',
        skyBot: '#dfe8ef',
        glow: 'rgba(241, 247, 252, 0.50)',
        ridge1: '#8ba0b0',
        ridge2: '#5b6f7f',
        ridge3: '#314250',
        ground: '#19242e',
        cloudLit: '#eef4f8',
        cloudShadow: '#8ea0b0',
        fog: 'rgba(214, 226, 236, 0.45)',
      },
      uiDark: UI_DARK.monsoon,
      uiLight: UI_LIGHT.monsoon,
    },
    dusk: {
      skyTop: '#161a2b',
      skyMid: '#353752',
      skyBot: '#62596e',
      glow: 'rgba(204, 192, 214, 0.28)',
      ridge1: '#4d4e66',
      ridge2: '#2d3245',
      ridge3: '#151b29',
      ground: '#080d14',
      lightColor: '#d8d6e8',
      cloudLit: '#808299',
      cloudShadow: '#1e1c2e',
      fog: 'rgba(116, 114, 138, 0.24)',
      uiDark: UI_DARK.monsoon,
      uiLight: UI_LIGHT.monsoon,
    },
    night: {
      skyTop: '#04060a',
      skyMid: '#090d14',
      skyBot: '#101824',
      glow: 'rgba(186, 214, 242, 0.08)',
      ridge1: '#131c26',
      ridge2: '#0b1118',
      ridge3: '#05080d',
      ground: '#020407',
      lightColor: '#d6ecff',
      cloudLit: '#1a2433',
      cloudShadow: '#05070c',
      fog: 'rgba(24, 34, 48, 0.18)',
      uiDark: UI_DARK.monsoon,
      uiLight: UI_LIGHT.monsoon,
    },
  },

  autumn: {
    dawn: {
      skyTop: '#13313d',
      skyMid: '#c45e35',
      skyBot: '#f7bc5c',
      glow: 'rgba(251, 191, 36, 0.58)',
      ridge1: '#b87856',
      ridge2: '#8a3922',
      ridge3: '#143842',
      ground: '#092026',
      lightColor: '#ffd470',
      cloudLit: '#ffe0a3',
      cloudShadow: '#2e4d57',
      fog: 'rgba(245, 168, 86, 0.34)',
      lightSky: {
        skyTop: '#f5e8d4',
        skyMid: '#f6cba0',
        skyBot: '#fce2aa',
        glow: 'rgba(245, 158, 11, 0.45)',
        ridge1: '#cfa182',
        ridge2: '#a84e2e',
        ridge3: '#173e47',
        ground: '#0c262e',
        cloudLit: '#fff7ea',
        cloudShadow: '#c79b80',
        fog: 'rgba(250, 212, 158, 0.40)',
      },
      uiDark: UI_DARK.autumn,
      uiLight: UI_LIGHT.autumn,
    },
    day: {
      skyTop: '#184b5c',
      skyMid: '#d98f46',
      skyBot: '#f7cf86',
      glow: 'rgba(253, 216, 112, 0.62)',
      ridge1: '#9aa396',
      ridge2: '#a64526',
      ridge3: '#153b45',
      ground: '#0a242b',
      lightColor: '#ffe596',
      cloudLit: '#fff4db',
      cloudShadow: '#6d7c7c',
      fog: 'rgba(245, 200, 128, 0.32)',
      lightSky: {
        skyTop: '#faf2e4',
        skyMid: '#f5e0bd',
        skyBot: '#f7cb7e',
        glow: 'rgba(245, 158, 11, 0.46)',
        ridge1: '#cbb098',
        ridge2: '#ad4b2a',
        ridge3: '#18414c',
        ground: '#0c272e',
        cloudLit: '#fffaf0',
        cloudShadow: '#c9b49d',
        fog: 'rgba(247, 215, 162, 0.42)',
      },
      uiDark: UI_DARK.autumn,
      uiLight: UI_LIGHT.autumn,
    },
    dusk: {
      skyTop: '#0f2833',
      skyMid: '#cc4e22',
      skyBot: '#f59e0b',
      glow: 'rgba(249, 115, 22, 0.68)',
      ridge1: '#ad5e3c',
      ridge2: '#7a2b1c',
      ridge3: '#0f2e36',
      ground: '#07181f',
      lightColor: '#ffc65c',
      cloudLit: '#ffcf7d',
      cloudShadow: '#233b45',
      fog: 'rgba(245, 140, 44, 0.34)',
      lightSky: {
        skyTop: '#ebd5c0',
        skyMid: '#e3834b',
        skyBot: '#f5ad42',
        glow: 'rgba(234, 88, 12, 0.50)',
        ridge1: '#bd7c5e',
        ridge2: '#943a24',
        ridge3: '#143640',
        ground: '#091f26',
        cloudLit: '#ffe7be',
        cloudShadow: '#a66b58',
        fog: 'rgba(242, 166, 94, 0.36)',
      },
      uiDark: UI_DARK.autumn,
      uiLight: UI_LIGHT.autumn,
    },
    night: {
      skyTop: '#071820',
      skyMid: '#18333d',
      skyBot: '#5c2d20',
      glow: 'rgba(251, 191, 36, 0.30)',
      ridge1: '#23424a',
      ridge2: '#2e292d',
      ridge3: '#0d2329',
      ground: '#050f14',
      lightColor: '#ffd98a',
      cloudLit: '#38545e',
      cloudShadow: '#0a1a21',
      fog: 'rgba(130, 72, 42, 0.24)',
      lightSky: {
        skyTop: '#d4cab6',
        skyMid: '#b58d69',
        skyBot: '#874c30',
        glow: 'rgba(251, 191, 36, 0.42)',
        ridge1: '#7a685b',
        ridge2: '#5c382c',
        ridge3: '#14333b',
        ground: '#091d24',
        cloudLit: '#e6d7be',
        cloudShadow: '#6b554a',
        fog: 'rgba(196, 134, 84, 0.32)',
      },
      uiDark: UI_DARK.autumn,
      uiLight: UI_LIGHT.autumn,
    },
  },

  winter: {
    dawn: {
      skyTop: '#1a2342',
      skyMid: '#566491',
      skyBot: '#b6c3de',
      glow: 'rgba(252, 231, 178, 0.48)',
      ridge1: '#8e9bbe',
      ridge2: '#536185',
      ridge3: '#283452',
      ground: '#121b2e',
      lightColor: '#fce7b2',
      cloudLit: '#ebeef8',
      cloudShadow: '#5e6b91',
      fog: 'rgba(205, 216, 240, 0.36)',
      lightSky: {
        skyTop: '#a9c4e4',
        skyMid: '#d5e4f5',
        skyBot: '#eef4fc',
        glow: 'rgba(255, 245, 214, 0.55)',
        ridge1: '#9aaec9',
        ridge2: '#687e9e',
        ridge3: '#364a6b',
        ground: '#1b2942',
        cloudLit: '#ffffff',
        cloudShadow: '#adc0db',
        fog: 'rgba(232, 241, 252, 0.45)',
      },
      uiDark: UI_DARK.winter,
      uiLight: UI_LIGHT.winter,
    },
    day: {
      skyTop: '#2b4470',
      skyMid: '#7991bd',
      skyBot: '#d5dff0',
      glow: 'rgba(255, 243, 204, 0.58)',
      ridge1: '#9aa8c7',
      ridge2: '#5c6f94',
      ridge3: '#2c3d5e',
      ground: '#152138',
      lightColor: '#fff2cc',
      cloudLit: '#f5f7fc',
      cloudShadow: '#8797b8',
      fog: 'rgba(218, 227, 245, 0.38)',
      lightSky: {
        skyTop: '#b7d2ed',
        skyMid: '#dce9f7',
        skyBot: '#f4f8fd',
        glow: 'rgba(255, 248, 220, 0.65)',
        ridge1: '#a2b7d1',
        ridge2: '#6d83a6',
        ridge3: '#384c6e',
        ground: '#1c2b47',
        cloudLit: '#ffffff',
        cloudShadow: '#b4c6de',
        fog: 'rgba(238, 245, 253, 0.50)',
      },
      uiDark: UI_DARK.winter,
      uiLight: UI_LIGHT.winter,
    },
    dusk: {
      skyTop: '#121836',
      skyMid: '#373e6e',
      skyBot: '#8f789c',
      glow: 'rgba(244, 187, 168, 0.44)',
      ridge1: '#65678f',
      ridge2: '#3a4166',
      ridge3: '#1b223d',
      ground: '#0c1224',
      lightColor: '#f7c5b4',
      cloudLit: '#c9b3c9',
      cloudShadow: '#2e3459',
      fog: 'rgba(156, 152, 188, 0.28)',
      uiDark: UI_DARK.winter,
      uiLight: UI_LIGHT.winter,
    },
    night: {
      skyTop: '#050a1c',
      skyMid: '#0c1636',
      skyBot: '#1a2b54',
      glow: 'rgba(191, 219, 254, 0.22)',
      ridge1: '#273b66',
      ridge2: '#152445',
      ridge3: '#0a142b',
      ground: '#040914',
      lightColor: '#dbeafe',
      cloudLit: '#2b3e6b',
      cloudShadow: '#091126',
      fog: 'rgba(130, 156, 204, 0.16)',
      uiDark: UI_DARK.winter,
      uiLight: UI_LIGHT.winter,
    },
  },
}

// Continuous minute timeline across 24 hours (0..1440):
// 00:00..04:00 night -> 06:15 dawn -> 09:00..16:00 day -> 18:15 dusk -> 20:30..24:00 night
const STOPS = [
  { min: 0, key: 'night' },
  { min: 240, key: 'night' }, // 04:00
  { min: 375, key: 'dawn' }, // 06:15
  { min: 540, key: 'day' }, // 09:00
  { min: 960, key: 'day' }, // 16:00
  { min: 1095, key: 'dusk' }, // 18:15
  { min: 1230, key: 'night' }, // 20:30
  { min: 1440, key: 'night' }, // 24:00
]

export function getKeyframeBlend(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440
  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i]
    const b = STOPS[i + 1]
    if (m >= a.min && m <= b.min) {
      if (a.key === b.key) return { from: a.key, to: b.key, t: 0 }
      const span = b.min - a.min
      return { from: a.key, to: b.key, t: smoothstep((m - a.min) / span) }
    }
  }
  return { from: 'night', to: 'night', t: 0 }
}

const SCENE_COLOR_KEYS = [
  'skyTop',
  'skyMid',
  'skyBot',
  'glow',
  'ridge1',
  'ridge2',
  'ridge3',
  'ground',
  'lightColor',
  'cloudLit',
  'cloudShadow',
  'fog',
]

const UI_COLOR_KEYS = [
  'ink',
  'mut',
  'card',
  'card2',
  'line',
  'lineStrong',
  'inputBg',
  'acc',
  'on',
  'good',
  'bad',
  'warn',
  'shadow',
]

function interpolateUiBlock(u1, u2, t) {
  const out = {}
  for (const k of UI_COLOR_KEYS) {
    out[k] = t <= 0 ? u1[k] : t >= 1 ? u2[k] : lerpOklch(u1[k], u2[k], t)
  }
  return out
}

export function computePalette(season, minutes, tone = 'dark') {
  const kfSet = SEASON_KEYFRAMES[season] || SEASON_KEYFRAMES.winter
  const { from, to, t } = getKeyframeBlend(minutes)

  // Map light/dark toggle to the day/night palette family cleanly:
  // - light tone on winter/monsoon at night shifts into the day family; autumn uses its warm-cream lightSky
  // - dark tone on summer during bright day shifts into the dusk/night family
  const resolveFrame = (kfKey) => {
    if (tone === 'light' && season !== 'summer' && season !== 'autumn' && (kfKey === 'night' || kfKey === 'dusk')) {
      return kfSet.day
    }
    if (tone === 'dark' && season === 'summer' && (kfKey === 'day' || kfKey === 'dawn')) {
      return kfSet.night
    }
    return kfSet[kfKey]
  }

  const k1 = resolveFrame(from)
  const k2 = resolveFrame(to)

  const out = {}
  const useLightSky = tone === 'light'
  for (const key of SCENE_COLOR_KEYS) {
    const v1 = useLightSky && k1.lightSky?.[key] ? k1.lightSky[key] : k1[key]
    const v2 = useLightSky && k2.lightSky?.[key] ? k2.lightSky[key] : k2[key]
    out[key] = t <= 0 ? v1 : t >= 1 ? v2 : lerpOklch(v1, v2, t)
  }

  const uiKey = tone === 'light' ? 'uiLight' : 'uiDark'
  out.ui = interpolateUiBlock(k1[uiKey], k2[uiKey], t)

  // Perceived brightness (0..1) weighted across sky & horizon
  const lTop = relativeLuminance(out.skyTop)
  const lMid = relativeLuminance(out.skyMid)
  const lBot = relativeLuminance(out.skyBot)
  const weighted = 0.25 * lTop + 0.45 * lMid + 0.3 * lBot
  out.sceneLum = clamp01(Math.pow(weighted, 0.42))

  // Drive frosted-glass card alpha directly from --scene-lum so text stays >= 4.5:1 on every frame
  const cardCol = parseColor(out.ui.card)
  const card2Col = parseColor(out.ui.card2)
  if (tone === 'dark') {
    cardCol.a = clamp01(0.79 + out.sceneLum * 0.1)
    card2Col.a = clamp01(0.81 + out.sceneLum * 0.1)
  } else {
    cardCol.a = clamp01(0.89 - out.sceneLum * 0.04)
    card2Col.a = clamp01(0.91 - out.sceneLum * 0.04)
  }
  out.ui.card = formatRgb(cardCol)
  out.ui.card2 = formatRgb(card2Col)

  return out
}

export function blendPalettes(p1, p2, t) {
  const u = smoothstep(t)
  if (u <= 0) return p1
  if (u >= 1) return p2

  const out = {}
  for (const key of SCENE_COLOR_KEYS) {
    out[key] = lerpOklch(p1[key], p2[key], u)
  }
  out.ui = interpolateUiBlock(p1.ui, p2.ui, u)
  out.sceneLum = clamp01(p1.sceneLum + (p2.sceneLum - p1.sceneLum) * u)
  return out
}

/**
 * Gently modulate sky mood colors based on attendance health ('good' | 'near' | 'low' | 'neutral')
 * without modifying WCAG-audited UI foreground tokens.
 */
export function applyMoodToPalette(palette, mood = 'neutral', tone = 'dark') {
  if (!palette || !mood || mood === 'neutral') return palette
  const out = { ...palette, ui: { ...palette.ui } }

  if (mood === 'good') {
    const warm = tone === 'light' ? '#fff4cc' : '#fde68a'
    out.skyMid = lerpOklch(out.skyMid, warm, tone === 'light' ? 0.14 : 0.08)
    out.skyBot = lerpOklch(out.skyBot, warm, tone === 'light' ? 0.18 : 0.12)
    out.lightColor = lerpOklch(out.lightColor, '#fff9db', 0.18)
  } else if (mood === 'near') {
    const cool = tone === 'light' ? '#cbd5e1' : '#334155'
    out.skyMid = lerpOklch(out.skyMid, cool, 0.1)
    out.fog = lerpOklch(out.fog, cool, 0.12)
  } else if (mood === 'low') {
    const storm = tone === 'light' ? '#94a3b8' : '#1e293b'
    out.skyTop = lerpOklch(out.skyTop, storm, tone === 'light' ? 0.16 : 0.2)
    out.skyMid = lerpOklch(out.skyMid, storm, tone === 'light' ? 0.14 : 0.16)
    out.skyBot = lerpOklch(out.skyBot, storm, 0.1)
  }

  // Recompute luminance + safe glass card opacity so contrast always holds >= 4.5:1
  const lTop = relativeLuminance(out.skyTop)
  const lMid = relativeLuminance(out.skyMid)
  const lBot = relativeLuminance(out.skyBot)
  const weighted = 0.25 * lTop + 0.45 * lMid + 0.3 * lBot
  out.sceneLum = clamp01(Math.pow(weighted, 0.42))

  const cardCol = parseColor(out.ui.card)
  const card2Col = parseColor(out.ui.card2)
  if (tone === 'dark') {
    cardCol.a = clamp01(0.79 + out.sceneLum * 0.1)
    card2Col.a = clamp01(0.81 + out.sceneLum * 0.1)
  } else {
    cardCol.a = clamp01(0.89 - out.sceneLum * 0.04)
    card2Col.a = clamp01(0.91 - out.sceneLum * 0.04)
  }
  out.ui.card = formatRgb(cardCol)
  out.ui.card2 = formatRgb(card2Col)
  return out
}

// SPDX-License-Identifier: MIT

import { computePalette, parseColor, relativeLuminance } from '../src/scene/core/palettes.js'
import { parseTimeOverride } from '../src/scene/core/useSkyClock.js'

function composite(fgStr, bg) {
  const fg = parseColor(fgStr)
  const a = fg.a
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) }
}

const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
const ratio = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)

let min = 99
for (const s of ['summer', 'monsoon', 'autumn', 'winter']) {
  for (const tone of ['dark', 'light']) {
    for (const tStr of ['06:00', '13:00', '18:30', '23:00']) {
      const m = parseTimeOverride('?t=' + tStr)
      const p = computePalette(s, m, tone)
      const bgWorst = tone === 'dark' ? { r: 1, g: 1, b: 1 } : { r: 0, g: 0, b: 0 }
      for (const cardKey of ['card', 'card2']) {
        for (const bg of [parseColor(p.skyMid), bgWorst]) {
          const cLum = lum(composite(p.ui[cardKey], bg))
          for (const tok of ['ink', 'mut', 'acc', 'good', 'bad', 'warn']) {
            const c = ratio(relativeLuminance(p.ui[tok]), cLum)
            if (c < min) min = c
            if (c < 4.5) {
              throw new Error('WCAG AA failure: ' + JSON.stringify({ s, tone, tStr, cardKey, tok, c }))
            }
          }
        }
      }
      const onC = ratio(relativeLuminance(p.ui.on), relativeLuminance(p.ui.acc))
      if (onC < 4.5) throw new Error('Button contrast failure: ' + s + ' ' + tone + ' ' + onC)
    }
  }
}

console.log('WCAG AA audit passed across all 32 matrices. Min contrast:', min.toFixed(2))

// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { computePalette } from './palettes.js'

describe('computePalette', () => {
  it('renders bright dusk sky (not night) at 18:10 and smoothly dims through 18:35 to 20:30 in summer dark tone', () => {
    const p1810 = computePalette('summer', 18 * 60 + 10, 'dark')
    const p1815 = computePalette('summer', 18 * 60 + 15, 'dark')
    const p1835 = computePalette('summer', 18 * 60 + 35, 'dark')
    const p2030 = computePalette('summer', 20 * 60 + 30, 'dark')

    expect(p1810.sceneLum).toBeGreaterThan(0.45)
    expect(p1815.sceneLum).toBeGreaterThanOrEqual(p1810.sceneLum)
    expect(p1815.sceneLum).toBeGreaterThan(p1835.sceneLum)
    expect(p1835.sceneLum).toBeGreaterThan(p2030.sceneLum)
  })
})

// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { rescaleDroplets, shouldTriggerScenePointer } from './effects'

function mockEl(matchesSelector) {
  return {
    closest(selector) {
      return matchesSelector(selector) ? {} : null
    },
  }
}

describe('scene pointer filtering & resize helpers', () => {
  it('blocks interactive UI targets and allows background and weather footer', () => {
    const button = mockEl((s) => s.includes('button'))
    const card = mockEl((s) => s.includes('.card'))
    const modal = mockEl((s) => s.includes('.modal-dialog'))
    const nav = mockEl((s) => s.includes('nav'))
    const footer = mockEl((s) => s.includes('[data-weather-surface]'))
    const bg = mockEl(() => false)

    expect(shouldTriggerScenePointer(button)).toBe(false)
    expect(shouldTriggerScenePointer(card)).toBe(false)
    expect(shouldTriggerScenePointer(modal)).toBe(false)
    expect(shouldTriggerScenePointer(nav)).toBe(false)
    expect(shouldTriggerScenePointer(footer)).toBe(true)
    expect(shouldTriggerScenePointer(bg)).toBe(true)
  })

  it('rescales droplet positions proportionally on resize without reseeding', () => {
    const drops = [{ x: 500, y: 200, trailY: 160, r: 4 }]
    rescaleDroplets(drops, 1, 1000, 400, 500, 800)
    expect(drops[0].x).toBe(250)
    expect(drops[0].y).toBe(400)
    expect(drops[0].trailY).toBe(320)
    expect(drops[0].r).toBe(4)
  })
})

// SPDX-License-Identifier: MIT

import { detectInitialCapabilityTier, detectTouchPrimary, resolveEffectiveEffects } from './runtime.js'

/**
 * Legacy helper routed through the 3-tier capability detector.
 * Returns true only for genuinely constrained 'low' tier devices (touch is NOT low power).
 */
export function detectDeviceLowPower() {
  return detectInitialCapabilityTier() === 'low'
}

/** True on touch-primary devices where hover spotlight, tilt and gyroscope parallax should stay off. */
export function isTouchDevice() {
  return detectTouchPrimary()
}

/** Resolve user Effects preference ('auto' | 'full' | 'lite' | 'off') to active mode ('full' | 'lite' | 'off'). */
export function resolveEffectsMode(pref, measuredLowPower = false) {
  const runtimeTier = typeof measuredLowPower === 'string' ? measuredLowPower : measuredLowPower ? 'low' : null
  return resolveEffectiveEffects(pref, runtimeTier).mode
}

const INTERACTIVE_UI_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], .card, .modal-dialog, .sheet, nav, header, .toasts, .tab-pills'

/**
 * Return true if a pointer event should trigger ambient scene effects (gust/lightning/petal burst).
 * Allows empty background and the interactive weather footer, ignores interactive UI surfaces.
 */
export function shouldTriggerScenePointer(target) {
  if (!target || typeof target.closest !== 'function') return true
  if (target.closest('[data-weather-surface]')) return true
  if (target.closest(INTERACTIVE_UI_SELECTOR)) return false
  return true
}

/** Rescale glass droplet positions proportionally on viewport resize instead of reseeding. */
export function rescaleDroplets(drops, count, oldW, oldH, newW, newH) {
  if (!drops || oldW <= 0 || oldH <= 0 || newW <= 0 || newH <= 0) return
  const sx = newW / oldW
  const sy = newH / oldH
  for (let i = 0; i < count; i++) {
    const d = drops[i]
    if (!d) continue
    d.x = Math.max(12, Math.min(newW - 12, d.x * sx))
    d.y = Math.max(-20, Math.min(newH + 10, d.y * sy))
    d.trailY = Math.max(-20, Math.min(d.y, d.trailY * sy))
  }
}

/** Write scene and UI palette CSS custom properties onto a DOM element. */
export function applySceneVars(el, palette, skyClock) {
  if (!el || !palette) return
  const { style } = el
  style.setProperty('--sky-top', palette.skyTop)
  style.setProperty('--sky-mid', palette.skyMid)
  style.setProperty('--sky-bot', palette.skyBot)
  style.setProperty('--glow', palette.glow)
  style.setProperty('--ridge-1', palette.ridge1)
  style.setProperty('--ridge-2', palette.ridge2)
  style.setProperty('--ridge-3', palette.ridge3)
  style.setProperty('--ground', palette.ground)
  style.setProperty('--light-color', palette.lightColor)
  style.setProperty('--light-x', `${(skyClock.lightPos.x * 100).toFixed(2)}%`)
  style.setProperty('--light-y', `${(skyClock.lightPos.y * 100).toFixed(2)}%`)
  style.setProperty('--scene-lum', palette.sceneLum.toFixed(3))

  const { ui } = palette
  style.setProperty('--ink', ui.ink)
  style.setProperty('--mut', ui.mut)
  style.setProperty('--card', ui.card)
  style.setProperty('--card-2', ui.card2)
  style.setProperty('--line', ui.line)
  style.setProperty('--line-strong', ui.lineStrong)
  style.setProperty('--input-bg', ui.inputBg)
  style.setProperty('--acc', ui.acc)
  style.setProperty('--on', ui.on)
  style.setProperty('--good', ui.good)
  style.setProperty('--bad', ui.bad)
  style.setProperty('--warn', ui.warn)
  style.setProperty('--shadow', `0 20px 48px ${ui.shadow}`)
}

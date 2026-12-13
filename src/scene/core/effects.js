// SPDX-License-Identifier: MIT

/** Detect constrained or touch-first devices for automatic Lite visual effects. */
export function detectDeviceLowPower() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true
  if ((navigator.hardwareConcurrency || 8) <= 4) return true
  if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4) return true
  if (window.matchMedia?.('(pointer: coarse)').matches) return true
  return false
}

/** True on touch-primary devices where hover spotlight, tilt and gyroscope parallax should stay off. */
export function isTouchDevice() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(pointer: coarse)').matches) return true
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.matchMedia?.('(hover: none)').matches)
    return true
  return false
}

/** Resolve user Effects preference ('auto' | 'full' | 'lite' | 'off') to active mode ('full' | 'lite' | 'off'). */
export function resolveEffectsMode(pref, measuredLowPower = false) {
  if (pref === 'off' || pref === 'lite' || pref === 'full') return pref
  return measuredLowPower || detectDeviceLowPower() ? 'lite' : 'full'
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

// SPDX-License-Identifier: MIT

import { useSceneRuntime } from '../core/SceneRuntimeContext'

// Multi-stop atmospheric sky gradient with stacked opacity crossfade
// (replaces expensive inheriting @property color transitions),
// single-source directional glow, tier-gated summer horizon heat shimmer,
// and subtle film grain.

function gradientStyleFor(p) {
  if (!p) return undefined
  return {
    background: `radial-gradient(860px 520px at var(--light-x, 52%) var(--light-y, 18%), ${p.glow}, transparent 64%), linear-gradient(180deg, ${p.skyTop} 0%, ${p.skyMid} 48%, ${p.skyBot} 82%, ${p.ground} 100%)`,
  }
}

export default function SkyGradient({ season, skyClock, palette, prevPalette = null, incomingOpacity = 1 }) {
  const { tierConfig, reducedMotion } = useSceneRuntime()
  const { sunPos } = skyClock

  const sunGlowOpacity = sunPos.visible ? Math.max(0.16, Math.min(0.88, (sunPos.altitude + 0.15) * 0.9)) : 0.16
  const showHeatShimmer =
    season === 'summer' && tierConfig.heatShimmer && !reducedMotion && sunPos.visible && sunPos.altitude > 0.18

  return (
    <div className="sky-gradient-layer">
      {prevPalette && (
        <div
          className="sky-base sky-base-prev"
          style={{ ...gradientStyleFor(prevPalette), opacity: +(1 - incomingOpacity).toFixed(3) }}
        />
      )}
      <div
        className="sky-base sky-base-curr"
        style={{
          ...gradientStyleFor(palette),
          opacity: prevPalette ? +incomingOpacity.toFixed(3) : 1,
        }}
      />
      <div
        className="sky-scatter"
        style={{
          opacity: sunGlowOpacity,
          background: `radial-gradient(62vw 58vh at var(--light-x, 50%) var(--light-y, 20%), ${palette.lightColor}33 0%, ${palette.glow} 34%, transparent 72%)`,
        }}
      />
      <div
        className="sky-horizon-haze"
        style={{
          background: `linear-gradient(180deg, transparent 42%, ${palette.fog} 78%, transparent 100%)`,
        }}
      />

      {showHeatShimmer && (
        <svg className="horizon-shimmer" viewBox="0 0 1200 140" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <filter id="summer-heat-shimmer" x="-5%" y="-10%" width="110%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency="0.014 0.12" numOctaves="1" seed="5" result="turb" />
              <feDisplacementMap in="SourceGraphic" in2="turb" scale="2.8" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <linearGradient id="heat-band-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.skyBot} stopOpacity="0" />
              <stop offset="50%" stopColor={palette.lightColor} stopOpacity="0.34" />
              <stop offset="100%" stopColor={palette.ridge1} stopOpacity="0" />
            </linearGradient>
          </defs>
          <g filter="url(#summer-heat-shimmer)">
            <rect
              className="shimmer-strip fx-loop"
              x="-60"
              y="24"
              width="1320"
              height="92"
              fill="url(#heat-band-grad)"
            />
          </g>
        </svg>
      )}

      <div className="grain" />
    </div>
  )
}

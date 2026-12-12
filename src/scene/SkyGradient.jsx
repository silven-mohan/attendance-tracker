import { useEffect, useState } from 'react'

// Multi-stop atmospheric sky gradient, single-source directional glow,
// gentle summer daytime horizon heat-shimmer (disabled on low-power / reduced-motion),
// and subtle film grain.

const isLowCore = () => typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4

export default function SkyGradient({ season, skyClock, palette }) {
  const { sunPos } = skyClock
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return undefined
    const onChange = (e) => setReducedMotion(e.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  const lowPower = isLowCore()
  const sunGlowOpacity = sunPos.visible ? Math.max(0.16, Math.min(0.88, (sunPos.altitude + 0.15) * 0.9)) : 0.16

  // Tiny-amplitude heat-shimmer on the summer horizon band during hot daytime; disabled on low-power
  const showHeatShimmer =
    season === 'summer' &&
    !lowPower &&
    !reducedMotion &&
    sunPos.visible &&
    sunPos.altitude > 0.18

  return (
    <div className="sky-gradient-layer">
      <div className="sky-base" />
      <div
        className="sky-scatter"
        style={{
          opacity: sunGlowOpacity,
          background: `radial-gradient(62vw 58vh at var(--light-x, 50%) var(--light-y, 20%), ${palette.lightColor}33 0%, var(--glow) 34%, transparent 72%)`,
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
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.014 0.12"
                numOctaves="1"
                seed="5"
                result="turb"
              />
              <feDisplacementMap in="SourceGraphic" in2="turb" scale="2.8" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <linearGradient id="heat-band-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.skyBot} stopOpacity="0" />
              <stop offset="50%" stopColor={palette.lightColor} stopOpacity="0.34" />
              <stop offset="100%" stopColor={palette.ridge1} stopOpacity="0" />
            </linearGradient>
          </defs>
          <g filter="url(#summer-heat-shimmer)">
            <rect className="shimmer-strip" x="-60" y="24" width="1320" height="92" fill="url(#heat-band-grad)" />
          </g>
        </svg>
      )}

      <div className="grain" />
    </div>
  )
}

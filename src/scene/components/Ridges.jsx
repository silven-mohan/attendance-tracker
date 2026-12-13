import { useMemo } from 'react'
import { generateSeasonRidges } from '../core/ridges'

export default function Ridges({ season, skyClock, palette, opacity = 1, layerId = 'curr' }) {
  const geo = useMemo(() => generateSeasonRidges(season), [season])
  const { lightPos, sunPos, starAlpha } = skyClock

  // Light-biased gradient direction matching the single sky light source
  const gx1 = `${Math.round(25 + lightPos.x * 50)}%`
  const gx2 = `${Math.round(65 - lightPos.x * 30)}%`
  const cabinLit = season === 'winter' && starAlpha > 0.25

  // Long directional tree shadows cast by neem/mango orchard at summer dusk & dawn
  const shadowStrength =
    season === 'summer' && sunPos.visible && sunPos.altitude < 0.42
      ? Math.max(0, Math.min(0.55, (0.42 - sunPos.altitude) * 1.15))
      : 0
  const shadowSkew = Math.max(-72, Math.min(72, (0.5 - sunPos.x) * 145))
  const shadowScaleY = 0.42 + (1 - Math.max(0, sunPos.altitude)) * 0.48

  const ids = {
    r1: `ridge1-${season}-${layerId}`,
    r2: `ridge2-${season}-${layerId}`,
    r3: `ridge3-${season}-${layerId}`,
    gnd: `ground-${season}-${layerId}`,
  }

  return (
    <div className="ridges-layer" style={{ opacity }}>
      <svg
        className="horizon"
        viewBox={geo.viewBox}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={ids.r1} x1={gx1} y1="0%" x2={gx2} y2="100%">
            <stop offset="0%" stopColor={palette.ridge1} stopOpacity="0.92" />
            <stop offset="100%" stopColor={palette.ridge2} stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id={ids.r2} x1={gx1} y1="0%" x2={gx2} y2="100%">
            <stop offset="0%" stopColor={palette.ridge2} stopOpacity="0.96" />
            <stop offset="100%" stopColor={palette.ridge3} stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id={ids.r3} x1={gx1} y1="0%" x2={gx2} y2="100%">
            <stop offset="0%" stopColor={palette.ridge3} stopOpacity="0.98" />
            <stop offset="100%" stopColor={palette.ground} stopOpacity="1" />
          </linearGradient>
          <linearGradient id={ids.gnd} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={palette.ridge3} stopOpacity="0.95" />
            <stop offset="45%" stopColor={palette.ground} stopOpacity="1" />
            <stop offset="100%" stopColor={palette.ground} stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Layer 1: Far atmospheric ridge / hazy distant hills */}
        <g className="para-far">
          <path d={geo.layers[0].d} fill={`url(#${ids.r1})`} />
          <path
            d={geo.layers[0].rim}
            fill="none"
            stroke={palette.lightColor}
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />
          {geo.snowCaps && (
            <path d={geo.snowCaps} fill={palette.lightColor} fillOpacity="0.46" />
          )}
        </g>

        {/* Layer 2: Midground ridge */}
        <g className="para-mid">
          <path d={geo.layers[1].d} fill={`url(#${ids.r2})`} />
          <path
            d={geo.layers[1].rim}
            fill="none"
            stroke={palette.lightColor}
            strokeOpacity="0.16"
            strokeWidth="1.3"
          />
        </g>

        {/* Layer 3: Near silhouette ridge + seasonal flora / neem & mango orchard */}
        <g className="para-near">
          <path d={geo.layers[2].d} fill={`url(#${ids.r3})`} />
          <path
            d={geo.layers[2].rim}
            fill="none"
            stroke={palette.lightColor}
            strokeOpacity="0.12"
            strokeWidth="1.4"
          />

          {/* Long directional tree shadows cast at summer dusk & dawn */}
          {geo.orchardTrees.length > 0 && shadowStrength > 0.02 && (
            <g fill={palette.ground} fillOpacity={shadowStrength.toFixed(3)}>
              {geo.orchardTrees.map((t, idx) => (
                <g
                  key={`sh-${idx}`}
                  transform={`translate(${t.baseX}, ${t.baseY}) skewX(${shadowSkew.toFixed(1)}) scale(1, -${shadowScaleY.toFixed(2)}) translate(${-t.baseX}, ${-t.baseY})`}
                >
                  <path d={t.canopyD} />
                </g>
              ))}
            </g>
          )}

          {/* Neem & mango orchard line */}
          {geo.orchardTrees.length > 0 && (
            <g>
              {geo.orchardTrees.map((t, idx) => (
                <g key={`tr-${idx}`}>
                  <path d={t.trunkD} fill={palette.ground} fillOpacity="0.96" />
                  <path d={t.canopyD} fill={palette.ridge3} fillOpacity="0.96" />
                  <path
                    d={t.canopyD}
                    fill="none"
                    stroke={palette.lightColor}
                    strokeOpacity="0.14"
                    strokeWidth="1"
                  />
                </g>
              ))}
            </g>
          )}

          {/* Autumn banyan (with aerial prop roots) & peepal silhouettes in deep teal */}
          {geo.autumnTrees?.banyans?.length > 0 && (
            <g>
              {geo.autumnTrees.banyans.map((b, idx) => (
                <g key={`ban-${idx}`}>
                  <path d={b.trunkD} fill={palette.ground} fillOpacity="0.96" />
                  {b.roots.map((r, rIdx) => (
                    <line
                      key={rIdx}
                      x1={r.x1}
                      y1={r.y1}
                      x2={r.x2}
                      y2={r.y2}
                      stroke={palette.ground}
                      strokeOpacity="0.88"
                      strokeWidth="1.4"
                    />
                  ))}
                  <path d={b.canopyD} fill={palette.ridge3} fillOpacity="0.96" />
                  <path
                    d={b.canopyD}
                    fill="none"
                    stroke={palette.lightColor}
                    strokeOpacity="0.14"
                    strokeWidth="1"
                  />
                </g>
              ))}
              {geo.autumnTrees.peepals.map((p, idx) => (
                <g key={`pee-${idx}`}>
                  <path d={p.trunkD} fill={palette.ground} fillOpacity="0.96" />
                  <path d={p.canopyD} fill={palette.ridge3} fillOpacity="0.96" />
                  <path
                    d={p.canopyD}
                    fill="none"
                    stroke={palette.lightColor}
                    strokeOpacity="0.14"
                    strokeWidth="1"
                  />
                </g>
              ))}
            </g>
          )}

          {geo.pines && (
            <path d={geo.pines} fill={palette.ground} fillOpacity="0.92" />
          )}
          {geo.canopies.length > 0 && (
            <g fill={palette.ground} fillOpacity="0.88" className="sway-canopy">
              {geo.canopies.map((c, idx) => (
                <circle key={idx} cx={c.cx} cy={c.cy} r={c.r} />
              ))}
            </g>
          )}
          {geo.cabins.map((c, idx) => (
            <g
              key={idx}
              className="cabin"
              transform={`translate(${c.x}, ${c.y}) scale(${c.scale || 1})`}
            >
              <path
                d="M-15,0 L0,-12 L15,0 L15,15 L-15,15 Z"
                fill={palette.ground}
              />
              <rect
                x="-8"
                y="3"
                width="4.5"
                height="5"
                rx="1"
                fill={cabinLit ? '#fde047' : palette.ridge2}
                className={cabinLit ? 'cabin-win' : undefined}
                style={cabinLit ? { animationDelay: `${c.delay || 0}s` } : undefined}
              />
              <rect
                x="3"
                y="3"
                width="4.5"
                height="5"
                rx="1"
                fill={cabinLit ? '#fbbf24' : palette.ridge2}
                className={cabinLit ? 'cabin-win' : undefined}
                style={cabinLit ? { animationDelay: `${Number(c.delay || 0) + 0.6}s` } : undefined}
              />
            </g>
          ))}
        </g>

        {/* Layer 4: Foreground ground plane */}
        <g className="para-ground">
          <path d={geo.ground.d} fill={`url(#${ids.gnd})`} />
        </g>
      </svg>
    </div>
  )
}

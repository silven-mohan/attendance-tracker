// SPDX-License-Identifier: MIT

import { useEffect, useRef } from 'react'

const SEASON_CELEBRATIONS = {
  summer: { colors: ['#fef08a', '#fbbf24', '#fb923c', '#fff7ed', '#fde047'], kind: 'firefly' },
  monsoon: { colors: ['#7dd3fc', '#bae6fd', '#38bdf8', '#a78bfa', '#4ade80'], kind: 'droplet' },
  autumn: { colors: ['#fbbf24', '#f97316', '#ef4444', '#fde047', '#d97706'], kind: 'petal' },
  winter: { colors: ['#e0f2fe', '#f0f9ff', '#bae6fd', '#ffffff', '#93c5fd'], kind: 'crystal' },
}

export default function ConfettiBurst({ burstKey, triggerKey, season = 'winter', muted }) {
  const activeKey = triggerKey ?? burstKey
  const canvasRef = useRef(null)

  useEffect(() => {
    if (!activeKey || muted) return undefined
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    // Subtle haptic + ambient sky reaction on milestone/target celebrations
    try {
      navigator.vibrate?.([14, 38, 22])
    } catch {}
    window.dispatchEvent(new CustomEvent('att:scene-pulse', { detail: { kind: 'celebrate', season } }))

    const theme = SEASON_CELEBRATIONS[season] || SEASON_CELEBRATIONS.winter
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const count = 48
    const pieces = new Array(count)
    for (let i = 0; i < count; i++) {
      pieces[i] = {
        x: w * (0.2 + Math.random() * 0.6),
        y: h * (theme.kind === 'firefly' ? 0.35 + Math.random() * 0.25 : 0.14 + Math.random() * 0.18),
        vx: (Math.random() - 0.5) * (theme.kind === 'petal' ? 260 : 320),
        vy: theme.kind === 'firefly' ? -180 - Math.random() * 140 : -120 - Math.random() * 210,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        color: theme.colors[i % theme.colors.length],
      }
    }

    const t0 = performance.now()
    let last = t0
    let raf = 0
    const DUR = 1750

    const frame = (now) => {
      const elapsed = now - t0
      if (elapsed >= DUR) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const alpha = elapsed > DUR * 0.6 ? Math.max(0, 1 - (elapsed - DUR * 0.6) / (DUR * 0.4)) : 1

      // Brief soft monsoon rainbow flash at celebration start
      if (theme.kind === 'droplet' && elapsed < 750) {
        const rbA = Math.sin((elapsed / 750) * Math.PI) * 0.18
        const r = Math.min(w, h) * 0.52
        const rg = ctx.createRadialGradient(w * 0.5, h * 0.72, r * 0.72, w * 0.5, h * 0.72, r)
        rg.addColorStop(0, 'rgba(0,0,0,0)')
        rg.addColorStop(0.28, `rgba(56,189,248,${rbA.toFixed(3)})`)
        rg.addColorStop(0.54, `rgba(74,222,128,${rbA.toFixed(3)})`)
        rg.addColorStop(0.78, `rgba(250,204,21,${rbA.toFixed(3)})`)
        rg.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.strokeStyle = rg
        ctx.lineWidth = r * 0.28
        ctx.beginPath()
        ctx.arc(w * 0.5, h * 0.72, r * 0.86, Math.PI * 1.1, Math.PI * 1.9)
        ctx.stroke()
      }

      for (let i = 0; i < count; i++) {
        const p = pieces[i]
        p.phase += dt * 5
        if (theme.kind === 'firefly') {
          p.vy += 120 * dt
          p.vx += Math.sin(p.phase) * 90 * dt
        } else if (theme.kind === 'petal') {
          p.vy += 290 * dt
          p.vx += Math.cos(p.phase) * 80 * dt
        } else if (theme.kind === 'crystal') {
          p.vy += 240 * dt
          p.vx *= 1 - 0.5 * dt
        } else {
          p.vy += 500 * dt
          p.vx *= 1 - 0.7 * dt
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt

        const cos = Math.cos(p.rot) * dpr
        const sin = Math.sin(p.rot) * dpr
        ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr)
        ctx.globalAlpha = alpha
        ctx.fillStyle = p.color

        if (theme.kind === 'firefly') {
          const pulse = 0.6 + 0.4 * Math.sin(p.phase * 1.8)
          ctx.globalAlpha = alpha * pulse * 0.5
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 1.4, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = alpha
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2)
          ctx.fill()
        } else if (theme.kind === 'crystal') {
          ctx.strokeStyle = p.color
          ctx.lineWidth = 1.6
          const s = p.size * 0.9
          ctx.beginPath()
          ctx.moveTo(-s, 0)
          ctx.lineTo(s, 0)
          ctx.moveTo(0, -s)
          ctx.lineTo(0, s)
          ctx.stroke()
        } else if (theme.kind === 'petal') {
          ctx.beginPath()
          ctx.ellipse(0, 0, p.size * 0.5, p.size * 0.95, 0, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillRect(-p.size * 0.42, -p.size * 0.62, p.size * 0.84, p.size * 1.24)
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
    }
  }, [activeKey, muted, season])

  if (!activeKey || muted) return null
  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />
}

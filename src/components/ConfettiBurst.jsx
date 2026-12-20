// SPDX-License-Identifier: MIT

import { useEffect, useRef } from 'react'

export default function ConfettiBurst({ burstKey, triggerKey, muted }) {
  const activeKey = triggerKey ?? burstKey
  const canvasRef = useRef(null)
  useEffect(() => {
    if (!activeKey || muted) return undefined
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const palette = ['#fde047', '#4ade80', '#7dd3fc', '#fb7185', '#c4b5fd', '#fb923c']
    const pieces = Array.from({ length: 48 }, () => ({
      x: w * (0.2 + Math.random() * 0.6),
      y: h * (0.15 + Math.random() * 0.2),
      vx: (Math.random() - 0.5) * 320,
      vy: -140 - Math.random() * 220,
      size: 5 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 10,
      color: palette[Math.floor(Math.random() * palette.length)],
    }))

    const t0 = performance.now()
    let last = t0
    let raf = 0
    const DUR = 1650
    const frame = (now) => {
      const elapsed = now - t0
      if (elapsed >= DUR) {
        ctx.clearRect(0, 0, w, h)
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, w, h)
      const alpha = elapsed > DUR * 0.65 ? Math.max(0, 1 - (elapsed - DUR * 0.65) / (DUR * 0.35)) : 1
      ctx.globalAlpha = alpha
      for (const p of pieces) {
        p.vy += 520 * dt
        p.vx *= 1 - 0.8 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
        ctx.restore()
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, w, h)
    }
  }, [activeKey, muted])

  if (!activeKey || muted) return null
  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />
}

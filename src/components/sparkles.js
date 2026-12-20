// SPDX-License-Identifier: MIT

const SEASON_SPARKLES = {
  summer: ['#fef08a', '#fbbf24', '#fb923c', '#fff7ed'],
  monsoon: ['#7dd3fc', '#bae6fd', '#38bdf8', '#4ade80'],
  autumn: ['#fbbf24', '#f97316', '#ef4444', '#fde047'],
  winter: ['#e0f2fe', '#ffffff', '#93c5fd', '#bae6fd'],
}

export function spawnSparkles(el, opts = {}) {
  if (!el || typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const r = el.getBoundingClientRect()
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const season = opts.season || document.querySelector('.app')?.getAttribute('data-season') || ''
  const colors = SEASON_SPARKLES[season] || ['#fde047', '#4ade80', '#7dd3fc', '#fb7185', '#c4b5fd']
  const count = Math.min(24, Math.max(8, opts.count || 16))
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span')
    dot.className = 'sparkle-dot'
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3
    const dist = 34 + Math.random() * 44
    dot.style.left = `${cx}px`
    dot.style.top = `${cy}px`
    dot.style.background = colors[i % colors.length]
    dot.style.setProperty('--dx', `${Math.cos(ang) * dist}px`)
    dot.style.setProperty('--dy', `${Math.sin(ang) * dist}px`)
    document.body.appendChild(dot)
    setTimeout(() => dot.remove(), 700)
  }
}

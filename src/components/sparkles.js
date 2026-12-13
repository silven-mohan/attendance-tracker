// SPDX-License-Identifier: MIT

export function spawnSparkles(el) {
  if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const r = el.getBoundingClientRect()
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const colors = ['#fde047', '#4ade80', '#7dd3fc', '#fb7185', '#c4b5fd']
  for (let i = 0; i < 16; i++) {
    const dot = document.createElement('span')
    dot.className = 'sparkle-dot'
    const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3
    const dist = 36 + Math.random() * 44
    dot.style.left = `${cx}px`
    dot.style.top = `${cy}px`
    dot.style.background = colors[i % colors.length]
    dot.style.setProperty('--dx', `${Math.cos(ang) * dist}px`)
    dot.style.setProperty('--dy', `${Math.sin(ang) * dist}px`)
    document.body.appendChild(dot)
    setTimeout(() => dot.remove(), 700)
  }
}

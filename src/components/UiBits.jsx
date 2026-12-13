import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth'
import { encode as encodeQr } from 'uqr'
import { auth, google } from '../services/firebase'
import { isInAppBrowser } from '../domain/share'
import { useInViewPause } from '../hooks/useMediaQuery'

export function useCountUp(target, ms = 650) {
  const [v, setV] = useState(target ?? 0)
  const from = useRef(target ?? 0)
  useEffect(() => {
    if (target == null) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setV(target)
      from.current = target
      return
    }
    const t0 = performance.now()
    const a = from.current
    let raf
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms)
      const val = a + (target - a) * (1 - Math.pow(1 - t, 3))
      setV(val)
      from.current = val
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

export const CountUp = memo(function CountUp({ value, decimals = 0, suffix = '', fallback = '–' }) {
  const v = useCountUp(value)
  if (value == null) return fallback
  return `${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffix}`
})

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

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="var(--line-strong)" strokeWidth="3" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="var(--acc)" strokeWidth="3" strokeLinecap="round" strokeDasharray="46 63" transform="rotate(-90 18 18)" />
      <path d="M13.5 18.3L16.5 21.3L22.5 14.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function SkeletonLoader() {
  return (
    <div className="shell" aria-label="Loading workspace">
      <div className="card-bar top skel-bar" />
      <div className="card skel-hero" />
      <div className="grid">
        <div className="card skel-card" />
        <div className="card skel-card" />
        <div className="card skel-card" />
      </div>
    </div>
  )
}

export function Step({ v, set, min, max, label }) {
  return (
    <span className="step">
      <button type="button" aria-label={`Less ${label}`} disabled={v <= min} onClick={() => set(v - 1)}>−</button>
      <output>{v}</output>
      <button type="button" aria-label={`More ${label}`} disabled={v >= max} onClick={() => set(v + 1)}>+</button>
    </span>
  )
}

export function AttBar({ pct = 0, target = 75, color = 'var(--acc)', size = 'md', delay = 0 }) {
  const [mounted, setMounted] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
  useEffect(() => {
    if (mounted) return undefined
    const id = window.requestAnimationFrame(() => setMounted(true))
    return () => window.cancelAnimationFrame(id)
  }, [mounted])

  const val = Math.max(0, Math.min(100, Number(pct) || 0))
  const tgt = Math.max(1, Math.min(100, Number(target) || 75))
  const isLit = val >= tgt
  const basePct = Math.min(val, tgt)
  const surplusPct = Math.max(0, val - tgt)
  const shortfallPct = Math.max(0, tgt - val)
  const scaleBase = mounted ? (basePct / 100).toFixed(4) : '0'
  const scaleSurplus = mounted ? '1' : '0'

  return (
    <div
      className={`att-bar att-bar-${size}`}
      role="meter"
      tabIndex={0}
      aria-valuenow={Math.round(val)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Attendance ${Math.round(val)}%, target ${Math.round(tgt)}%`}
      style={{ '--sub-c': color, '--stagger': `${delay}ms` }}
    >
      <div className="att-vial">
        <div className="att-ticks" aria-hidden="true" />
        <div className="att-fill" style={{ transform: `scaleX(${scaleBase})` }}>
          <span className="att-shimmer" aria-hidden="true" />
        </div>
        {surplusPct > 0.2 && (
          <div
            className="att-surplus"
            style={{ left: `${tgt}%`, width: `${surplusPct}%`, transform: `scaleX(${scaleSurplus})` }}
            aria-hidden="true"
          />
        )}
        {shortfallPct > 0.2 && (
          <div
            className="att-shortfall"
            style={{ left: `${val}%`, width: `${shortfallPct}%` }}
            aria-hidden="true"
          />
        )}
        <span
          className={`att-bead ${isLit ? 'is-lit' : 'is-low'}`}
          style={{ left: `${mounted ? val : 0}%` }}
          aria-hidden="true"
        />
      </div>
      <div className={`att-flag ${isLit ? 'is-lit' : ''}`} style={{ left: `${tgt}%` }} aria-hidden="true">
        <span className="att-notch" />
        <span className="att-tri" />
        <span className="att-flag-lbl mono">{Math.round(tgt)}</span>
      </div>
    </div>
  )
}

export function Sparkline({ pts, target, color }) {
  const gradId = useId()
  if (!pts || pts.length < 2) return null
  const w = 120
  const h = 30
  const points = pts.map((v, i) => ({
    x: (i / (pts.length - 1)) * w,
    y: h - (Math.max(0, Math.min(100, v)) / 100) * (h - 6) - 3,
  }))
  const coords = points.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
  const areaCoords = `0,${h} ${coords} ${w},${h}`
  const last = points[points.length - 1]
  const ty = h - (Math.max(0, Math.min(100, target)) / 100) * (h - 6) - 3
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} width="100%" height="30" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaCoords} fill={`url(#${gradId})`} />
      <line x1="0" y1={ty} x2={w} y2={ty} stroke="var(--line-strong)" strokeDasharray="3 3" strokeWidth="1" />
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords} />
      <circle cx={last.x} cy={last.y} r="4.5" fill={color} opacity="0.28" />
      <circle cx={last.x} cy={last.y} r="2.2" fill="#ffffff" stroke={color} strokeWidth="1.2" />
    </svg>
  )
}

export function BunkPips({ spare, need }) {
  if (spare <= 0 && need <= 0) return null
  const count = spare > 0 ? spare : need
  const shown = Math.min(10, count)
  const extra = count - shown
  return (
    <div className="pips" title={spare > 0 ? `${spare} spare classes you can miss` : `${need} classes you must attend`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={`pip ${spare > 0 ? 'spare' : 'need'}`} />
      ))}
      {extra > 0 && <span className="pip-more mono">+{extra}</span>}
    </div>
  )
}

export function QrCode({ value, size = 180 }) {
  const path = useMemo(() => {
    if (!value) return null
    const qr = encodeQr(value)
    let d = ''
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.data[r][c]) d += `M${c},${r}h1v1h-1z`
      }
    }
    return { size: qr.size, d }
  }, [value])
  if (!path) return null
  return (
    <div className="qr-box" aria-label="QR code for share link">
      <svg viewBox={`-2 -2 ${path.size + 4} ${path.size + 4}`} width={size} height={size} role="img" aria-label="QR code">
        <rect x="-2" y="-2" width={path.size + 4} height={path.size + 4} fill="#ffffff" rx="2" />
        <path d={path.d} fill="#07111f" />
      </svg>
    </div>
  )
}

export function InAppBrowserWarning() {
  const [copied, setCopied] = useState(false)
  if (typeof navigator === 'undefined' || !isInAppBrowser()) return null
  const copyCurrent = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }
  return (
    <div className="inapp-warn" role="alert">
      <strong>Open in your browser to sign in</strong>
      <p className="mut">Google sign-in often fails inside WhatsApp or Instagram browsers. Tap <b>⋮</b> or <b>•••</b> and choose <b>Open in browser</b> (Chrome/Safari), or copy this link:</p>
      <button type="button" className="ghost" onClick={copyCurrent}>{copied ? '✓ Link copied' : 'Copy page link'}</button>
    </div>
  )
}

export function AuthForm({ mode, setMode, pendingShareId }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const rememberShare = () => {
    if (!pendingShareId) return
    try { sessionStorage.setItem('att-pending-share', pendingShareId) } catch {}
  }

  const run = (fn) => {
    setErr('')
    setInfo('')
    rememberShare()
    fn().catch((e) => setErr(e.code?.replace('auth/', '').replace(/-/g, ' ') || 'Something went wrong'))
  }

  const handleReset = () => {
    setErr('')
    setInfo('')
    if (!email.trim()) {
      setErr('Enter your email above first, then tap Forgot password.')
      return
    }
    sendPasswordResetEmail(auth, email.trim())
      .then(() => setInfo('Password reset email sent. Check your inbox.'))
      .catch((e) => setErr(e.code?.replace('auth/', '').replace(/-/g, ' ') || 'Could not send reset email.'))
  }

  return (
    <>
      <InAppBrowserWarning />
      <button type="button" className="big" onClick={() => run(() => signInWithPopup(auth, google))}>Continue with Google</button>
      <div className="divider"><span>or with email</span></div>

      <label>
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@university.edu" />
      </label>
      <label>
        Password
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} placeholder="••••••••" />
      </label>
      {err && <p className="err" role="alert">{err}</p>}
      {info && <p className="ok-note" role="status">{info}</p>}

      <button type="button" className="big alt" onClick={() => run(() => (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email, pw))}>
        {mode === 'in' ? 'Sign in' : 'Create account'}
      </button>
      {mode === 'in' && (
        <button type="button" className="ghost full-btn" onClick={handleReset}>Forgot password?</button>
      )}
      <button type="button" className="ghost full-btn" onClick={() => { setErr(''); setInfo(''); setMode(mode === 'in' ? 'up' : 'in') }}>
        {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </>
  )
}

export { useInViewPause }

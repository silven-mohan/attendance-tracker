import { lazy, memo, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { onAuthStateChanged, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, google, load, save, subscribeUser, createShare, getShare, listMyShares, deleteShare } from './firebase'
import { encode as encodeQr } from 'uqr'
import {
  iso,
  parse,
  uid,
  days,
  holidayOn,
  logged,
  conducted,
  tally,
  stats,
  unmarkedDays,
  snapshotRecord,
  migrateRecordsBeforeScheduleEdit,
  overallSummary,
  simulateSubject,
  csvCell,
  mergeUserData,
  seasonFor,
  timeOfDay,
  SEASONS,
  COLORS,
  scheduleSid,
  scheduleHours,
  scheduledForDay,
  isUnscheduledHoliday,
  subjectTarget,
  subjectSparklines,
  daySummary,
  attendanceStreak,
  subjectColor,
} from './calc'
import { computePalette } from './scene/palettes'
import { applySceneVars, isTouchDevice, resolveEffectsMode } from './scene/effects'
import { extractShareRoute, isValidShareId, buildImportedYear, isInAppBrowser, shareUrlFor } from './share'
import { computeRecoveryPlan, evaluateDailyChecks, evaluateSaveEvents } from './events'

const Season = lazy(() => import('./Season'))
const WeatherFooter = lazy(() => import('./WeatherFooter'))

const DOW = [
  [1, 'Mon', 'Monday'],
  [2, 'Tue', 'Tuesday'],
  [3, 'Wed', 'Wednesday'],
  [4, 'Thu', 'Thursday'],
  [5, 'Fri', 'Friday'],
  [6, 'Sat', 'Saturday'],
  [0, 'Sun', 'Sunday'],
]

const SEASON_META = {
  auto: { label: 'Auto', icon: '✦' },
  summer: { label: 'Summer', icon: '☀' },
  monsoon: { label: 'Monsoon', icon: '☂' },
  autumn: { label: 'Autumn', icon: '🍂' },
  winter: { label: 'Winter', icon: '❄' },
}

const TONE_CYCLE = ['auto', 'dark', 'light']
const TONE_LABEL = { auto: 'Theme', dark: 'Dark', light: 'Light' }
const DURATIONS = [1, 2, 3, 4, 5, 6]
const pct = (v) => (v == null ? '–' : v.toFixed(1) + '%')
const monthName = (ym) => parse(ym + '-01').toLocaleString('en', { month: 'long', year: 'numeric' })

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? Boolean(window.matchMedia?.(query).matches) : false
  )
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return undefined
    const onChange = (e) => setMatches(e.matches)
    setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

function useCountUp(target, ms = 650) {
  const [v, setV] = useState(target ?? 0)
  const from = useRef(target ?? 0)
  useEffect(() => {
    if (target == null) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setV(target)
      from.current = target
      return
    }
    const t0 = performance.now(), a = from.current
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

const CountUp = memo(function CountUp({ value, decimals = 0, suffix = '', fallback = '–' }) {
  const v = useCountUp(value)
  if (value == null) return fallback
  return `${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffix}`
})

function spawnSparkles(el) {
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

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.5" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="var(--line-strong)" strokeWidth="3" />
      <circle cx="18" cy="18" r="10" fill="none" stroke="var(--acc)" strokeWidth="3" strokeLinecap="round" strokeDasharray="46 63" transform="rotate(-90 18 18)" />
      <path d="M13.5 18.3L16.5 21.3L22.5 14.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ConfettiBurst({ burstKey, muted }) {
  const canvasRef = useRef(null)
  useEffect(() => {
    if (!burstKey || muted) return undefined
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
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
  }, [burstKey, muted])

  if (!burstKey || muted) return null
  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />
}

function QrCode({ value, size = 180 }) {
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

function InAppBrowserWarning() {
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

function SkeletonLoader() {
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

export default function App() {
  const [user, setUser] = useState(undefined)
  const [data, setData] = useState(null)
  const [loadState, setLoadState] = useState('loading') // 'loading' | 'ready' | 'error'
  const [loadError, setLoadError] = useState('')
  const [syncState, setSyncState] = useState(() => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved'))
  const [syncError, setSyncError] = useState('')
  const [tab, setTab] = useState('overview')
  const [date, setDate] = useState(iso(new Date()))
  const [setup, setSetup] = useState(null) // null | 'new' | 'edit' | 'import'
  const [importDraft, setImportDraft] = useState(null)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [confettiKey, setConfettiKey] = useState(0)
  const [srAlert, setSrAlert] = useState('')
  const recentPastSavesRef = useRef([])
  const [shareRoute, setShareRoute] = useState(() => {
    if (typeof window === 'undefined') return null
    const fromPath = extractShareRoute(window.location.pathname)
    if (fromPath) {
      try {
        if (fromPath.valid) sessionStorage.setItem('att-pending-share', fromPath.id)
      } catch {}
      return fromPath
    }
    try {
      const pending = sessionStorage.getItem('att-pending-share')
      if (pending) return { id: pending, valid: isValidShareId(pending) }
    } catch {}
    return null
  })
  const [toasts, setToasts] = useState([])
  const [appEl, setAppEl] = useState(null)
  const [localEffects, setLocalEffects] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem('att-effects') || 'auto' : 'auto'
    } catch {
      return 'auto'
    }
  })
  const [measuredLowPower, setMeasuredLowPower] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const isMobileNav = useMediaQuery('(max-width: 640px)')
  const ref = useRef()
  ref.current = data
  const userRef = useRef()
  userRef.current = user
  const baseRef = useRef(null)
  const dirtyRef = useRef(false)
  const saveGenRef = useRef(0)
  const timerRef = useRef(null)
  const inFlightRef = useRef(null)

  const EMPTY_DOC = { years: [], activeId: null, prefs: { season: 'auto', tone: 'auto' }, rev: 0 }

  const loadUserDoc = async (uidToLoad) => {
    setLoadState('loading')
    setLoadError('')
    try {
      const docData = await load(uidToLoad)
      if (userRef.current?.uid !== uidToLoad) return
      const initial = docData || structuredClone(EMPTY_DOC)
      baseRef.current = structuredClone(initial)
      dirtyRef.current = false
      setData(initial)
      setLoadState('ready')
      setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved')
      setSyncError('')
    } catch (err) {
      if (userRef.current?.uid !== uidToLoad) return
      setLoadError(err?.message || 'Could not load your attendance data.')
      setLoadState('error')
    }
  }

  const commitSave = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const activeUser = userRef.current
    const localSnap = ref.current ? structuredClone(ref.current) : null
    if (!activeUser || !localSnap || !dirtyRef.current) return
    if (inFlightRef.current) {
      await inFlightRef.current
      if (!dirtyRef.current) return
    }
    const genAtStart = saveGenRef.current
    const baseSnap = baseRef.current ? structuredClone(baseRef.current) : null
    setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saving')
    setSyncError('')

    const p = (async () => {
      try {
        const res = await save(activeUser.uid, localSnap, baseSnap)
        if (userRef.current?.uid !== activeUser.uid) return
        if (res.queuedOffline) {
          if (saveGenRef.current === genAtStart) {
            dirtyRef.current = false
            setSyncState('offline')
          }
          res.pending?.then(() => {
            if (userRef.current?.uid !== activeUser.uid) return
            baseRef.current = structuredClone(res.data)
            if (!dirtyRef.current) setSyncState(navigator.onLine === false ? 'offline' : 'saved')
          }).catch((err) => {
            if (userRef.current?.uid !== activeUser.uid) return
            setSyncState('error')
            setSyncError(err?.message || 'Could not sync offline changes.')
          })
          return
        }
        baseRef.current = structuredClone(res.data)
        if (saveGenRef.current === genAtStart) {
          dirtyRef.current = false
          if (JSON.stringify(res.data) !== JSON.stringify(localSnap)) {
            setData(res.data)
          }
          setSyncState(navigator.onLine === false ? 'offline' : 'saved')
        } else {
          setData((cur) => (cur ? mergeUserData(localSnap, cur, res.data) : cur))
        }
      } catch (err) {
        if (userRef.current?.uid !== activeUser.uid) return
        setSyncState('error')
        setSyncError(err?.message || 'Could not save changes.')
      }
    })()
    inFlightRef.current = p
    try {
      await p
    } finally {
      if (inFlightRef.current === p) inFlightRef.current = null
    }
  }

  const flushSave = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (dirtyRef.current) return commitSave()
    return inFlightRef.current || Promise.resolve()
  }

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    dirtyRef.current = false
    setUser(u)
    if (!u) {
      baseRef.current = null
      setData(null)
      setLoadState('ready')
      setLoadError('')
      setSyncError('')
      return
    }
    await loadUserDoc(u.uid)
  }), [])

  useEffect(() => {
    if (!user || loadState !== 'ready') return undefined
    return subscribeUser(
      user.uid,
      ({ data: remote, hasPendingWrites }) => {
        if (!remote) return
        const remoteStr = JSON.stringify(remote)
        const baseStr = JSON.stringify(baseRef.current)
        if (remoteStr !== baseStr) {
          if (!dirtyRef.current) {
            baseRef.current = structuredClone(remote)
            setData(remote)
          } else if (ref.current) {
            const merged = mergeUserData(baseRef.current, ref.current, remote)
            baseRef.current = structuredClone(remote)
            setData(merged)
          }
        }
        if (!dirtyRef.current) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) setSyncState('offline')
          else if (hasPendingWrites) setSyncState('saving')
          else setSyncState('saved')
        }
      },
      () => {
        // Ignore transient listener errors while offline; explicit load/save handles user feedback
      }
    )
  }, [user?.uid, loadState])

  useEffect(() => {
    if (!user || !data || !dirtyRef.current) return undefined
    timerRef.current = setTimeout(() => {
      void commitSave()
    }, 600)
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [data, user])

  useEffect(() => {
    const onOffline = () => setSyncState('offline')
    const onOnline = () => {
      if (dirtyRef.current) void commitSave()
      else setSyncState((s) => (s === 'offline' ? 'saved' : s))
    }
    const onPageHide = () => {
      void flushSave()
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [])

  // Cursor spotlight + normalized card tilt tracking across desktop pointer devices only
  useEffect(() => {
    if (isTouchDevice()) return undefined
    const move = (e) => {
      if (e.pointerType === 'touch') return
      const c = e.target?.closest?.('.card')
      if (!c) return
      const r = c.getBoundingClientRect()
      const lx = e.clientX - r.left
      const ly = e.clientY - r.top
      c.style.setProperty('--mx', `${lx}px`)
      c.style.setProperty('--my', `${ly}px`)
      c.style.setProperty('--mx-n', ((lx / Math.max(1, r.width)) * 2 - 1).toFixed(3))
      c.style.setProperty('--my-n', ((ly / Math.max(1, r.height)) * 2 - 1).toFixed(3))
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  const patch = (f) => {
    dirtyRef.current = true
    saveGenRef.current += 1
    setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saving')
    setSyncError('')
    setData((d) => f(structuredClone(d)))
  }
  const runTransition = (fn) => {
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(fn))
    } else {
      fn()
    }
  }

  const year = data?.years.find((y) => y.id === data.activeId) || data?.years[0]
  const prefSeason = data?.prefs?.season || 'auto'
  const season = prefSeason === 'auto' ? seasonFor(new Date()) : prefSeason
  const prefTone = data?.prefs?.tone || 'auto'
  const effectiveTone = prefTone === 'auto' ? (season === 'summer' ? 'light' : 'dark') : prefTone
  const prefEffects = data?.prefs?.effects || localEffects || 'auto'
  const effectsMode = resolveEffectsMode(prefEffects, measuredLowPower)
  const tod = timeOfDay(new Date())
  const todayMd = iso(new Date()).slice(5)
  const showSetup = Boolean(user && data && (setup || !year))

  useEffect(() => {
    if (!appEl) return
    appEl.setAttribute('data-low-power', effectsMode !== 'full' ? 'true' : 'false')
    if (effectsMode === 'off') {
      const now = new Date()
      const mins = now.getHours() * 60 + now.getMinutes()
      const pal = computePalette(season, mins, effectiveTone)
      applySceneVars(appEl, pal, { lightPos: { x: 0.52, y: 0.22 } })
    }
  }, [appEl, effectsMode, season, effectiveTone])

  const goLog = useCallback((targetDate) => {
    if (targetDate) setDate(targetDate)
    setTab('log')
  }, [])

  const onMeasuredLowPower = useCallback(() => setMeasuredLowPower(true), [])

  useEffect(() => {
    if (!settingsOpen) return undefined
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setSettingsOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [settingsOpen])

  useEffect(() => {
    const base = 'Attendance Tracker'
    if (!user) document.title = `${base} — Smart Class Schedule & Target Planner`
    else if (showSetup) document.title = `Academic Setup · ${base}`
    else if (tab === 'log') document.title = `Log Attendance · ${base}`
    else if (tab === 'reports') document.title = `Monthly Reports · ${base}`
    else document.title = `${year?.name ? `${year.name} · ` : ''}${base}`
  }, [user, showSetup, tab, year?.name])

  const showSystemNotification = async (title, body) => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg?.showNotification) {
          await reg.showNotification(title, { body })
          return
        }
      }
    } catch {
      // Fall back to Notification constructor when ServiceWorkerRegistration.showNotification is unavailable
    }
    try {
      new Notification(title, { body })
    } catch {
      // Android Chrome throws Illegal constructor on direct new Notification(); toast fallback remains active
    }
  }

  const notify = (title, body, go, opts = {}) => {
    const id = uid()
    const severity = opts.severity || 'info'
    const icon = opts.icon || (severity === 'bad' ? '✕' : severity === 'warn' ? '!' : severity === 'good' ? '✓' : 'ℹ')
    setToasts((t) => [...t, { id, title, body, go, severity, icon }])
    setTimeout(() => setToasts((t) => t.filter((q) => q.id !== id)), 6200)
    if (severity === 'warn' || severity === 'bad') {
      setSrAlert(`${title}. ${body}`)
    }
    void showSystemNotification(title, body)
  }

  const recordEvents = (events, actionDateFallback = null) => {
    if (!events || events.length === 0) return
    const muted = Boolean(ref.current?.prefs?.muteCelebrations)
    const nowTs = Date.now()
    const entries = events.map((ev) => ({
      id: uid(),
      type: ev.type,
      severity: ev.severity || 'info',
      icon: ev.icon || 'ℹ',
      title: ev.title,
      body: ev.body,
      actionDate: ev.actionDate || actionDateFallback || null,
      ts: nowTs,
      read: false,
    }))
    patch((n) => {
      n.prefs.notifications = [...entries, ...(n.prefs.notifications || [])].slice(0, 30)
      return n
    })
    for (const ev of events) {
      if (ev.celebrate && muted) continue
      const targetDate = ev.actionDate || actionDateFallback
      notify(
        ev.title,
        ev.body,
        targetDate ? () => { setDate(targetDate); setTab('log') } : undefined,
        { severity: ev.severity, icon: ev.icon }
      )
      if (ev.celebrate === 'confetti') {
        setConfettiKey((k) => k + 1)
      }
    }
  }

  // 6 PM prompt, tomorrow tip, unmarked-days reminder, and monthly report.
  useEffect(() => {
    if (!user || loadState !== 'ready') return undefined
    const tick = () => {
      const d = ref.current, y = d?.years.find((q) => q.id === d.activeId) || d?.years[0]
      if (!y) return
      const now = new Date(), today = iso(now)
      const held = y.subjects.reduce((a, s) => a + conducted(y, today, s.id), 0)
      if (now.getHours() >= 18 && today >= y.start && today <= y.end && held > 0 && !logged(y.records[today]) && d.prefs.lastPrompt !== today) {
        patch((n) => { n.prefs.lastPrompt = today; return n })
        notify('How was today?', `You had ${held} classes. Log what you attended, or mark a holiday.`, () => { setDate(today); setTab('log') }, { severity: 'info', icon: 'ℹ' })
      }
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1), ym = iso(prev).slice(0, 7), key = y.id + ym
      if (iso(new Date(now.getFullYear(), now.getMonth(), 0)) >= y.start && ym <= y.end.slice(0, 7) && !d.prefs.reported?.[key]) {
        const rows = tally(y, (x) => x.startsWith(ym), today), c = rows.reduce((a, r) => a + r.cond, 0), a = rows.reduce((q, r) => q + r.att, 0)
        patch((n) => { (n.prefs.reported ||= {})[key] = true; return n })
        notify(`${monthName(ym)} report is ready`, c ? `You attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.', () => setTab('reports'), { severity: 'info', icon: '▤' })
      }
      const shownMap = d.prefs?.shownEvents?.[y.id] || {}
      const daily = evaluateDailyChecks({ year: y, today, nowHour: now.getHours(), shownMap })
      if (daily.shownKeys.length > 0) {
        patch((n) => {
          const map = ((n.prefs.shownEvents ||= {})[y.id] ||= {})
          daily.shownKeys.forEach((k) => { map[k] = true })
          return n
        })
        recordEvents(daily.events)
      }
    }
    tick()
    const id = setInterval(tick, 60000)
    return () => clearInterval(id)
  }, [user, loadState])

  const dismissShareRoute = () => {
    setShareRoute(null)
    try { sessionStorage.removeItem('att-pending-share') } catch {}
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/s/')) {
      window.history.replaceState(null, '', '/')
    }
  }

  if (shareRoute) {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <Season name={season} tod={tod} todayMd={todayMd} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
          </Suspense>
        )}
        <SharePreview
          shareId={shareRoute.id}
          valid={shareRoute.valid}
          user={user}
          season={season}
          tone={effectiveTone}
          onImport={(sharedYear) => {
            const draft = buildImportedYear(sharedYear)
            setImportDraft(draft)
            setSetup('import')
            dismissShareRoute()
          }}
          onDismiss={dismissShareRoute}
        />
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (user === undefined) {
    return (
      <div className="app" ref={setAppEl} data-season="winter" data-tone="dark" data-tod="night">
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <Season name="winter" tod="night" todayMd={todayMd} fixedMinutes={0} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
          </Suspense>
        )}
        <SkeletonLoader />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <Season name={season} tod={tod} todayMd={todayMd} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
          </Suspense>
        )}
        <Login season={season} tone={effectiveTone} />
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (user && loadState === 'error') {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <Season name={season} tod={tod} todayMd={todayMd} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
          </Suspense>
        )}
        <div className="shell">
          <div className="card load-error" role="alert">
            <h2>Couldn’t load your workspace</h2>
            <p className="mut">{loadError}</p>
            <div className="acts">
              <button type="button" className="big" onClick={() => loadUserDoc(user.uid)}>Retry</button>
              <button type="button" className="ghost" onClick={() => signOut(auth)}>Sign out</button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <Season name={season} tod={tod} todayMd={todayMd} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
          </Suspense>
        )}
        <SkeletonLoader />
      </div>
    )
  }

  const handleSignOut = async () => {
    try {
      await Promise.race([flushSave(), new Promise((r) => setTimeout(r, 1500))])
    } catch {
      // Proceed with sign-out even if remote flush fails offline
    }
    await signOut(auth)
  }

  const setSeason = (s) => runTransition(() => patch((d) => { d.prefs.season = s; return d }))
  const cycleTone = () => {
    const next = TONE_CYCLE[(TONE_CYCLE.indexOf(prefTone) + 1) % TONE_CYCLE.length]
    runTransition(() => patch((d) => { d.prefs.tone = next; return d }))
  }
  const setEffects = (mode) => {
    setLocalEffects(mode)
    try { localStorage.setItem('att-effects', mode) } catch {}
    patch((d) => { d.prefs.effects = mode; return d })
  }
  const askPerm = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    Promise.resolve(Notification.requestPermission()).then(() => setToasts((t) => [...t])).catch(() => {})
  }

  const tabButtons = [['overview', 'Overview', '◎'], ['log', 'Log', '◫'], ['reports', 'Reports', '▤']].map(([k, l, ico]) => (
    <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
      <span className="tab-ico" aria-hidden="true">{ico}</span>
      <span>{l}</span>
    </button>
  ))

  const seasonControls = (
    <div className="seg season-seg" role="group" aria-label="Season theme">
      {['auto', ...SEASONS].map((s) => (
        <button
          key={s}
          type="button"
          className={prefSeason === s ? 'on' : ''}
          onClick={() => setSeason(s)}
          title={SEASON_META[s].label}
        >
          <span className="s-ico" aria-hidden="true">{SEASON_META[s].icon}</span>
          <span className="s-lbl">{SEASON_META[s].label}</span>
        </button>
      ))}
    </div>
  )

  const effectsControls = (
    <div className="seg effects-seg" role="group" aria-label="Visual effects">
      <span className="seg-lbl">Effects</span>
      {[['full', 'Full'], ['lite', 'Lite'], ['off', 'Off']].map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          className={effectsMode === mode ? 'on' : ''}
          onClick={() => setEffects(mode)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const muteCelebrations = Boolean(data?.prefs?.muteCelebrations)
  const notifications = data?.prefs?.notifications || []
  const unreadCount = notifications.filter((n) => !n.read).length
  const toggleMuteCelebrations = () => patch((d) => { d.prefs.muteCelebrations = !d.prefs.muteCelebrations; return d })

  const notifButton = (
    <button
      type="button"
      className="ghost notif-btn"
      aria-expanded={notifOpen}
      aria-haspopup="dialog"
      aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      onClick={() => setNotifOpen(true)}
    >
      <span aria-hidden="true">🔔</span>
      {unreadCount > 0 && <span className="notif-badge mono">{unreadCount > 9 ? '9+' : unreadCount}</span>}
    </button>
  )

  const syncPill = (
    <span
      className={`sync-pill sync-${syncState}`}
      role={syncState === 'error' ? 'alert' : 'status'}
      title={syncError || undefined}
    >
      {syncState === 'saving'
        ? 'Saving…'
        : syncState === 'offline'
          ? 'Offline'
          : syncState === 'error'
            ? 'Save failed'
            : '✓ Saved'}
      {syncState === 'error' && (
        <button type="button" className="ghost sync-retry" onClick={() => void commitSave()}>Retry</button>
      )}
    </span>
  )

  return (
    <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
      {effectsMode !== 'off' && (
        <Suspense fallback={null}>
          <Season name={season} tod={tod} todayMd={todayMd} effectsMode={effectsMode} onMeasuredLowPower={onMeasuredLowPower} />
        </Suspense>
      )}
      <div className="shell">
        <header className="top card-bar">
          <div className="brand">
            <BrandMark />
            <div>
              <h1>Attendance</h1>
              <span className="brand-sub">{SEASON_META[season]?.label} · {effectiveTone}</span>
            </div>
          </div>

          {isMobileNav ? (
            <div className="top-mobile-actions">
              {syncPill}
              {notifButton}
              <button
                type="button"
                className="ghost settings-btn"
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
                aria-label="Settings menu"
                onClick={() => setSettingsOpen(true)}
              >
                ⚙
              </button>
            </div>
          ) : (
            <div className="top-controls">
              {year && (
                <select className="year-sel" aria-label="Academic year" value={year.id} onChange={(e) => patch((d) => { d.activeId = e.target.value; return d })}>
                  {data.years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              )}
              {seasonControls}
              <button type="button" className="ghost tone-btn" onClick={cycleTone} title="Switch light / dark surface">
                {effectiveTone === 'light' ? '☀' : '☾'} {TONE_LABEL[prefTone]}
              </button>
              {effectsControls}
              {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
                <button type="button" className="ghost" onClick={askPerm}>Reminders</button>
              )}
              {notifButton}
              {syncPill}
              <button type="button" className="ghost" onClick={handleSignOut}>Sign out</button>
            </div>
          )}
        </header>

        <main className="page-enter" key={showSetup ? 'setup' : tab}>
          {showSetup ? (
            <Setup
              y={setup === 'new' || setup === 'import' || !year ? null : year}
              initialDraft={setup === 'import' ? importDraft : null}
              season={season}
              tone={effectiveTone}
              onCancel={year || setup === 'import' ? () => { setSetup(null); setImportDraft(null) } : null}
              onSave={(savedYear) => {
                navigator.vibrate?.(12)
                const baseYear = setup === 'edit' && year ? migrateRecordsBeforeScheduleEdit(year) : null
                const finalYear = baseYear
                  ? { ...savedYear, records: { ...baseYear.records, ...(savedYear.records || {}) } }
                  : savedYear
                patch((d) => {
                  d.years = [...d.years.filter((x) => x.id !== finalYear.id), finalYear]
                  d.activeId = finalYear.id
                  return d
                })
                setImportDraft(null)
                setSetup(null)
              }}
            />
          ) : (
            <>
              <nav className="tabs" aria-label="Workspace sections">
                {!isMobileNav && <div className="tab-pills">{tabButtons}</div>}
                <div className="tab-actions">
                  <button type="button" className="ghost" onClick={() => setShareModalOpen(true)}>Share structure</button>
                  <button type="button" className="ghost" onClick={() => setSetup('edit')}>Edit year</button>
                  <button type="button" className="ghost" onClick={() => setSetup('new')}>+ New year</button>
                </div>
              </nav>

              {tab === 'overview' && (
                <Overview
                  y={year}
                  season={season}
                  tone={effectiveTone}
                  goLog={goLog}
                />
              )}
              {tab === 'log' && (
                <Log
                  y={year}
                  season={season}
                  tone={effectiveTone}
                  date={date}
                  setDate={setDate}
                  appEl={appEl}
                  onSave={(d, r, btnEl) => {
                    navigator.vibrate?.(12)
                    const today = iso(new Date())
                    const clean = r ? snapshotRecord(year, d, r, today) : null
                    const previewYear = structuredClone(year)
                    if (clean) previewYear.records[d] = clean
                    else delete previewYear.records[d]

                    // Detect rapid multi-day past catch-up logging as bulk backfill
                    const nowMs = Date.now()
                    if (clean && d < today) {
                      recentPastSavesRef.current = [
                        ...recentPastSavesRef.current.filter((x) => nowMs - x.ts < 45000 && x.d !== d),
                        { d, ts: nowMs },
                      ]
                    }
                    const isBulkBackfill = recentPastSavesRef.current.length >= 3
                    const shownMap = data.prefs?.shownEvents?.[year.id] || {}
                    const evalRes = evaluateSaveEvents({
                      prevYear: year,
                      nextYear: previewYear,
                      savedDate: d,
                      today,
                      shownMap,
                      isBulkBackfill,
                    })

                    patch((n) => {
                      const yObj = n.years.find((q) => q.id === year.id)
                      if (!yObj) return n
                      const nextClean = r ? snapshotRecord(yObj, d, r, today) : null
                      if (nextClean) yObj.records[d] = nextClean
                      else delete yObj.records[d]
                      if (evalRes.shownKeys.length > 0) {
                        const map = ((n.prefs.shownEvents ||= {})[year.id] ||= {})
                        evalRes.shownKeys.forEach((k) => { map[k] = true })
                      }
                      return n
                    })

                    if (evalRes.events.length > 0) {
                      recordEvents(evalRes.events, d)
                      if (!muteCelebrations && evalRes.celebration?.celebrate === 'confetti') {
                        spawnSparkles(btnEl)
                      }
                    }
                  }}
                />
              )}
              {tab === 'reports' && <Reports y={year} season={season} tone={effectiveTone} notify={notify} />}
            </>
          )}
        </main>
      </div>

      {effectsMode !== 'off' && (
        <Suspense fallback={null}>
          <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
        </Suspense>
      )}

      {!showSetup && isMobileNav && appEl && createPortal(
        <nav className="tab-pills tab-pills-mobile" aria-label="Workspace sections">
          {tabButtons}
        </nav>,
        appEl
      )}

      {isMobileNav && settingsOpen && appEl && createPortal(
        <>
          <div className="sheet-backdrop settings-backdrop" onClick={() => setSettingsOpen(false)} aria-hidden="true" />
          <div className="card settings-menu" role="dialog" aria-modal="true" aria-label="Settings">
            <div className="sheet-handle" aria-hidden="true" />
            <div className="settings-head">
              <h3>Settings</h3>
              <button type="button" className="ghost" onClick={() => setSettingsOpen(false)}>Done</button>
            </div>
            {year && (
              <label className="settings-row">
                <span>Academic year</span>
                <select className="year-sel" aria-label="Academic year" value={year.id} onChange={(e) => patch((d) => { d.activeId = e.target.value; return d })}>
                  {data.years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              </label>
            )}
            <div className="settings-row">
              <span>Season</span>
              {seasonControls}
            </div>
            <div className="settings-row">
              <span>Surface theme</span>
              <button type="button" className="ghost tone-btn" onClick={cycleTone}>
                {effectiveTone === 'light' ? '☀' : '☾'} {TONE_LABEL[prefTone]}
              </button>
            </div>
            <div className="settings-row">
              <span>Visual effects</span>
              {effectsControls}
            </div>
            <label className="settings-check">
              <input type="checkbox" checked={muteCelebrations} onChange={toggleMuteCelebrations} />
              <span>Mute celebrations &amp; confetti</span>
            </label>
            <div className="settings-actions">
              {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
                <button type="button" className="ghost" onClick={askPerm}>Enable reminders</button>
              )}
              <button type="button" className="big alt" onClick={() => { setSettingsOpen(false); void handleSignOut() }}>Sign out</button>
            </div>
          </div>
        </>,
        appEl
      )}

      {shareModalOpen && year && appEl && createPortal(
        <ShareModal
          user={user}
          year={year}
          onClose={() => setShareModalOpen(false)}
        />,
        appEl
      )}

      {notifOpen && appEl && createPortal(
        <NotificationCenter
          year={year}
          notifications={notifications}
          muteCelebrations={muteCelebrations}
          onToggleMute={toggleMuteCelebrations}
          onMarkAllRead={() => patch((d) => {
            d.prefs.notifications = (d.prefs.notifications || []).map((x) => ({ ...x, read: true }))
            return d
          })}
          onClear={() => patch((d) => { d.prefs.notifications = []; return d })}
          onOpenDate={(targetDate) => {
            setNotifOpen(false)
            setDate(targetDate)
            setTab('log')
          }}
          onClose={() => setNotifOpen(false)}
        />,
        appEl
      )}

      {appEl && createPortal(<ConfettiBurst burstKey={confettiKey} muted={muteCelebrations || effectsMode === 'off'} />, appEl)}

      <div className="sr-only" role="alert" aria-live="assertive">{srAlert}</div>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div className={`toast toast-${t.severity || 'info'}`} key={t.id} role="status">
            <b><span className="toast-ico" aria-hidden="true">{t.icon || 'ℹ'}</span> {t.title}</b>
            <span>{t.body}</span>
            <div>
              {t.go && <button type="button" onClick={() => { t.go(); setToasts((x) => x.filter((q) => q.id !== t.id)) }}>Open</button>}
              <button type="button" className="ghost" onClick={() => setToasts((x) => x.filter((q) => q.id !== t.id))}>Dismiss</button>
            </div>
            <span className="toast-bar" aria-hidden="true" />
          </div>
        ))}
      </div>
    </div>
  )
}

function AuthForm({ mode, setMode, pendingShareId }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const rememberShare = () => {
    if (!pendingShareId) return
    try { sessionStorage.setItem('att-pending-share', pendingShareId) } catch {}
  }
  const run = (fn) => {
    rememberShare()
    fn().catch((e) => setErr(e.code?.replace('auth/', '').replace(/-/g, ' ') || 'Something went wrong'))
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

      <button type="button" className="big alt" onClick={() => run(() => (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email, pw))}>
        {mode === 'in' ? 'Sign in' : 'Create account'}
      </button>
      <button type="button" className="ghost full-btn" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
        {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </>
  )
}

function Login({ season, tone }) {
  const [mode, setMode] = useState('in')
  const [previewOpen, setPreviewOpen] = useState(false)
  const previewRef = useInViewPause()
  const previewColors = [
    subjectColor({ color: COLORS[0] }, 0, season, tone),
    subjectColor({ color: COLORS[1] }, 1, season, tone),
    subjectColor({ color: COLORS[3] }, 3, season, tone),
  ]

  return (
    <main className="login-wrap page-enter">
      <div className="login-grid">
        <section className="login card">
          <div className="login-head">
            <span className="pill-tag">Academic Attendance Planner</span>
            <h1>Know exactly how many classes you can miss.</h1>
            <p className="mut">Track subjects with custom min %, 1 hr &amp; 2 hr class durations, and automatic holiday detection.</p>
          </div>
          <AuthForm mode={mode} setMode={setMode} />
        </section>

        <div className="login-preview-shell">
          <button
            type="button"
            className="ghost full-btn preview-toggle"
            aria-expanded={previewOpen}
            onClick={() => setPreviewOpen((v) => !v)}
          >
            {previewOpen ? 'Hide live preview ▲' : 'Show live preview ▼'}
          </button>

          <aside ref={previewRef} className={`card login-preview ${previewOpen ? 'is-open' : ''}`} aria-hidden="true">
            <div className="preview-top">
              <span className="status-pill good">✓ On Track</span>
              <span className="mut mono-tag">Live Preview</span>
            </div>
            <div className="preview-ring">
              <svg viewBox="0 0 120 120" width="110" height="110">
                <circle cx="60" cy="60" r="46" className="trk" />
                <circle cx="60" cy="60" r="46" className="arc" style={{ strokeDasharray: '242 290', stroke: 'var(--light-color, var(--good))' }} transform="rotate(-90 60 60)" />
                <text x="60" y="64" textAnchor="middle" className="big-n" style={{ fontSize: '24px' }}>84%</text>
              </svg>
              <div>
                <strong>Can miss 6 more classes</strong>
                <p className="mut small-note">75% target · 18 left in term</p>
              </div>
            </div>
            <div className="preview-bars">
              {[['Algorithms', 88, 75, previewColors[0]], ['Physics Lab (2h)', 79, 80, previewColors[1]], ['Linear Algebra', 92, 75, previewColors[2]]].map(([n, v, t, c], i) => (
                <div key={n} className="preview-row">
                  <div className="preview-lbl"><span><i style={{ background: c }} />{n}</span><b className="mono">{v}%</b></div>
                  <AttBar pct={v} target={t} color={c} size="sm" delay={i * 55} />
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>

      <section className="public-landing card" aria-label="About Attendance Tracker">
        <div className="landing-cols">
          <div>
            <h2>Built for college timetables</h2>
            <ul className="landing-list mut">
              <li>Track subject-wise minimums (75% default or custom lab thresholds).</li>
              <li>Model 1 hr, 2 hr, and 3 hr practical sessions accurately.</li>
              <li>Exclude public holidays, weekends, and unscheduled off days automatically.</li>
              <li>Share your timetable link or QR code with classmates without sharing personal logs.</li>
            </ul>
          </div>
          <div>
            <h2>How the 75% math works</h2>
            <p className="mut">
              Live percentage is <b>Attended ÷ Held so far × 100</b>. Only today and upcoming unlogged classes count as remaining; past unlogged days stay flagged as unmarked so your percentage is never inflated. Safe skip buffer equals <b>Remaining − Classes needed</b> across overall and per-subject targets.
            </p>
          </div>
        </div>
        <div className="landing-faq">
          <h2>Frequently asked questions</h2>
          <dl>
            <div>
              <dt>Does editing my weekly timetable rewrite past attendance?</dt>
              <dd className="mut">No. Saved days snapshot held class counts so schedule changes only affect future dates.</dd>
            </div>
            <div>
              <dt>Can I use it offline or install it on my phone?</dt>
              <dd className="mut">Yes. Install it from Chrome or Safari; offline edits cache locally and sync when reconnected.</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  )
}

function useInViewPause() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(
      (entries) => {
        el.setAttribute('data-offscreen', entries[0]?.isIntersecting === false ? 'true' : 'false')
      },
      { threshold: 0.01 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return ref
}

function AttBar({ pct = 0, target = 75, color = 'var(--acc)', size = 'md', delay = 0 }) {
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

function Sparkline({ pts, target, color }) {
  const gradId = useId()
  if (!pts || pts.length < 2) return null
  const w = 120, h = 30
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

function LightDial({ p, t, R, C, isSim, realP, displayPct, statusTone, summary }) {
  const dialRef = useInViewPause()
  const [phase, setPhase] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'settled' : 'init'
  )
  const prevPRef = useRef(p)
  const [rippleKey, setRippleKey] = useState(0)

  useEffect(() => {
    if (phase !== 'init') return undefined
    const id = window.requestAnimationFrame(() => setPhase('entering'))
    const timer = window.setTimeout(() => setPhase('settled'), 950)
    return () => {
      window.cancelAnimationFrame(id)
      window.clearTimeout(timer)
    }
  }, [phase])

  useEffect(() => {
    if (prevPRef.current < t && p >= t && phase === 'settled') {
      setRippleKey((k) => k + 1)
    }
    prevPRef.current = p
  }, [p, t, phase])

  const clampedP = Math.max(0, Math.min(100, p))
  const clampedReal = Math.max(0, Math.min(100, realP))
  const clampedT = Math.max(1, Math.min(100, t))
  const angleDeg = phase === 'init' ? 0 : clampedP * 3.6
  const targetDeg = clampedT * 3.6
  const dialState = statusTone === 'bad' ? 'unreachable' : (statusTone === 'warn' || clampedP < clampedT) ? 'low' : 'safe'

  const safeStartLen = (C * (100 - clampedT)) / 100
  const simMin = Math.min(clampedReal, clampedP)
  const simMax = Math.max(clampedReal, clampedP)
  const simDeltaLen = (C * (simMax - simMin)) / 100
  const simExtend = clampedP >= clampedReal

  const centerSub =
    summary.cond === 0 && !isSim
      ? 'no logs yet'
      : summary.need > summary.remaining || (!isSim && summary.unreachable.length > 0)
        ? 'unreachable'
        : !isSim && summary.below.length > 0
          ? `${summary.below.length} subject${summary.below.length > 1 ? 's' : ''} low`
          : summary.safeSpare > 0
            ? `can miss ${summary.safeSpare}`
            : summary.need === 0
              ? 'on target'
              : `attend ${summary.need} more`

  return (
    <div
      ref={dialRef}
      className={`ring-wrap dial-phase-${phase}`}
      data-state={dialState}
      style={{ '--p': `${angleDeg.toFixed(2)}deg`, '--t-deg': `${targetDeg.toFixed(2)}deg` }}
      role="img"
      aria-label={`Overall attendance ${pct(displayPct)}, target ${clampedT}%`}
    >
      <div className="dial-stage">
        <div className="dial-bezel-ring" aria-hidden="true" />
        <div className="dial-conic-arc" aria-hidden="true">
          <div className="dial-shimmer" />
        </div>
        <div className="dial-comet-arm" aria-hidden="true">
          <span className="dial-comet" />
        </div>

        <div className="dial-target-marker" aria-hidden="true">
          <span className="dial-target-flag mono">{Math.round(clampedT)}%</span>
          {rippleKey > 0 && <span key={rippleKey} className="dial-ripple" />}
        </div>

        <svg viewBox="0 0 200 200" width="240" height="240" className="dial-svg" aria-hidden="true">
          <defs>
            <filter id="dial-groove-shadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="1.8" floodColor="#000000" floodOpacity="0.45" />
            </filter>
            <pattern id="dial-hatch-good" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--good)" fillOpacity="0.16" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--good)" strokeWidth="2.4" strokeOpacity="0.78" />
            </pattern>
            <pattern id="dial-hatch-bad" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--bad)" fillOpacity="0.16" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--bad)" strokeWidth="2.4" strokeOpacity="0.78" />
            </pattern>
          </defs>

          {/* 60 outer bezel ticks (every 5th longer; safe zone ticks brighter) */}
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0
            const inSafe = (i / 60) * 100 >= clampedT
            return (
              <line
                key={i}
                x1="100"
                y1="4"
                x2="100"
                y2={major ? '12' : '8.5'}
                className={`dial-tick ${major ? 'is-major' : ''} ${inSafe ? 'is-safe' : ''}`}
                transform={`rotate(${i * 6} 100 100)`}
              />
            )
          })}

          {/* Inset glass track groove + faint green safe zone from target% to 100% */}
          <circle cx="100" cy="100" r={R} className="trk" filter="url(#dial-groove-shadow)" />
          <circle
            cx="100"
            cy="100"
            r={R}
            className="dial-safe-zone"
            style={{ strokeDasharray: `${safeStartLen} ${C}` }}
            transform={`rotate(${-90 + targetDeg} 100 100)`}
          />

          {/* What-if simulation delta wedge */}
          {isSim && simDeltaLen > 0.5 && (
            <circle
              cx="100"
              cy="100"
              r={R}
              className="dial-sim-wedge"
              stroke={simExtend ? 'url(#dial-hatch-good)' : 'url(#dial-hatch-bad)'}
              style={{ strokeDasharray: `${simDeltaLen} ${C}` }}
              transform={`rotate(${-90 + simMin * 3.6} 100 100)`}
            />
          )}

          {/* SVG fallback arc for browsers without @property / mask-composite */}
          <circle
            cx="100"
            cy="100"
            r={R}
            className="arc dial-svg-fallback"
            style={{
              strokeDasharray: `${(C * (phase === 'init' ? 0 : clampedP)) / 100} ${C}`,
              stroke: dialState === 'low' ? 'var(--bad)' : 'var(--light-color, var(--acc))',
            }}
            transform="rotate(-90 100 100)"
          />

          {/* Target notch on track */}
          <line x1="100" y1="14" x2="100" y2="30" className="tick" transform={`rotate(${targetDeg} 100 100)`} />

          {/* Center frosted glass disc */}
          <circle cx="100" cy="100" r="57" className="dial-center-disc" />
          <text x="100" y="102" textAnchor="middle" className="big-n">
            <CountUp value={displayPct} decimals={0} suffix="%" />
          </text>
          <text x="100" y="123" textAnchor="middle" className="sm">
            {centerSub}
          </text>
        </svg>
      </div>
    </div>
  )
}

function BunkPips({ spare, need }) {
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

const SubjectCard = memo(function SubjectCard({ s, idx, color, spark, isOpen, onToggle, sim, onSimChange, goLog }) {
  const hasSim = sim.a > 0 || sim.m > 0
  const simStats = hasSim ? simulateSubject(s, sim) : s
  const sCond = simStats.cond
  const sAtt = simStats.att
  const sRemaining = simStats.remaining
  const sNeed = simStats.need
  const sSpare = simStats.spare
  const activePct = simStats.pct
  const isLow = activePct != null && activePct < s.target
  const adviceIcon = sNeed > sRemaining ? '✕' : sSpare > 0 ? '✓' : '!'

  const advice = sNeed > sRemaining
    ? `Can't reach ${s.target}% anymore`
    : sSpare > 0
      ? `Can miss ${sSpare} more`
      : sRemaining === 0 && sNeed === 0
        ? `Finished at ${activePct != null ? activePct.toFixed(1) : s.target}%`
        : sNeed === 0
          ? `Right on ${s.target}% target`
          : `Attend next ${sNeed}`

  return (
    <article
      className={`card sub interactive-card ${isOpen ? 'is-open' : ''} ${isLow ? 'is-low' : ''}`}
      style={{ '--sub-c': color, '--stagger': `${idx * 45}ms` }}
    >
      <button type="button" className="sub-toggle" onClick={onToggle} aria-expanded={isOpen}>
        <div className="sub-head">
          <h3><i style={{ background: color }} />{s.name}</h3>
          <span className="num mono" style={{ color: activePct == null ? 'var(--ink)' : isLow ? 'var(--bad)' : 'var(--good)' }}>
            <CountUp value={activePct} decimals={1} suffix="%" />
          </span>
        </div>
        <AttBar pct={activePct ?? 0} target={s.target} color={color} size="md" delay={idx * 45} />
        <Sparkline pts={spark} target={s.target} color={color} />
        <div className="sub-meta">
          <span className="mut">
            {sAtt}/{sCond} · min <b className="mono">{s.target}%</b> · {sRemaining} left
            {!hasSim && s.unmarked > 0 ? ` · ${s.unmarked} unmarked` : ''}
          </span>
          <span className={`advice ${sNeed > sRemaining ? 'bad' : sSpare > 0 ? 'good' : sNeed > 0 ? 'warn' : ''}`}>
            <span aria-hidden="true">{adviceIcon}</span> {advice}
          </span>
        </div>
        <BunkPips spare={sSpare} need={sNeed} />
      </button>

      {isOpen && (
        <div className="sub-drawer">
          <div className="drawer-row">
            <span>Quick simulate:</span>
            <div className="drawer-btns">
              <button type="button" onClick={() => onSimChange({ ...sim, a: sim.a + 1 })}>+1 Attend</button>
              <button type="button" onClick={() => onSimChange({ ...sim, m: sim.m + 1 })}>+1 Miss</button>
              {hasSim && <button type="button" className="ghost" onClick={() => onSimChange({ a: 0, m: 0 })}>Reset</button>}
            </div>
          </div>
          <button type="button" className="ghost drawer-go" onClick={() => goLog()}>Log in calendar →</button>
        </div>
      )}
    </article>
  )
})

function Overview({ y, season, tone, goLog }) {
  const today = iso(new Date())
  const st = useMemo(() => stats(y, today), [y, today])
  const { rows, all } = st
  const t = all.target
  const sparks = useMemo(() => subjectSparklines(y, today), [y, today])
  const streak = useMemo(() => attendanceStreak(y, today), [y, today])
  const unmarkedList = useMemo(() => unmarkedDays(y, today), [y, today])
  const [simAtt, setSimAtt] = useState(0)
  const [simMiss, setSimMiss] = useState(0)
  const [openSub, setOpenSub] = useState(null)
  const [subSims, setSubSims] = useState({})

  const todayClasses = useMemo(() => y.subjects.reduce((a, s) => a + conducted(y, today, s.id), 0), [y, today])
  const hr = new Date().getHours()
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'

  const summary = useMemo(() => overallSummary(st, { a: simAtt, m: simMiss }), [st, simAtt, simMiss])
  const { isSim, pct: displayPct, tone: statusTone, statusText, msg } = summary

  const R = 78, C = 2 * Math.PI * R, p = displayPct ?? 0, realP = all.pct ?? 0
  const statusIcon = statusTone === 'good' ? '✓' : statusTone === 'bad' ? '✕' : statusTone === 'warn' ? '!' : '•'

  const gridRef = useInViewPause()
  return (
    <section className="overview">
      <div className="hero card">
        <LightDial
          p={p}
          t={t}
          R={R}
          C={C}
          isSim={isSim}
          realP={realP}
          displayPct={displayPct}
          statusTone={statusTone}
          summary={summary}
        />

        <div className="hero-body">
          <div className="hero-top">
            <span className={`status-pill ${statusTone}`}>{statusIcon} {statusText}</span>
            {streak > 0 && <span className="status-pill streak">🔥 {streak}-day streak</span>}
            <span className="mut mono-tag">{greet} · {todayClasses > 0 ? `${todayClasses} classes today` : 'Off day today'}</span>
          </div>
          <h2 className="hero-title">{y.name}</h2>
          <p className="lead">{msg}</p>
          <dl className="facts">
            <div><dt>Attended</dt><dd className="mono">{all.att}</dd></div>
            <div><dt>Held so far</dt><dd className="mono">{all.cond}</dd></div>
            <div><dt>Left in year</dt><dd className="mono">{all.remaining}</dd></div>
            <div><dt>Year total</dt><dd className="mono">{all.total}</dd></div>
          </dl>

          {all.unmarked > 0 && (
            <div className="unmarked-warn" role="status">
              <span className="status-pill warn">! {all.unmarked} unmarked {all.unmarked === 1 ? 'class' : 'classes'}</span>
              <span className="mut">
                {unmarkedList.length} past {unmarkedList.length === 1 ? 'day has' : 'days have'} no log and {unmarkedList.length === 1 ? 'is' : 'are'} excluded from percentages.
              </span>
              <button type="button" className="ghost" onClick={() => goLog(unmarkedList[0])}>
                Fill {unmarkedList[0]} →
              </button>
            </div>
          )}

          <div className="sim-bar">
            <span className="sim-title">What-if simulator:</span>
            <div className="sim-ctrls">
              <label>
                Attend
                <Step v={simAtt} min={0} max={Math.max(20, all.remaining)} label="simulate attend" set={setSimAtt} />
              </label>
              <label>
                Miss
                <Step v={simMiss} min={0} max={Math.max(20, all.remaining)} label="simulate miss" set={setSimMiss} />
              </label>
              {isSim && (
                <button type="button" className="ghost sim-reset" onClick={() => { setSimAtt(0); setSimMiss(0) }}>Reset</button>
              )}
            </div>
          </div>

          {all.cond === 0 && (
            <div className="acts">
              <button type="button" className="big" onClick={goLog}>Log today’s classes</button>
            </div>
          )}
        </div>
      </div>

      <div ref={gridRef} className="grid">
        {rows.map((s, idx) => (
          <SubjectCard
            key={s.id}
            s={s}
            idx={idx}
            color={subjectColor(s, idx, season, tone)}
            spark={sparks[s.id]}
            isOpen={openSub === s.id}
            onToggle={() => setOpenSub(openSub === s.id ? null : s.id)}
            sim={subSims[s.id] || { a: 0, m: 0 }}
            onSimChange={(next) => setSubSims({ ...subSims, [s.id]: next })}
            goLog={goLog}
          />
        ))}
      </div>
    </section>
  )
}

function Log({ y, season, tone, date, setDate, appEl, onSave }) {
  const [ym, setYm] = useState(date.slice(0, 7))
  const [calDir, setCalDir] = useState(1)
  const [sheetOpen, setSheetOpen] = useState(false)
  const isSheetMode = useMediaQuery('(max-width: 820px)')
  useEffect(() => {
    const nextYm = date.slice(0, 7)
    if (nextYm !== ym) {
      setCalDir(nextYm >= ym ? 1 : -1)
      setYm(nextYm)
    }
  }, [date])

  useEffect(() => {
    if (!sheetOpen || !isSheetMode) return undefined
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setSheetOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [sheetOpen, isSheetMode])
  const first = parse(ym + '-01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: n }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth(), i + 1)))]
  const today = iso(new Date())
  const shift = (k) => {
    setCalDir(k)
    const d = new Date(first.getFullYear(), first.getMonth() + k, 1)
    setYm(iso(d).slice(0, 7))
  }
  const jumpToday = () => {
    setCalDir(today.slice(0, 7) >= ym ? 1 : -1)
    setDate(today)
    setYm(today.slice(0, 7))
    setSheetOpen(true)
  }

  const cls = (d) => {
    if (d < y.start || d > y.end) return 'out'
    const r = y.records[d], held = y.subjects.reduce((a, s) => a + conducted(y, d, s.id), 0)
    if (r?.status === 'holiday' || (!r && holidayOn(y, d))) return 'hol'
    if (logged(r) && held > 0) return 'done'
    if (held === 0 && r?.status !== 'working') return 'hol'
    if (logged(r)) return 'done'
    return held > 0 && d <= today ? 'due' : ''
  }

  const sheetNodes = (
    <>
      {sheetOpen && <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
      <DayEditor
        key={date + JSON.stringify(y.records[date] || 0)}
        y={y}
        season={season}
        tone={tone}
        date={date}
        onSave={onSave}
        sheetOpen={sheetOpen}
        onCloseSheet={() => setSheetOpen(false)}
      />
    </>
  )

  return (
    <section className="log">
      <div className="card cal-card">
        <div className="mhead">
          <button type="button" className="ghost icon-btn" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
          <div className="mhead-mid">
            <b>{monthName(ym)}</b>
            {ym !== today.slice(0, 7) && today >= y.start && today <= y.end && (
              <button type="button" className="today-btn" onClick={jumpToday}>Today</button>
            )}
          </div>
          <button type="button" className="ghost icon-btn" onClick={() => shift(1)} aria-label="Next month">›</button>
        </div>
        <div className={`cal ${calDir > 0 ? 'cal-next' : 'cal-prev'}`} key={ym}>
          {'SMTWTFS'.split('').map((c, i) => <span key={i} className="dh">{c}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={'e' + i} />
            const st = cls(d)
            const info = st === 'out' ? { held: 0, ratio: null, dots: [] } : daySummary(y, d)
            const style = info.ratio != null ? { '--heat': `${Math.round(14 + info.ratio * 34)}%` } : undefined
            return (
              <button
                key={d}
                type="button"
                disabled={st === 'out'}
                style={style}
                className={`${st} ${d === date ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                onClick={() => { setDate(d); setSheetOpen(true) }}
                title={info.held > 0 ? `${info.held} classes` : 'Holiday / Off'}
              >
                <span>{+d.slice(8)}</span>
                {info.dots.length > 0 && st !== 'hol' && (
                  <span className="cal-dots" aria-hidden="true">
                    {info.dots.map((s) => (
                      <em key={s.id} style={{ background: subjectColor(s, y.subjects.indexOf(s), season, tone) }} />
                    ))}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="cal-foot">
          <p className="legend mut"><i className="done" /> Logged <i className="due" /> Needs log <i className="hol" /> Holiday / Off</p>
          <button type="button" className="ghost sheet-fab" onClick={() => setSheetOpen(true)}>
            Edit {parse(date).toLocaleDateString('en', { day: 'numeric', month: 'short' })}
          </button>
        </div>
      </div>

      {isSheetMode && appEl ? createPortal(sheetNodes, appEl) : sheetNodes}
    </section>
  )
}

function Step({ v, set, min, max, label }) {
  return (
    <span className="step">
      <button type="button" aria-label={`Less ${label}`} disabled={v <= min} onClick={() => set(v - 1)}>−</button>
      <output>{v}</output>
      <button type="button" aria-label={`More ${label}`} disabled={v >= max} onClick={() => set(v + 1)}>+</button>
    </span>
  )
}

function DayEditor({ y, season, tone, date, onSave, sheetOpen, onCloseSheet }) {
  const today = iso(new Date())
  const isFuture = date > today
  const r0 = y.records[date] || {}
  const [status, setStatus] = useState(r0.status || 'normal')
  const [cond, setCond] = useState(r0.cond || {})
  const [att, setAtt] = useState(isFuture ? {} : (r0.att || {}))
  const hasSnapshot = Boolean(r0.condSnapshot && Object.keys(cond).length > 0 && status !== 'holiday')
  const eff = { ...y, records: { ...y.records, [date]: { status, cond, ...(hasSnapshot ? { condSnapshot: true } : {}) } } }
  const rows = y.subjects.map((s, idx) => ({ s, idx, c: conducted(eff, date, s.id) })).filter((x) => x.c > 0 || cond[x.s.id] != null)
  const hol = holidayOn(y, date)
  const noScheduledSubjects = isUnscheduledHoliday(y, date)
  const weekdayLong = parse(date).toLocaleDateString('en', { weekday: 'long' })
  const a = (s, c) => Math.min(att[s.id] ?? c, c)
  const commit = (e) => {
    if (isFuture) {
      if (status === 'holiday') {
        onSave(date, { status: 'holiday' }, e?.currentTarget)
      } else if (status === 'working' || Object.keys(cond).length > 0) {
        onSave(date, { status, ...(Object.keys(cond).length > 0 ? { cond } : {}) }, e?.currentTarget)
      } else {
        onSave(date, null, e?.currentTarget)
      }
      return
    }
    if (status === 'holiday') {
      onSave(date, { status: 'holiday' }, e?.currentTarget)
      return
    }
    const o = {}
    const nextCond = { ...cond }
    rows.forEach(({ s, c }) => {
      nextCond[s.id] = c
      o[s.id] = a(s, c)
    })
    onSave(date, { status, cond: nextCond, att: o }, e?.currentTarget)
  }

  return (
    <div className={`card day ${sheetOpen ? 'is-sheet-open' : ''}`}>
      <div className="sheet-handle" aria-hidden="true" />
      <div className="day-head">
        <h3>{parse(date).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <div className="day-head-badges">
          {hol && <span className="status-pill neutral">Public holiday: {hol.name}</span>}
          {!hol && noScheduledSubjects && status !== 'holiday' && <span className="status-pill neutral">Off day · Holiday</span>}
          <button type="button" className="ghost sheet-close" onClick={onCloseSheet} aria-label="Close day editor">Done</button>
        </div>
      </div>

      <div className="seg day-seg">
        {[['normal', 'Regular day'], ['holiday', 'Holiday'], ['working', 'Working day']].map(([k, l]) => (
          <button key={k} type="button" className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
        ))}
      </div>

      {isFuture && (
        <p className="mut">Future date — you can mark it as a holiday or working day, and log attendance once the day arrives.</p>
      )}
      {status === 'holiday' && <p className="mut">Marked as a holiday — 0 classes counted for this date.</p>}
      {status !== 'holiday' && rows.length === 0 && noScheduledSubjects && (
        <p className="mut">No subjects are scheduled on {weekdayLong}s, so this day is treated as a holiday (like weekends). Add an extra session below if a makeup class took place.</p>
      )}
      {status !== 'holiday' && rows.length === 0 && !noScheduledSubjects && hol && (
        <p className="mut">Public holiday ({hol.name}). Switch to “Working day” above if classes were held.</p>
      )}

      {rows.map(({ s, idx, c }) => (
        <div className="row day-row" key={s.id}>
          <span className="sub-label"><i style={{ background: subjectColor(s, idx, season, tone) }} />{s.name}</span>
          <div className="steppers">
            <label>Held<Step v={c} min={0} max={12} label="held" set={(v) => { setCond({ ...cond, [s.id]: v }); setAtt({ ...att, [s.id]: Math.min(a(s, c), v) }) }} /></label>
            {!isFuture && (
              <label>Attended<Step v={a(s, c)} min={0} max={c} label="attended" set={(v) => setAtt({ ...att, [s.id]: v })} /></label>
            )}
          </div>
        </div>
      ))}

      {status !== 'holiday' && (
        <div className="extra-row">
          <select value="" onChange={(e) => e.target.value && setCond({ ...cond, [e.target.value]: (conducted(eff, date, e.target.value) || 0) + 1 })} aria-label="Add extra session">
            <option value="">+ Add extra class / hour…</option>
            {y.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}

      <div className="acts">
        <button type="button" className="big" onClick={commit}>{isFuture ? 'Save day mark' : 'Save day'}</button>
        {!isFuture && rows.length > 0 && (
          <button
            type="button"
            className="ghost"
            onClick={(e) => {
              setAtt(Object.fromEntries(rows.map(({ s, c }) => [s.id, c])))
              spawnSparkles(e.currentTarget)
            }}
          >
            All attended
          </button>
        )}
        {y.records[date] && <button type="button" className="ghost" onClick={() => onSave(date, null)}>Clear</button>}
      </div>
    </div>
  )
}

function Reports({ y, season, tone, notify }) {
  const months = [...new Set(days(y).map((d) => d.slice(0, 7)))]
  const cur = iso(new Date()).slice(0, 7)
  const [ym, setYm] = useState(months.includes(cur) ? cur : months[0])
  const rows = tally(y, (d) => d.startsWith(ym)), c = rows.reduce((a, r) => a + r.cond, 0), a = rows.reduce((q, r) => q + r.att, 0)
  const overallPct = c ? (a / c) * 100 : null

  const repRef = useInViewPause()
  const csv = () => {
    const body = [
      ['Subject', 'Min %', 'Held', 'Attended', 'Percent'].map(csvCell).join(','),
      ...rows.map((r) =>
        [
          csvCell(r.name),
          csvCell(`${subjectTarget(y, r)}%`),
          r.cond,
          r.att,
          r.cond ? ((r.att / r.cond) * 100).toFixed(1) : '',
        ].join(',')
      ),
      [
        csvCell('Overall'),
        csvCell(`${y.target || 75}%`),
        c,
        a,
        c ? ((a / c) * 100).toFixed(1) : '',
      ].join(','),
    ].join('\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    const l = document.createElement('a')
    l.href = url
    l.download = `${y.name}-${ym}.csv`
    l.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section ref={repRef} className="card rep">
      <div className="rep-head">
        <div className="acts" style={{ marginTop: 0 }}>
          <select aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>
          <button type="button" className="ghost" onClick={csv}>Download CSV</button>
          <button type="button" className="ghost" onClick={() => notify(`${monthName(ym)} report`, c ? `Attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.')}>Send notification</button>
        </div>
        <div className="rep-kpis">
          <span className="kpi-chip">Held <b>{c}</b></span>
          <span className="kpi-chip">Attended <b>{a}</b></span>
          <span className="kpi-chip">Month <b>{pct(overallPct)}</b></span>
        </div>
      </div>

      <div className="rep-bars">
        {rows.map((r, idx) => {
          const p = r.cond ? (r.att / r.cond) * 100 : 0
          const target = subjectTarget(y, r)
          const col = subjectColor(r, idx, season, tone)
          return (
            <div key={r.id} className="rep-bar-row">
              <span className="rep-bar-lbl"><i style={{ background: col }} />{r.name}</span>
              <AttBar pct={p} target={target} color={col} size="md" delay={idx * 35} />
              <span className="mono rep-bar-val">{r.cond ? pct(p) : '–'}</span>
            </div>
          )
        })}
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Subject</th><th>Min %</th><th>Held</th><th>Attended</th><th>Percent</th></tr></thead>
          <tbody>
            {rows.map((r, idx) => {
              const p = r.cond ? (r.att / r.cond) * 100 : null
              const target = subjectTarget(y, r)
              return (
                <tr key={r.id}>
                  <td data-label="Subject"><i style={{ background: subjectColor(r, idx, season, tone) }} />{r.name}</td>
                  <td data-label="Min %" className="mono mut">{target}%</td>
                  <td data-label="Held" className="mono">{r.cond}</td>
                  <td data-label="Attended" className="mono">{r.att}</td>
                  <td data-label="Percent" className="mono" style={{ color: p == null ? 'var(--mut)' : p < target ? 'var(--bad)' : 'var(--good)' }}>{pct(p)}</td>
                </tr>
              )
            })}
            <tr className="tot">
              <td data-label="Subject">Overall</td>
              <td data-label="Min %" className="mono">{y.target || 75}%</td>
              <td data-label="Held" className="mono">{c}</td>
              <td data-label="Attended" className="mono">{a}</td>
              <td data-label="Percent" className="mono">{pct(overallPct)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {c === 0 && <p className="mut">Nothing logged for this month yet.</p>}
    </section>
  )
}

function NotificationCenter({ year, notifications, muteCelebrations, onToggleMute, onMarkAllRead, onClear, onOpenDate, onClose }) {
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const today = iso(new Date())
  const st = useMemo(() => (year ? stats(year, today) : null), [year, today])
  const recoveryPlans = useMemo(() => {
    if (!year || !st) return []
    return st.rows
      .filter((r) => r.cond > 0 && r.pct < r.target && r.need > 0 && r.need <= r.remaining)
      .map((r) => ({ row: r, plan: computeRecoveryPlan(year, r, today) }))
  }, [year, st, today])
  const unmarked = useMemo(() => (year ? unmarkedDays(year, today) : []), [year, today])

  return (
    <>
      <div className="sheet-backdrop notif-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="card notif-modal" role="dialog" aria-modal="true" aria-label="Notification centre">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="settings-head">
          <h3>Notification centre</h3>
          <button type="button" className="ghost" onClick={onClose}>Done</button>
        </div>

        <label className="settings-check">
          <input type="checkbox" checked={muteCelebrations} onChange={onToggleMute} />
          <span>Mute celebrations &amp; confetti</span>
        </label>

        {(unmarked.length > 0 || recoveryPlans.length > 0) && (
          <div className="notif-insights">
            <h4>Active suggestions</h4>
            {unmarked.length > 0 && (
              <div className="notif-item notif-warn">
                <span className="notif-sev" aria-label="Warning">! Warning</span>
                <div className="notif-copy">
                  <strong>{unmarked.length} unmarked past {unmarked.length === 1 ? 'day' : 'days'}</strong>
                  <span className="mut small-note">Start logging at {unmarked[0]} so percentages stay accurate.</span>
                </div>
                <button type="button" className="ghost" onClick={() => onOpenDate(unmarked[0])}>Fill {unmarked[0]} →</button>
              </div>
            )}
            {recoveryPlans.map(({ row, plan }) => (
              <div key={row.id} className="notif-item notif-info">
                <span className="notif-sev" aria-label="Recovery plan">→ Plan</span>
                <div className="notif-copy">
                  <strong>{row.name}: attend next {row.need}</strong>
                  <span className="mut small-note">
                    {plan?.expectedDate ? `Expected back at ${row.target}% by ${plan.expectedDate}.` : `Need ${row.need} more to reach ${row.target}%.`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="notif-head-row">
          <h4>Recent alerts</h4>
          {notifications.length > 0 && (
            <div className="notif-hdr-btns">
              <button type="button" className="ghost" onClick={onMarkAllRead}>Mark all read</button>
              <button type="button" className="ghost" onClick={onClear}>Clear</button>
            </div>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="mut small-note">No alerts or milestones recorded yet.</p>
        ) : (
          <div className="notif-list">
            {notifications.map((item) => (
              <div key={item.id} className={`notif-item notif-${item.severity || 'info'} ${item.read ? 'is-read' : ''}`}>
                <span className="notif-sev" aria-hidden="true">{item.icon || 'ℹ'}</span>
                <div className="notif-copy">
                  <strong>{item.title}</strong>
                  <span className="mut small-note">{item.body}</span>
                  {item.ts && <span className="mut tiny-ts">{new Date(item.ts).toLocaleString()}</span>}
                </div>
                {item.actionDate && (
                  <button type="button" className="ghost" onClick={() => onOpenDate(item.actionDate)}>Open</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

function ShareModal({ user, year, onClose }) {
  const [shares, setShares] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [err, setErr] = useState('')
  const [copiedId, setCopiedId] = useState(null)

  const refreshShares = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const list = await listMyShares(user.uid)
      setShares(list)
      setActiveId((prev) => prev || list[0]?.id || null)
    } catch (e) {
      setErr(e?.message || 'Could not load your share links.')
    } finally {
      setLoading(false)
    }
  }, [user.uid])

  useEffect(() => {
    void refreshShares()
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [refreshShares, onClose])

  const onCreate = async () => {
    setCreating(true)
    setErr('')
    try {
      const created = await createShare(user.uid, year)
      setShares((prev) => [created, ...prev])
      setActiveId(created.id)
    } catch (e) {
      setErr(e?.message || 'Could not create share link.')
    } finally {
      setCreating(false)
    }
  }

  const onDelete = async (id) => {
    setErr('')
    try {
      await deleteShare(id)
      setShares((prev) => {
        const next = prev.filter((s) => s.id !== id)
        if (activeId === id) setActiveId(next[0]?.id || null)
        return next
      })
    } catch (e) {
      setErr(e?.message || 'Could not delete share link.')
    }
  }

  const activeShare = shares.find((s) => s.id === activeId)
  const activeUrl = activeShare ? shareUrlFor(activeShare.id) : ''

  const copyUrl = async (id) => {
    try {
      await navigator.clipboard.writeText(shareUrlFor(id))
      setCopiedId(id)
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000)
    } catch {}
  }

  const nativeShare = async () => {
    if (!activeShare || typeof navigator === 'undefined' || !navigator.share) return
    try {
      await navigator.share({
        title: `${activeShare.year?.name || 'Academic Year'} — Attendance Tracker`,
        text: 'Import our class schedule, subjects, and holidays into Attendance Tracker.',
        url: activeUrl,
      })
    } catch {}
  }

  return (
    <>
      <div className="sheet-backdrop share-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="card share-modal" role="dialog" aria-modal="true" aria-label="Share academic structure">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="settings-head">
          <h3>Share academic structure</h3>
          <button type="button" className="ghost" onClick={onClose}>Done</button>
        </div>
        <p className="mut small-note">
          Shares only <b>{year.name}</b>’s term dates, target %, subjects, weekly timetable, and holidays — never your attendance records, email, or preferences.
        </p>

        <div className="acts" style={{ marginTop: 0 }}>
          <button type="button" className="big" disabled={creating} onClick={onCreate}>
            {creating ? 'Creating link…' : `Create link for ${year.name}`}
          </button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}

        {activeShare && (
          <div className="share-active-box">
            <label>
              Share link
              <input readOnly value={activeUrl} onFocus={(e) => e.target.select()} />
            </label>
            <div className="acts" style={{ marginTop: 6 }}>
              <button type="button" onClick={() => copyUrl(activeShare.id)}>
                {copiedId === activeShare.id ? '✓ Copied link' : 'Copy link'}
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button type="button" className="ghost" onClick={nativeShare}>Share…</button>
              )}
            </div>
            <QrCode value={activeUrl} />
          </div>
        )}

        <div className="share-list">
          <h4>Your shared links</h4>
          {loading ? (
            <p className="mut small-note">Loading your links…</p>
          ) : shares.length === 0 ? (
            <p className="mut small-note">No active share links yet.</p>
          ) : (
            shares.map((s) => (
              <div key={s.id} className={`share-item ${s.id === activeId ? 'is-selected' : ''}`}>
                <div className="share-item-meta">
                  <strong>{s.year?.name || 'Academic year'}</strong>
                  <span className="mut small-note">
                    {(s.year?.subjects || []).length} subjects · {s.createdAtMs ? new Date(s.createdAtMs).toLocaleDateString() : 'Just now'}
                  </span>
                </div>
                <div className="share-item-btns">
                  <button type="button" className="ghost" onClick={() => setActiveId(s.id)}>QR / Link</button>
                  <button type="button" className="ghost" onClick={() => copyUrl(s.id)}>
                    {copiedId === s.id ? '✓' : 'Copy'}
                  </button>
                  <button type="button" className="ghost share-del" aria-label={`Delete share link for ${s.year?.name || 'year'}`} onClick={() => onDelete(s.id)}>Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  )
}

function SharePreview({ shareId, valid, user, season, tone, onImport, onDismiss }) {
  const [state, setState] = useState({ status: valid ? 'loading' : 'invalid', share: null, err: '' })
  const [mode, setMode] = useState('in')

  useEffect(() => {
    if (!valid) {
      setState({ status: 'invalid', share: null, err: '' })
      return
    }
    let cancelled = false
    setState({ status: 'loading', share: null, err: '' })
    getShare(shareId)
      .then((res) => {
        if (cancelled) return
        setState({ status: res.status, share: res.share || null, err: '' })
      })
      .catch((e) => {
        if (cancelled) return
        setState({ status: 'error', share: null, err: e?.message || 'Could not load shared structure.' })
      })
    return () => { cancelled = true }
  }, [shareId, valid])

  const y = state.share?.year
  const subjectById = new Map((y?.subjects || []).map((s, idx) => [s.id, { ...s, idx }]))

  return (
    <main className="login-wrap page-enter">
      <div className="share-preview-shell">
        <section className="card share-preview-card">
          {state.status === 'loading' && (
            <>
              <span className="pill-tag">Shared Timetable</span>
              <h2>Loading shared structure…</h2>
              <p className="mut">Fetching subjects, weekly schedule, and holidays.</p>
            </>
          )}

          {(state.status === 'invalid' || state.status === 'missing') && (
            <>
              <span className="status-pill bad">✕ Unavailable</span>
              <h2>Share link not found</h2>
              <p className="mut">This share link is invalid or has been deleted by its owner.</p>
              <div className="acts">
                <button type="button" className="big" onClick={onDismiss}>Go to Attendance Tracker</button>
              </div>
            </>
          )}

          {state.status === 'unsupported' && (
            <>
              <span className="status-pill warn">! Update required</span>
              <h2>Newer share format (v{state.share?.schemaVersion})</h2>
              <p className="mut">This link was created by a newer version of Attendance Tracker. Refresh the app to open it.</p>
              <div className="acts">
                <button type="button" className="big" onClick={() => window.location.reload()}>Refresh page</button>
                <button type="button" className="ghost" onClick={onDismiss}>Go to Attendance Tracker</button>
              </div>
            </>
          )}

          {state.status === 'error' && (
            <>
              <span className="status-pill bad">✕ Error</span>
              <h2>Couldn’t load share link</h2>
              <p className="mut">{state.err}</p>
              <div className="acts">
                <button type="button" className="big" onClick={() => window.location.reload()}>Retry</button>
                <button type="button" className="ghost" onClick={onDismiss}>Go to Attendance Tracker</button>
              </div>
            </>
          )}

          {state.status === 'ok' && y && (
            <>
              <div className="preview-top">
                <span className="pill-tag">Shared Academic Structure</span>
                <span className="mut mono-tag">Target {y.target || 75}%</span>
              </div>
              <h2>{y.name}</h2>
              <p className="mut">{y.start} to {y.end} · {(y.subjects || []).length} subjects · {(y.holidays || []).length} holidays</p>

              <div className="chips">
                {(y.subjects || []).map((s, idx) => (
                  <span key={s.id} className="chip">
                    <i style={{ background: subjectColor(s, idx, season, tone) }} />
                    <span>{s.name}</span>
                    {s.minPct != null && <span className="mut mono">{s.minPct}%</span>}
                  </span>
                ))}
              </div>

              <div className="share-sched-preview">
                {DOW.map(([d, shortName]) => {
                  const entries = (y.schedule?.[d] || y.schedule?.[String(d)] || [])
                    .map((item) => ({ id: scheduleSid(item), hours: scheduleHours(item), sub: subjectById.get(scheduleSid(item)) }))
                    .filter((e) => e.sub)
                  return (
                    <div key={d} className="share-sched-day">
                      <b>{shortName}</b>
                      <span className="mut">
                        {entries.length === 0 ? 'Off' : entries.map((e) => `${e.sub.name} (${e.hours}h)`).join(', ')}
                      </span>
                    </div>
                  )
                })}
              </div>

              {user === undefined ? (
                <p className="mut">Checking sign-in status…</p>
              ) : user ? (
                <div className="acts">
                  <button type="button" className="big" onClick={() => onImport(y)}>Customize &amp; import year</button>
                  <button type="button" className="ghost" onClick={onDismiss}>Not now</button>
                </div>
              ) : (
                <div className="share-signin-box">
                  <h3>Sign in to import this year</h3>
                  <p className="mut small-note">You can edit subjects, electives, lab durations, and holidays before saving.</p>
                  <AuthForm mode={mode} setMode={setMode} pendingShareId={shareId} />
                  <button type="button" className="ghost full-btn" style={{ marginTop: 8 }} onClick={onDismiss}>Back to main page</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}

function Setup({ y, initialDraft = null, season, tone, onSave, onCancel }) {
  const [f, setF] = useState(() => (
    initialDraft
      ? structuredClone(initialDraft)
      : y
        ? structuredClone(migrateRecordsBeforeScheduleEdit(y))
        : { id: uid(), name: '', start: '', end: '', target: 75, subjects: [], schedule: {}, holidays: [], records: {} }
  ))
  const [sub, setSub] = useState('')
  const [subMin, setSubMin] = useState('')
  const [hd, setHd] = useState('')
  const [hn, setHn] = useState('')
  const [durs, setDurs] = useState({})
  const [step, setStep] = useState(0)

  const set = (k, v) => setF((o) => ({ ...o, [k]: v }))
  const targetNum = Number(f.target)
  const validTarget = f.target !== '' && Number.isFinite(targetNum) && targetNum >= 1 && targetNum <= 100
  const valid = Boolean(f.name.trim() && f.start && f.end && f.start < f.end && f.subjects.length > 0 && validTarget)
  const total = f.start && f.end && f.start < f.end
    ? days(f).reduce((a, d) => a + f.subjects.reduce((q, s) => q + conducted(f, d, s.id), 0), 0)
    : 0

  const addSubject = () => {
    if (!sub.trim()) return
    const parsedMin = Number(subMin)
    const minPct = Number.isFinite(parsedMin) && parsedMin >= 1 && parsedMin <= 100 ? parsedMin : null
    set('subjects', [
      ...f.subjects,
      { id: uid(), name: sub.trim(), color: COLORS[f.subjects.length % COLORS.length], ...(minPct ? { minPct } : {}) },
    ])
    setSub('')
    setSubMin('')
  }

  const updateSubjectMin = (sid, raw) => {
    const val = raw === '' ? null : Math.max(1, Math.min(100, Number(raw)))
    set('subjects', f.subjects.map((s) => {
      if (s.id !== sid) return s
      if (val == null || Number.isNaN(val)) {
        const { minPct: _, ...rest } = s
        return rest
      }
      return { ...s, minPct: val }
    }))
  }

  const removeSubject = (sid) => {
    setF((o) => ({
      ...o,
      subjects: o.subjects.filter((x) => x.id !== sid),
      schedule: Object.fromEntries(
        Object.entries(o.schedule).map(([k, v]) => [k, v.filter((item) => scheduleSid(item) !== sid)])
      ),
    }))
  }

  const addScheduleEntry = (d, sid) => {
    if (!sid) return
    const hours = durs[d] || 1
    set('schedule', {
      ...f.schedule,
      [d]: [...(f.schedule[d] || []), { id: sid, hours }],
    })
  }

  const setEntryHours = (d, idx, nextHours) => {
    const h = Math.max(1, Math.min(8, nextHours))
    set('schedule', {
      ...f.schedule,
      [d]: (f.schedule[d] || []).map((item, j) => (j === idx ? { id: scheduleSid(item), hours: h } : item)),
    })
  }

  const addNational = () => {
    const out = [...f.holidays]
    for (let yr = +f.start.slice(0, 4); yr <= +f.end.slice(0, 4); yr++)
      [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti'], ['12-25', 'Christmas']].forEach(([md, name]) => {
        const d = `${yr}-${md}`
        if (d >= f.start && d <= f.end && !out.some((h) => h.date === d)) out.push({ date: d, name })
      })
    set('holidays', out.sort((a, b) => a.date.localeCompare(b.date)))
  }

  const offWeekdays = DOW.filter(([d]) => scheduledForDay(f, d).filter((e) => f.subjects.some((s) => s.id === e.id)).length === 0).length
  const WIZARD_STEPS = [
    ['01', 'Term dates'],
    ['02', 'Subjects'],
    ['03', 'Schedule'],
    ['04', 'Holidays'],
  ]

  return (
    <section className="setup">
      <div className="card wizard-bar">
        <div className="wizard-steps" role="tablist" aria-label="Setup steps">
          {WIZARD_STEPS.map(([num, label], i) => (
            <button
              key={num}
              type="button"
              role="tab"
              aria-selected={step === i}
              className={`wizard-step ${step === i ? 'is-active' : ''} ${i < step ? 'is-done' : ''}`}
              onClick={() => setStep(i)}
            >
              <span className="sec-num">{num}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="wizard-track" aria-hidden="true">
          <span style={{ width: `${((step + 1) / WIZARD_STEPS.length) * 100}%` }} />
        </div>
      </div>

      {step === 0 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">01</span>
            <div>
              <h2>{y ? 'Edit academic year' : initialDraft ? 'Customize imported year' : 'Set up your academic year'}</h2>
              <p className="mut">Define your semester window and default attendance target.</p>
            </div>
          </div>
          <div className="f2">
            <label>Name<input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="2026–27, Semester 3" /></label>
            <label>Default target %<input type="number" min="1" max="100" value={f.target} onChange={(e) => set('target', e.target.value === '' ? '' : Number(e.target.value))} /></label>
            <label>Starts<input type="date" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label>Ends<input type="date" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          {!validTarget && <p className="err" role="alert">Default target % must be between 1 and 100.</p>}
        </div>
      )}

      {step === 1 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">02</span>
            <div>
              <h3>Subjects &amp; Minimum Percentage</h3>
              <p className="mut">Add courses and optionally override each subject’s minimum attendance % (defaults to {f.target || 75}%).</p>
            </div>
          </div>
          <div className="chips subject-chips">
            {f.subjects.map((s, idx) => (
              <span key={s.id} className="chip subject-chip">
                <i style={{ background: subjectColor(s, idx, season, tone) }} />
                <span className="chip-name">{s.name}</span>
                <label className="min-inline">
                  <span>Min</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    aria-label={`Minimum percentage for ${s.name}`}
                    value={s.minPct ?? ''}
                    placeholder={String(f.target || 75)}
                    onChange={(e) => updateSubjectMin(s.id, e.target.value)}
                  />
                  <span>%</span>
                </label>
                <button type="button" className="rm-btn" aria-label={`Remove ${s.name}`} onClick={() => removeSubject(s.id)}>×</button>
              </span>
            ))}
          </div>
          <div className="acts subject-add-acts">
            <input
              value={sub}
              onChange={(e) => setSub(e.target.value)}
              placeholder="Subject name (e.g. Data Structures)"
              onKeyDown={(e) => e.key === 'Enter' && addSubject()}
            />
            <input
              className="min-pct-input"
              type="number"
              min="1"
              max="100"
              aria-label="Subject minimum percentage"
              value={subMin}
              onChange={(e) => setSubMin(e.target.value)}
              placeholder={`Min % (${f.target || 75})`}
              onKeyDown={(e) => e.key === 'Enter' && addSubject()}
            />
            <button type="button" disabled={!sub.trim()} onClick={addSubject}>Add subject</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">03</span>
            <div>
              <h3>Weekly schedule</h3>
              <p className="mut">Pick a class duration when adding each subject (1 hr = 1 class, 2 hr = 2 classes). Weekdays with no subjects added are treated as holidays, just like weekends.</p>
            </div>
          </div>

          <div className="sched-list">
            {DOW.map(([d, shortName, fullName]) => {
              const entries = (f.schedule[d] || [])
                .map((item, idx) => ({ idx, id: scheduleSid(item), hours: scheduleHours(item), subObj: f.subjects.find((x) => x.id === scheduleSid(item)) }))
                .filter((e) => e.subObj)
              const dayClasses = entries.reduce((sum, e) => sum + e.hours, 0)
              const selectedDur = durs[d] || 1

              return (
                <div className={`sched-row ${entries.length === 0 ? 'is-off' : ''}`} key={d}>
                  <div className="sched-day">
                    <b title={fullName}>{shortName}</b>
                    {entries.length === 0
                      ? <span className="day-badge off">Holiday · Off</span>
                      : <span className="day-badge">{dayClasses} {dayClasses === 1 ? 'class' : 'classes'}</span>}
                  </div>

                  <div className="sched-chips">
                    {entries.length === 0 ? (
                      <span className="mut small-note">No subjects added — treated as a holiday</span>
                    ) : (
                      entries.map(({ idx, hours, subObj }) => (
                        <span key={idx} className="chip sched-chip">
                          <i style={{ background: subjectColor(subObj, f.subjects.indexOf(subObj), season, tone) }} />
                          <span className="chip-name">{subObj.name}</span>
                          <span className="dur-pill" title={`${hours} hr = ${hours} ${hours === 1 ? 'class' : 'classes'}`}>
                            <button type="button" aria-label={`Decrease duration for ${subObj.name} on ${fullName}`} disabled={hours <= 1} onClick={() => setEntryHours(d, idx, hours - 1)}>−</button>
                            <span>{hours}h</span>
                            <button type="button" aria-label={`Increase duration for ${subObj.name} on ${fullName}`} disabled={hours >= 8} onClick={() => setEntryHours(d, idx, hours + 1)}>+</button>
                          </span>
                          <button type="button" className="rm-btn" aria-label={`Remove ${subObj.name} on ${fullName}`} onClick={() => set('schedule', { ...f.schedule, [d]: (f.schedule[d] || []).filter((_, j) => j !== idx) })}>×</button>
                        </span>
                      ))
                    )}
                  </div>

                  <div className="sched-add">
                    <select
                      className="dur-sel"
                      aria-label={`Class duration for ${fullName}`}
                      value={selectedDur}
                      onChange={(e) => setDurs({ ...durs, [d]: Number(e.target.value) })}
                      disabled={f.subjects.length === 0}
                    >
                      {DURATIONS.map((h) => (
                        <option key={h} value={h}>{h} hr ({h} {h === 1 ? 'class' : 'classes'})</option>
                      ))}
                    </select>
                    <select
                      className="sub-sel"
                      value=""
                      aria-label={`Add class on ${fullName}`}
                      disabled={f.subjects.length === 0}
                      onChange={(e) => addScheduleEntry(d, e.target.value)}
                    >
                      <option value="">+ Add subject…</option>
                      {f.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">04</span>
            <div>
              <h3>Public holidays</h3>
              <p className="mut">Exclude institutional or national breaks from your total class count.</p>
            </div>
          </div>
          <div className="acts holiday-acts">
            <input type="date" aria-label="Holiday date" value={hd} onChange={(e) => setHd(e.target.value)} />
            <input value={hn} aria-label="Holiday name" onChange={(e) => setHn(e.target.value)} placeholder="Holiday name" />
            <button type="button" disabled={!hd} onClick={() => { set('holidays', [...f.holidays, { date: hd, name: hn || 'Holiday' }].sort((a, b) => a.date.localeCompare(b.date))); setHd(''); setHn('') }}>Add</button>
            <button type="button" className="ghost" disabled={!f.start || !f.end} onClick={addNational}>Add national holidays</button>
          </div>
          <div className="chips">
            {f.holidays.map((h, i) => (
              <span key={`${h.date}-${i}`} className="chip">
                <span className="mono">{h.date.slice(5)}</span> {h.name}
                <button type="button" className="rm-btn" aria-label={`Remove ${h.name}`} onClick={() => set('holidays', f.holidays.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="acts sticky">
        <div className="sticky-meta">
          <b>{total} classes this year</b>
          <span className="mut">{7 - offWeekdays} active · {offWeekdays} holiday {offWeekdays === 1 ? 'day' : 'days'}/week</span>
        </div>
        <span className="sp" />
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>Cancel</button>}
        {step > 0 && <button type="button" className="ghost" onClick={() => setStep(step - 1)}>← Back</button>}
        {step < WIZARD_STEPS.length - 1 ? (
          <button type="button" className="big" onClick={() => setStep(step + 1)}>Next →</button>
        ) : (
          <button type="button" className="big" disabled={!valid} onClick={() => onSave({ ...f, name: f.name.trim(), target: Math.max(1, Math.min(100, Math.round(targetNum))) })}>Save academic year</button>
        )}
      </div>
    </section>
  )
}

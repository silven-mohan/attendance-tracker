import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from './services/firebase'
import { load, save, subscribeUser } from './services/persistence'
import {
  conducted,
  iso,
  logged,
  mergeUserData,
  migrateRecordsBeforeScheduleEdit,
  SEASONS,
  seasonFor,
  snapshotRecord,
  tally,
  timeOfDay,
  uid,
} from './domain/calc'
import { monthName, SEASON_META, TONE_CYCLE, TONE_LABEL } from './constants'
import { useMediaQuery } from './hooks/useMediaQuery'
import ErrorBoundary from './components/ErrorBoundary'
import { BrandMark } from './components/BrandMark'
import { SkeletonLoader } from './components/SkeletonLoader'
import { spawnSparkles } from './components/sparkles'
import ConfettiBurst from './components/ConfettiBurst'
import NotificationCenter from './components/NotificationCenter'
import ShareModal from './components/ShareModal'
import SettingsModal from './components/SettingsModal'
import Login from './screens/Login'
import Overview from './screens/Overview'
import Log from './screens/Log'
import Reports from './screens/Reports'
import Setup from './screens/Setup'
import SharePreview from './screens/SharePreview'
import { computePalette } from './scene/core/palettes'
import { applySceneVars, isTouchDevice, resolveEffectsMode } from './scene/core/effects'
import { buildImportedYear, extractShareRoute, isValidShareId } from './domain/share'
import { evaluateDailyChecks, evaluateSaveEvents } from './domain/events'

const Season = lazy(() => import('./scene/core/Season'))
const WeatherFooter = lazy(() => import('./scene/core/WeatherFooter'))

const EMPTY_DOC = { years: [], activeId: null, prefs: { season: 'auto', tone: 'auto' }, rev: 0 }

function AppInner() {
  const [user, setUser] = useState(undefined)
  const [data, setData] = useState(null)
  const [loadState, setLoadState] = useState('loading')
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
  const ref = useRef(data)
  const userRef = useRef(user)
  useEffect(() => {
    ref.current = data
    userRef.current = user
  }, [data, user])
  const baseRef = useRef(null)
  const dirtyRef = useRef(false)
  const saveGenRef = useRef(0)
  const timerRef = useRef(null)
  const inFlightRef = useRef(null)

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

  const year = data?.years.find((y) => y.id === data.activeId)
    || data?.years.find((y) => !y.archived)
    || data?.years[0]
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
    setToasts((t) => [...t, {
      id,
      title,
      body,
      go,
      severity,
      icon,
      actionLabel: opts.actionLabel || null,
      actionFn: opts.actionFn || null,
    }])
    setTimeout(() => setToasts((t) => t.filter((q) => q.id !== id)), 6200)
    if (severity === 'warn' || severity === 'bad') {
      setSrAlert(`${title}. ${body}`)
    }
    if (!opts.skipSystem) void showSystemNotification(title, body)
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

  // Evening prompt, tomorrow tip, unmarked-days reminder, and monthly report.
  useEffect(() => {
    if (!user || loadState !== 'ready') return undefined
    const tick = () => {
      const d = ref.current
      const y = d?.years.find((q) => q.id === d.activeId) || d?.years.find((q) => !q.archived) || d?.years[0]
      if (!y || y.archived) return
      const now = new Date(), today = iso(now)
      const reminderHour = Number.isFinite(Number(d?.prefs?.reminderHour)) ? Number(d.prefs.reminderHour) : 18
      const held = y.subjects.reduce((a, s) => a + conducted(y, today, s.id), 0)
      if (now.getHours() >= reminderHour && today >= y.start && today <= y.end && held > 0 && !logged(y.records[today]) && d.prefs.lastPrompt !== today) {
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

  if (shareRoute && user !== undefined) {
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

  const prepareDeleteAccount = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    dirtyRef.current = false
    saveGenRef.current += 1
    if (inFlightRef.current) {
      try {
        await inFlightRef.current
      } catch {}
    }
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

  const handleArchiveToggle = (yearId) => {
    patch((d) => {
      d.years = d.years.map((x) => (x.id === yearId ? { ...x, archived: !x.archived } : x))
      return d
    })
  }

  const handleDeleteYear = (yearId) => {
    patch((d) => {
      const remaining = d.years.filter((x) => x.id !== yearId)
      d.years = remaining
      if (d.activeId === yearId) {
        d.activeId = remaining.find((x) => !x.archived)?.id || remaining[0]?.id || null
      }
      return d
    })
    setSetup(null)
  }

  const saveDateAttendance = (d, r, btnEl) => {
    if (!year) return
    navigator.vibrate?.(12)
    const today = iso(new Date())
    const prevRec = year.records?.[d] ? structuredClone(year.records[d]) : null
    const clean = r ? snapshotRecord(year, d, r, today) : null
    const previewYear = structuredClone(year)
    if (clean) previewYear.records[d] = clean
    else delete previewYear.records[d]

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

    notify(
      clean ? `Saved ${d}` : `Cleared ${d}`,
      clean ? 'Attendance updated for this date.' : 'Day reset to unmarked.',
      undefined,
      {
        severity: clean ? 'good' : 'info',
        icon: clean ? '✓' : '↺',
        skipSystem: true,
        actionLabel: 'Undo',
        actionFn: () => {
          patch((n) => {
            const yObj = n.years.find((q) => q.id === year.id)
            if (!yObj) return n
            if (prevRec) yObj.records[d] = prevRec
            else delete yObj.records[d]
            return n
          })
        },
      }
    )

    if (evalRes.events.length > 0) {
      recordEvents(evalRes.events, d)
      if (!muteCelebrations && evalRes.celebration?.celebrate === 'confetti') {
        spawnSparkles(btnEl)
      }
    }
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
                  {data.years.map((y) => <option key={y.id} value={y.id}>{y.archived ? `${y.name} (Archived)` : y.name}</option>)}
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
              <button
                type="button"
                className="ghost settings-btn"
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
                aria-label="Settings and account"
                onClick={() => setSettingsOpen(true)}
              >
                ⚙ Settings
              </button>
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
              onArchiveToggle={setup === 'edit' && year ? () => handleArchiveToggle(year.id) : null}
              onDeleteYear={setup === 'edit' && year ? () => handleDeleteYear(year.id) : null}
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
                  onQuickSaveToday={saveDateAttendance}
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
                  onSave={saveDateAttendance}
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

      {settingsOpen && appEl && createPortal(
        <SettingsModal
          user={user}
          data={data}
          year={year}
          isMobileNav={isMobileNav}
          seasonControls={seasonControls}
          effectsControls={effectsControls}
          effectiveTone={effectiveTone}
          prefTone={prefTone}
          cycleTone={cycleTone}
          muteCelebrations={muteCelebrations}
          onToggleMute={toggleMuteCelebrations}
          askPerm={askPerm}
          onSwitchYear={(id) => patch((d) => { d.activeId = id; return d })}
          onToggleArchiveYear={handleArchiveToggle}
          onDeleteYear={handleDeleteYear}
          onRestoreBackup={(restored) => {
            patch((d) => ({ ...d, ...restored }))
            notify('Backup restored', `Loaded ${restored.years.length} academic ${restored.years.length === 1 ? 'year' : 'years'}.`, undefined, { severity: 'good', icon: '✓', skipSystem: true })
          }}
          onSetReminderHour={(hour) => patch((d) => { d.prefs.reminderHour = hour; return d })}
          onPrepareDeleteAccount={prepareDeleteAccount}
          onSignOut={handleSignOut}
          onClose={() => setSettingsOpen(false)}
        />,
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
              {t.actionLabel && t.actionFn && (
                <button type="button" onClick={() => { t.actionFn(); setToasts((x) => x.filter((q) => q.id !== t.id)) }}>{t.actionLabel}</button>
              )}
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

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  )
}

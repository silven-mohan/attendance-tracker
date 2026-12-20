// SPDX-License-Identifier: MIT

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { signOut } from 'firebase/auth'
import { auth } from './services/firebase'
import { requiresEmailVerification } from './services/authHelpers'
import { iso, migrateRecordsBeforeScheduleEdit, snapshotRecord, stats } from './domain/calc'
import { buildSampleWorkspace } from './domain/sampleData'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useUserSync } from './hooks/useUserSync'
import { usePreferences } from './hooks/usePreferences'
import { useNotifications } from './hooks/useNotifications'
import { SceneRuntimeProvider, useSceneRuntime } from './scene/core/SceneRuntimeContext'
import { spawnSparkles } from './components/sparkles'
import ErrorBoundary from './components/ErrorBoundary'
import { SkeletonLoader } from './components/SkeletonLoader'
import { EffectsControls, SeasonControls, TopHeader } from './components/TopHeader'
import { ToastStack } from './components/ToastStack'
import ConfettiBurst from './components/ConfettiBurst'
import { StatusBadge } from './components/ui/Primitives'
import Login from './screens/Login'
import Overview from './screens/Overview'
import Log from './screens/Log'
import Reports from './screens/Reports'
import SharePreview from './screens/SharePreview'
import { buildImportedYear, extractShareRoute, isValidShareId } from './domain/share'
import { evaluateSaveEvents } from './domain/events'

const Season = lazy(() => import('./scene/core/Season'))
const WeatherFooter = lazy(() => import('./scene/core/WeatherFooter'))
const Setup = lazy(() => import('./screens/Setup'))
const NotificationCenter = lazy(() => import('./components/NotificationCenter'))
const ShareModal = lazy(() => import('./components/ShareModal'))
const SettingsModal = lazy(() => import('./components/SettingsModal'))
const VerifyEmail = lazy(() => import('./components/VerifyEmail'))

function AppInner() {
  const {
    user,
    emailVerified,
    data: userData,
    dataRef: userDataRef,
    loadState,
    loadError,
    syncState,
    syncError,
    loadUserDoc,
    refreshAuthUser,
    commitSave,
    patch: userPatch,
    handleSignOut,
    prepareDeleteAccount,
  } = useUserSync()

  const [tab, setTab] = useState(() => {
    if (typeof window === 'undefined') return 'overview'
    const t = new URLSearchParams(window.location.search).get('tab')
    return t === 'log' || t === 'reports' || t === 'overview' ? t : 'overview'
  })
  const [date, setDate] = useState(() => {
    if (typeof window === 'undefined') return iso(new Date())
    const d = new URLSearchParams(window.location.search).get('date')
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : iso(new Date())
  })
  const [setup, setSetup] = useState(null)
  const [importDraft, setImportDraft] = useState(null)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [appEl, setAppEl] = useState(null)
  const [sceneReady, setSceneReady] = useState(false)
  const [localEffects, setLocalEffects] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem('att-effects') || 'auto' : 'auto'
    } catch {
      return 'auto'
    }
  })
  const isMobileNav = useMediaQuery('(max-width: 767px)')

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    let cancelled = false
    const activate = () => {
      if (!cancelled) setSceneReady(true)
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(activate, { timeout: 200 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }
    const timer = window.setTimeout(activate, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  const [demoMode, setDemoMode] = useState(false)
  const [demoData, setDemoData] = useState(null)
  const demoDataRef = useRef(demoData)
  useEffect(() => {
    demoDataRef.current = demoData
  }, [demoData])

  const activeData = demoMode ? demoData : userData
  const activeDataRef = demoMode ? demoDataRef : userDataRef
  const activePatch = useCallback(
    (fn) => {
      if (demoMode) {
        setDemoData((d) => (d ? fn(structuredClone(d)) : d))
      } else {
        userPatch(fn)
      }
    },
    [demoMode, userPatch]
  )

  const toggleDemoMode = useCallback(() => {
    setDemoMode((prev) => {
      const next = !prev
      if (next) {
        setDemoData(buildSampleWorkspace(iso(new Date())))
        setSetup(null)
        setTab('overview')
        setDate(iso(new Date()))
      } else {
        setSetup(null)
        setTab('overview')
      }
      return next
    })
  }, [])

  const resetDemoData = useCallback(() => {
    setDemoData(buildSampleWorkspace(iso(new Date())))
    setDate(iso(new Date()))
  }, [])

  const [notFoundPath, setNotFoundPath] = useState(() => {
    if (typeof window === 'undefined') return null
    const p = window.location.pathname || '/'
    if (p === '/' || p === '/index.html') return null
    if (extractShareRoute(p, window.location.hash)) return null
    return p
  })
  const [shareRoute, setShareRoute] = useState(() => {
    if (typeof window === 'undefined') return null
    return extractShareRoute(window.location.pathname, window.location.hash)
  })

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onHash = () => {
      const next = extractShareRoute(window.location.pathname, window.location.hash)
      if (next) setShareRoute(next)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (!user || shareRoute || typeof sessionStorage === 'undefined') return
    try {
      const pending = sessionStorage.getItem('att-pending-share')
      if (!pending) return
      sessionStorage.removeItem('att-pending-share')
      const restored = pending.startsWith('#share=')
        ? extractShareRoute('/', pending)
        : isValidShareId(pending)
          ? { id: pending, valid: true }
          : null
      if (restored?.valid) setShareRoute(restored)
    } catch {}
  }, [user, shareRoute])

  const dismissShareRoute = useCallback(() => {
    setShareRoute(null)
    try {
      sessionStorage.removeItem('att-pending-share')
    } catch {}
    if (typeof window !== 'undefined' && extractShareRoute(window.location.pathname, window.location.hash)) {
      window.history.replaceState(null, '', '/')
    }
  }, [])

  const year =
    activeData?.years.find((y) => y.id === activeData.activeId) ||
    activeData?.years.find((y) => !y.archived) ||
    activeData?.years[0]
  const showSetup = Boolean((user || demoMode) && activeData && (setup || !year))
  const prefEffects = activeData?.prefs?.effects || localEffects || 'auto'
  const moodWeatherEnabled = activeData?.prefs?.moodWeather !== false

  const sceneMood = (() => {
    if (!year || (!user && !demoMode)) return 'neutral'
    try {
      const todayStr = iso(new Date())
      const st = stats(year, todayStr)
      if (!st?.all || st.all.cond === 0) return 'neutral'
      const pct = st.all.pct ?? 0
      const target = st.all.target ?? 75
      if (pct >= target + 3) return 'good'
      if (pct >= target) return 'near'
      return 'low'
    } catch {
      return 'neutral'
    }
  })()

  const setEffects = useCallback(
    (mode) => {
      setLocalEffects(mode)
      try {
        localStorage.setItem('att-effects', mode)
      } catch {}
      activePatch((d) => {
        ;(d.prefs ||= {}).effects = mode
        return d
      })
    },
    [activePatch]
  )

  return (
    <SceneRuntimeProvider appEl={appEl} prefEffects={prefEffects} mood={sceneMood} moodEnabled={moodWeatherEnabled}>
      <AppShell
        user={user}
        emailVerified={emailVerified}
        activeData={activeData}
        activeDataRef={activeDataRef}
        activePatch={activePatch}
        userPatch={userPatch}
        loadState={loadState}
        loadError={loadError}
        syncState={syncState}
        syncError={syncError}
        loadUserDoc={loadUserDoc}
        refreshAuthUser={refreshAuthUser}
        commitSave={commitSave}
        handleSignOut={handleSignOut}
        prepareDeleteAccount={prepareDeleteAccount}
        tab={tab}
        setTab={setTab}
        date={date}
        setDate={setDate}
        setup={setup}
        setSetup={setSetup}
        importDraft={importDraft}
        setImportDraft={setImportDraft}
        shareModalOpen={shareModalOpen}
        setShareModalOpen={setShareModalOpen}
        notifOpen={notifOpen}
        setNotifOpen={setNotifOpen}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        appEl={appEl}
        setAppEl={setAppEl}
        sceneReady={sceneReady}
        isMobileNav={isMobileNav}
        demoMode={demoMode}
        toggleDemoMode={toggleDemoMode}
        resetDemoData={resetDemoData}
        shareRoute={shareRoute}
        dismissShareRoute={dismissShareRoute}
        notFoundPath={notFoundPath}
        dismissNotFound={() => {
          setNotFoundPath(null)
          if (typeof window !== 'undefined') window.history.replaceState(null, '', '/')
        }}
        year={year}
        showSetup={showSetup}
        setEffects={setEffects}
      />
    </SceneRuntimeProvider>
  )
}

function AppShell({
  user,
  emailVerified,
  activeData,
  activeDataRef,
  activePatch,
  userPatch,
  loadState,
  loadError,
  syncState,
  syncError,
  loadUserDoc,
  refreshAuthUser,
  commitSave,
  handleSignOut,
  prepareDeleteAccount,
  tab,
  setTab,
  date,
  setDate,
  setup,
  setSetup,
  importDraft,
  setImportDraft,
  shareModalOpen,
  setShareModalOpen,
  notifOpen,
  setNotifOpen,
  settingsOpen,
  setSettingsOpen,
  appEl,
  setAppEl,
  sceneReady,
  isMobileNav,
  demoMode,
  toggleDemoMode,
  resetDemoData,
  shareRoute,
  dismissShareRoute,
  notFoundPath,
  dismissNotFound,
  year,
  showSetup,
  setEffects,
}) {
  const runtime = useSceneRuntime()

  const {
    prefSeason,
    season,
    prefTone,
    effectiveTone,
    effectsMode,
    tod,
    todayMd,
    moodWeatherEnabled,
    setSeason,
    cycleTone,
    setMoodWeather,
    runTransition,
  } = usePreferences({ data: activeData, patch: activePatch, appEl, user: user || demoMode, showSetup, tab, year })

  const {
    toasts,
    dismissToast,
    srAlert,
    confettiKey,
    recentPastSavesRef,
    notify,
    recordEvents,
    askPerm,
    disablePush,
    pushSubscribed,
    pushBusy,
    pushSupported,
    hasVapidKey,
  } = useNotifications({
    user,
    loadState,
    dataRef: activeDataRef,
    patch: activePatch,
    setDate,
    setTab,
  })

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const params = new URLSearchParams(window.location.search)
    if (params.has('tab') || params.has('date')) {
      params.delete('tab')
      params.delete('date')
      const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`
      window.history.replaceState(null, '', clean)
    }
    const onSwMessage = (event) => {
      if (event.data?.type !== 'ATT_NAVIGATE' || !event.data?.url) return
      try {
        const u = new URL(event.data.url, window.location.origin)
        const nextTab = u.searchParams.get('tab')
        const nextDate = u.searchParams.get('date')
        if (nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) setDate(nextDate)
        if (nextTab === 'log' || nextTab === 'reports' || nextTab === 'overview') setTab(nextTab)
      } catch {}
    }
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage)
    return () => navigator.serviceWorker?.removeEventListener?.('message', onSwMessage)
  }, [setDate, setTab])

  const switchTab = useCallback((next) => runTransition(() => setTab(next)), [runTransition, setTab])

  const goLog = useCallback(
    (targetDate) => {
      if (targetDate) setDate(targetDate)
      switchTab('log')
    },
    [setDate, switchTab]
  )

  const renderScene = (sceneProps) =>
    sceneReady &&
    effectsMode !== 'off' && (
      <Suspense fallback={null}>
        <Season {...sceneProps} />
      </Suspense>
    )

  const moodAttr = moodWeatherEnabled ? runtime.mood : 'neutral'

  const unverifiedEmailUser = Boolean(!demoMode && user && !emailVerified && requiresEmailVerification(user))
  if (unverifiedEmailUser) {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood={moodAttr}
      >
        {renderScene({ name: season, tod, todayMd, effectsMode })}
        <Suspense fallback={<SkeletonLoader />}>
          <VerifyEmail user={user} onRefresh={refreshAuthUser} onSignOut={handleSignOut} onStartDemo={toggleDemoMode} />
        </Suspense>
        {sceneReady && effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (notFoundPath && !shareRoute) {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood="neutral"
      >
        {renderScene({ name: season, tod, todayMd, effectsMode })}
        <div className="shell" style={{ marginBlock: 'auto' }}>
          <div className="card load-error" role="alert">
            <h1>Page not found</h1>
            <p className="mut">
              We couldn’t find <code>{notFoundPath}</code>. Check the address or head back to Attendance Tracker.
            </p>
            <div className="acts">
              <button type="button" className="big" onClick={dismissNotFound}>
                Go to Attendance Tracker
              </button>
            </div>
          </div>
        </div>
        {sceneReady && effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (shareRoute && user !== undefined && !demoMode) {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood={moodAttr}
      >
        {renderScene({ name: season, tod, todayMd, effectsMode })}
        <SharePreview
          shareId={shareRoute.id}
          valid={shareRoute.valid}
          inlineYear={shareRoute.inlineYear || null}
          pendingToken={shareRoute.rawHash || shareRoute.id}
          user={user}
          season={season}
          tone={effectiveTone}
          onImport={(sharedYear) => {
            setImportDraft(buildImportedYear(sharedYear))
            setSetup('import')
            dismissShareRoute()
          }}
          onDismiss={dismissShareRoute}
        />
        {sceneReady && effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (user === undefined && !demoMode) {
    return (
      <div className="app" ref={setAppEl} data-season="winter" data-tone="dark" data-tod="night" data-mood="neutral">
        {renderScene({ name: 'winter', tod: 'night', todayMd, fixedMinutes: 0, effectsMode })}
        <SkeletonLoader />
      </div>
    )
  }

  if (!user && !demoMode) {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood="neutral"
      >
        {renderScene({ name: season, tod, todayMd, effectsMode, isLogin: true })}
        <Login season={season} tone={effectiveTone} onStartDemo={() => runTransition(toggleDemoMode)} />
        {sceneReady && effectsMode !== 'off' && (
          <Suspense fallback={null}>
            <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
          </Suspense>
        )}
      </div>
    )
  }

  if (!demoMode && user && loadState === 'error') {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood="neutral"
      >
        {renderScene({ name: season, tod, todayMd, effectsMode })}
        <div className="shell">
          <div className="card load-error" role="alert">
            <h2>Couldn’t load your workspace</h2>
            <p className="mut">{loadError}</p>
            <div className="acts">
              <button type="button" className="big" onClick={() => loadUserDoc(user.uid)}>
                Retry
              </button>
              <button type="button" className="ghost" onClick={() => signOut(auth)}>
                Sign out
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!activeData) {
    return (
      <div
        className="app"
        ref={setAppEl}
        data-season={season}
        data-tone={effectiveTone}
        data-tod={tod}
        data-mood="neutral"
      >
        {renderScene({ name: season, tod, todayMd, effectsMode })}
        <SkeletonLoader />
      </div>
    )
  }

  const handleArchiveToggle = (yearId) =>
    activePatch((d) => {
      d.years = d.years.map((x) => (x.id === yearId ? { ...x, archived: !x.archived } : x))
      return d
    })

  const handleDeleteYear = (yearId) => {
    activePatch((d) => {
      const remaining = d.years.filter((x) => x.id !== yearId)
      d.years = remaining
      if (d.activeId === yearId) d.activeId = remaining.find((x) => !x.archived)?.id || remaining[0]?.id || null
      return d
    })
    setSetup(null)
  }

  const muteCelebrations = Boolean(activeData?.prefs?.muteCelebrations)
  const notifications = activeData?.prefs?.notifications || []
  const unreadCount = notifications.filter((n) => !n.read).length
  const toggleMuteCelebrations = () =>
    activePatch((d) => {
      const p = (d.prefs ||= {})
      p.muteCelebrations = !p.muteCelebrations
      return d
    })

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
    const shownMap = activeData.prefs?.shownEvents?.[year.id] || {}
    const evalRes = evaluateSaveEvents({
      prevYear: year,
      nextYear: previewYear,
      savedDate: d,
      today,
      shownMap,
      isBulkBackfill: recentPastSavesRef.current.length >= 3,
    })

    activePatch((n) => {
      const yObj = n.years.find((q) => q.id === year.id)
      if (!yObj) return n
      const nextClean = r ? snapshotRecord(yObj, d, r, today) : null
      if (nextClean) yObj.records[d] = nextClean
      else delete yObj.records[d]
      if (evalRes.shownKeys.length > 0) {
        const map = (((n.prefs ||= {}).shownEvents ||= {})[year.id] ||= {})
        evalRes.shownKeys.forEach((k) => {
          map[k] = true
        })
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
        actionFn: () =>
          activePatch((n) => {
            const yObj = n.years.find((q) => q.id === year.id)
            if (!yObj) return n
            if (prevRec) yObj.records[d] = prevRec
            else delete yObj.records[d]
            return n
          }),
      }
    )

    if (evalRes.events.length > 0) {
      recordEvents(evalRes.events, d)
      if (!muteCelebrations && evalRes.celebration?.celebrate === 'confetti') spawnSparkles(btnEl)
    }
  }

  const applyClassRecords = (nextRecords, daysUpdated, applied) => {
    if (!year) return
    navigator.vibrate?.(12)
    const prevRecords = structuredClone(year.records || {})
    activePatch((n) => {
      const yObj = n.years.find((q) => q.id === year.id)
      if (!yObj) return n
      yObj.records = nextRecords
      return n
    })
    const preview = applied
      .map((a) => `${a.name}: ${a.att}/${a.held}`)
      .slice(0, 3)
      .join(', ')
    const extra = applied.length > 3 ? ` (+${applied.length - 3} more)` : ''
    notify(`Updated ${daysUpdated} ${daysUpdated === 1 ? 'day' : 'days'}`, `${preview}${extra}`, undefined, {
      severity: 'good',
      icon: '✓',
      skipSystem: true,
      actionLabel: 'Undo',
      actionFn: () =>
        activePatch((n) => {
          const yObj = n.years.find((q) => q.id === year.id)
          if (!yObj) return n
          yObj.records = prevRecords
          return n
        }),
    })
  }

  const activeTabIdx = tab === 'log' ? 1 : tab === 'reports' ? 2 : 0
  const tabButtons = [
    ['overview', 'Overview', '◎'],
    ['log', 'Log', '◫'],
    ['reports', 'Reports', '▤'],
  ].map(([k, l, ico]) => (
    <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => switchTab(k)}>
      <span className="tab-ico" aria-hidden="true">
        {ico}
      </span>
      <span>{l}</span>
    </button>
  ))

  return (
    <div
      className="app"
      ref={setAppEl}
      data-season={season}
      data-tone={effectiveTone}
      data-tod={tod}
      data-mood={moodAttr}
    >
      {renderScene({ name: season, tod, todayMd, effectsMode })}
      <div className="shell">
        <TopHeader
          prefSeason={prefSeason}
          season={season}
          setSeason={setSeason}
          prefTone={prefTone}
          effectiveTone={effectiveTone}
          cycleTone={cycleTone}
          isMobileNav={isMobileNav}
          year={year}
          years={activeData.years}
          onSelectYear={(id) =>
            activePatch((d) => {
              d.activeId = id
              return d
            })
          }
          demoMode={demoMode}
          syncState={syncState}
          syncError={syncError}
          onRetrySave={() => void commitSave()}
          unreadCount={unreadCount}
          notifOpen={notifOpen}
          onOpenNotif={() => setNotifOpen(true)}
          settingsOpen={settingsOpen}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {demoMode && (
          <div className="card demo-banner" role="region" aria-label="Sample Demo Mode notice">
            <div className="demo-banner-copy">
              <StatusBadge tone="warn">Demo Mode</StatusBadge>
              <span>Exploring sample B.Tech CSE Semester 4 workspace. Changes remain local.</span>
            </div>
            <div className="demo-banner-actions">
              <button type="button" className="ghost" onClick={resetDemoData}>
                Reset sample
              </button>
              <button type="button" className="big" onClick={toggleDemoMode}>
                Exit Demo
              </button>
            </div>
          </div>
        )}

        <main className="page-enter" key={showSetup ? 'setup' : tab}>
          {showSetup ? (
            <Suspense fallback={<SkeletonLoader />}>
              <Setup
                y={setup === 'new' || setup === 'import' || !year ? null : year}
                initialDraft={setup === 'import' ? importDraft : null}
                season={season}
                tone={effectiveTone}
                onCancel={
                  year || setup === 'import'
                    ? () => {
                        setSetup(null)
                        setImportDraft(null)
                      }
                    : null
                }
                onArchiveToggle={setup === 'edit' && year ? () => handleArchiveToggle(year.id) : null}
                onDeleteYear={setup === 'edit' && year ? () => handleDeleteYear(year.id) : null}
                onSave={(savedYear) => {
                  navigator.vibrate?.(12)
                  const baseYear = setup === 'edit' && year ? migrateRecordsBeforeScheduleEdit(year) : null
                  const finalYear = baseYear
                    ? { ...savedYear, records: { ...baseYear.records, ...(savedYear.records || {}) } }
                    : savedYear
                  activePatch((d) => {
                    d.years = [...d.years.filter((x) => x.id !== finalYear.id), finalYear]
                    d.activeId = finalYear.id
                    return d
                  })
                  setImportDraft(null)
                  setSetup(null)
                }}
              />
            </Suspense>
          ) : (
            <>
              <nav className="tabs" aria-label="Workspace sections">
                {!isMobileNav && (
                  <div className="tab-pills" style={{ '--active-tab-idx': activeTabIdx }}>
                    <span className="tab-pills-indicator" aria-hidden="true" />
                    {tabButtons}
                  </div>
                )}
                <div className="tab-actions">
                  <button type="button" className="ghost" onClick={() => setShareModalOpen(true)}>
                    Share structure
                  </button>
                  <button type="button" className="ghost" onClick={() => setSetup('edit')}>
                    Edit year
                  </button>
                  <button type="button" className="primary-outline" onClick={() => setSetup('new')}>
                    + New year
                  </button>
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
                  onApplyClasses={applyClassRecords}
                />
              )}
              {tab === 'reports' && (
                <Reports y={year} season={season} tone={effectiveTone} notify={notify} goLog={goLog} />
              )}
            </>
          )}
        </main>
      </div>

      {sceneReady && effectsMode !== 'off' && (
        <Suspense fallback={null}>
          <WeatherFooter season={season} todayMd={todayMd} effectsMode={effectsMode} />
        </Suspense>
      )}
      {!showSetup &&
        isMobileNav &&
        appEl &&
        createPortal(
          <nav
            className="tab-pills tab-pills-mobile"
            aria-label="Primary sections"
            style={{ '--active-tab-idx': activeTabIdx }}
          >
            <span className="tab-pills-indicator" aria-hidden="true" />
            {tabButtons}
          </nav>,
          appEl
        )}

      {settingsOpen &&
        appEl &&
        createPortal(
          <Suspense fallback={null}>
            <SettingsModal
              user={user}
              data={activeData}
              year={year}
              demoMode={demoMode}
              onToggleDemo={toggleDemoMode}
              isMobileNav={isMobileNav}
              seasonControls={<SeasonControls prefSeason={prefSeason} setSeason={setSeason} season={season} />}
              effectsControls={<EffectsControls effectsMode={runtime.prefEffects} setEffects={setEffects} />}
              effectiveTone={effectiveTone}
              prefTone={prefTone}
              cycleTone={cycleTone}
              moodWeatherEnabled={moodWeatherEnabled}
              onToggleMoodWeather={() => setMoodWeather(!moodWeatherEnabled)}
              fxTier={runtime.fxTier}
              muteCelebrations={muteCelebrations}
              onToggleMute={toggleMuteCelebrations}
              askPerm={askPerm}
              disablePush={disablePush}
              pushSubscribed={pushSubscribed}
              pushBusy={pushBusy}
              pushSupported={pushSupported}
              hasVapidKey={hasVapidKey}
              onSwitchYear={(id) =>
                activePatch((d) => {
                  d.activeId = id
                  return d
                })
              }
              onToggleArchiveYear={handleArchiveToggle}
              onDeleteYear={handleDeleteYear}
              onRestoreBackup={(restored) => {
                userPatch((d) => ({ ...d, ...restored }))
                notify(
                  'Backup restored',
                  `Loaded ${restored.years.length} academic ${restored.years.length === 1 ? 'year' : 'years'}.`,
                  undefined,
                  { severity: 'good', icon: '✓', skipSystem: true }
                )
              }}
              onSetReminderHour={(hour) =>
                activePatch((d) => {
                  ;(d.prefs ||= {}).reminderHour = hour
                  return d
                })
              }
              onPrepareDeleteAccount={prepareDeleteAccount}
              onSignOut={handleSignOut}
              onClose={() => setSettingsOpen(false)}
            />
          </Suspense>,
          appEl
        )}

      {shareModalOpen &&
        year &&
        appEl &&
        createPortal(
          <Suspense fallback={null}>
            <ShareModal
              user={user}
              year={year}
              demoMode={demoMode}
              onExitDemo={toggleDemoMode}
              onClose={() => setShareModalOpen(false)}
            />
          </Suspense>,
          appEl
        )}

      {notifOpen &&
        appEl &&
        createPortal(
          <Suspense fallback={null}>
            <NotificationCenter
              year={year}
              notifications={notifications}
              onMarkAllRead={() =>
                activePatch((d) => {
                  const p = (d.prefs ||= {})
                  p.notifications = (p.notifications || []).map((x) => ({ ...x, read: true }))
                  return d
                })
              }
              onClear={() =>
                activePatch((d) => {
                  ;(d.prefs ||= {}).notifications = []
                  return d
                })
              }
              onOpenDate={(d) => {
                setNotifOpen(false)
                goLog(d)
              }}
              onClose={() => setNotifOpen(false)}
            />
          </Suspense>,
          appEl
        )}

      <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true">
        {srAlert}
      </div>
      {!muteCelebrations && <ConfettiBurst triggerKey={confettiKey} season={season} />}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  )
}

export default App

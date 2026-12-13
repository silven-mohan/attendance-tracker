import { lazy, Suspense, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { signOut } from 'firebase/auth'
import { auth } from './services/firebase'
import {
  iso,
  migrateRecordsBeforeScheduleEdit,
  SEASONS,
  snapshotRecord,
} from './domain/calc'
import { SEASON_META, TONE_LABEL } from './constants'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useUserSync } from './hooks/useUserSync'
import { usePreferences } from './hooks/usePreferences'
import { useNotifications } from './hooks/useNotifications'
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
import { buildImportedYear, extractShareRoute, isValidShareId } from './domain/share'
import { evaluateSaveEvents } from './domain/events'

const Season = lazy(() => import('./scene/core/Season'))
const WeatherFooter = lazy(() => import('./scene/core/WeatherFooter'))

function AppInner() {
  const {
    user,
    data,
    dataRef,
    loadState,
    loadError,
    syncState,
    syncError,
    loadUserDoc,
    commitSave,
    patch,
    handleSignOut,
    prepareDeleteAccount,
  } = useUserSync()

  const [tab, setTab] = useState('overview')
  const [date, setDate] = useState(iso(new Date()))
  const [setup, setSetup] = useState(null) // null | 'new' | 'edit' | 'import'
  const [importDraft, setImportDraft] = useState(null)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [appEl, setAppEl] = useState(null)
  const isMobileNav = useMediaQuery('(max-width: 640px)')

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

  const year = data?.years.find((y) => y.id === data.activeId)
    || data?.years.find((y) => !y.archived)
    || data?.years[0]
  const showSetup = Boolean(user && data && (setup || !year))

  const {
    prefSeason,
    season,
    prefTone,
    effectiveTone,
    effectsMode,
    tod,
    todayMd,
    onMeasuredLowPower,
    setSeason,
    cycleTone,
    setEffects,
  } = usePreferences({ data, patch, appEl, user, showSetup, tab, year })

  const {
    toasts,
    dismissToast,
    srAlert,
    confettiKey,
    recentPastSavesRef,
    notify,
    recordEvents,
    askPerm,
  } = useNotifications({ user, loadState, dataRef, patch, setDate, setTab })

  const goLog = useCallback((targetDate) => {
    if (targetDate) setDate(targetDate)
    setTab('log')
  }, [])

  const dismissShareRoute = () => {
    setShareRoute(null)
    try { sessionStorage.removeItem('att-pending-share') } catch {}
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/s/')) {
      window.history.replaceState(null, '', '/')
    }
  }

  const renderScene = (sceneProps) =>
    effectsMode !== 'off' && (
      <Suspense fallback={null}>
        <Season {...sceneProps} />
      </Suspense>
    )

  if (shareRoute && user !== undefined) {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {renderScene({ name: season, tod, todayMd, effectsMode, onMeasuredLowPower })}
        <SharePreview
          shareId={shareRoute.id}
          valid={shareRoute.valid}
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
        {renderScene({ name: 'winter', tod: 'night', todayMd, fixedMinutes: 0, effectsMode, onMeasuredLowPower })}
        <SkeletonLoader />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
        {renderScene({ name: season, tod, todayMd, effectsMode, onMeasuredLowPower })}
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
        {renderScene({ name: season, tod, todayMd, effectsMode, onMeasuredLowPower })}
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
        {renderScene({ name: season, tod, todayMd, effectsMode, onMeasuredLowPower })}
        <SkeletonLoader />
      </div>
    )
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

  const muteCelebrations = Boolean(data?.prefs?.muteCelebrations)
  const notifications = data?.prefs?.notifications || []
  const unreadCount = notifications.filter((n) => !n.read).length
  const toggleMuteCelebrations = () => patch((d) => {
    const prefs = (d.prefs ||= {})
    prefs.muteCelebrations = !prefs.muteCelebrations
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
        const map = (((n.prefs ||= {}).shownEvents ||= {})[year.id] ||= {})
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
        <button key={s} type="button" className={prefSeason === s ? 'on' : ''} onClick={() => setSeason(s)} title={SEASON_META[s].label}>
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
        <button key={mode} type="button" className={effectsMode === mode ? 'on' : ''} onClick={() => setEffects(mode)}>
          {label}
        </button>
      ))}
    </div>
  )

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
    <span className={`sync-pill sync-${syncState}`} role={syncState === 'error' ? 'alert' : 'status'} title={syncError || undefined}>
      {syncState === 'saving' ? 'Saving…' : syncState === 'offline' ? 'Offline' : syncState === 'error' ? 'Save failed' : '✓ Saved'}
      {syncState === 'error' && (
        <button type="button" className="ghost sync-retry" onClick={() => void commitSave()}>Retry</button>
      )}
    </span>
  )

  return (
    <div className="app" ref={setAppEl} data-season={season} data-tone={effectiveTone} data-tod={tod}>
      {renderScene({ name: season, tod, todayMd, effectsMode, onMeasuredLowPower })}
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
              <button type="button" className="ghost settings-btn" aria-expanded={settingsOpen} aria-haspopup="dialog" aria-label="Settings menu" onClick={() => setSettingsOpen(true)}>⚙</button>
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
              <button type="button" className="ghost settings-btn" aria-expanded={settingsOpen} aria-haspopup="dialog" aria-label="Settings and account" onClick={() => setSettingsOpen(true)}>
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
                const finalYear = baseYear ? { ...savedYear, records: { ...baseYear.records, ...(savedYear.records || {}) } } : savedYear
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

              {tab === 'overview' && <Overview y={year} season={season} tone={effectiveTone} goLog={goLog} onQuickSaveToday={saveDateAttendance} />}
              {tab === 'log' && <Log y={year} season={season} tone={effectiveTone} date={date} setDate={setDate} appEl={appEl} onSave={saveDateAttendance} />}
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
        <nav className="tab-pills tab-pills-mobile" aria-label="Workspace sections">{tabButtons}</nav>,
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
          onSetReminderHour={(hour) => patch((d) => { (d.prefs ||= {}).reminderHour = hour; return d })}
          onPrepareDeleteAccount={prepareDeleteAccount}
          onSignOut={handleSignOut}
          onClose={() => setSettingsOpen(false)}
        />,
        appEl
      )}

      {shareModalOpen && year && appEl && createPortal(
        <ShareModal user={user} year={year} onClose={() => setShareModalOpen(false)} />,
        appEl
      )}

      {notifOpen && appEl && createPortal(
        <NotificationCenter
          year={year}
          notifications={notifications}
          muteCelebrations={muteCelebrations}
          onToggleMute={toggleMuteCelebrations}
          onMarkAllRead={() => patch((d) => {
            const prefs = (d.prefs ||= {})
            prefs.notifications = (prefs.notifications || []).map((x) => ({ ...x, read: true }))
            return d
          })}
          onClear={() => patch((d) => { (d.prefs ||= {}).notifications = []; return d })}
          onOpenDate={(targetDate) => { setNotifOpen(false); setDate(targetDate); setTab('log') }}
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
                <button type="button" onClick={() => { t.actionFn(); dismissToast(t.id) }}>{t.actionLabel}</button>
              )}
              {t.go && <button type="button" onClick={() => { t.go(); dismissToast(t.id) }}>Open</button>}
              <button type="button" className="ghost" onClick={() => dismissToast(t.id)}>Dismiss</button>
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

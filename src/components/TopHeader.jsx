// SPDX-License-Identifier: MIT

import { SEASONS } from '../domain/calc'
import { SEASON_META } from '../constants'
import { BrandMark } from './BrandMark'

export function SeasonControls({ prefSeason, setSeason }) {
  return (
    <div className="seg season-seg" role="group" aria-label="Season theme">
      {['auto', ...SEASONS].map((s) => (
        <button
          key={s}
          type="button"
          className={prefSeason === s ? 'on' : ''}
          aria-pressed={prefSeason === s}
          onClick={() => setSeason(s)}
          title={SEASON_META[s].label}
        >
          <span className="s-ico" aria-hidden="true">
            {SEASON_META[s].icon}
          </span>
          <span className="s-lbl">{SEASON_META[s].label}</span>
        </button>
      ))}
    </div>
  )
}

export function EffectsControls({ effectsMode, setEffects }) {
  return (
    <div className="seg effects-seg" role="group" aria-label="Visual effects">
      <span className="seg-lbl">Effects</span>
      {[
        ['full', 'Full'],
        ['lite', 'Lite'],
        ['off', 'Off'],
      ].map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          className={effectsMode === mode ? 'on' : ''}
          aria-pressed={effectsMode === mode}
          onClick={() => setEffects(mode)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function TopHeader({
  season,
  effectiveTone,
  isMobileNav,
  year,
  years,
  onSelectYear,
  demoMode,
  syncState,
  syncError,
  onRetrySave,
  unreadCount,
  notifOpen,
  onOpenNotif,
  settingsOpen,
  onOpenSettings,
}) {
  const notifButton = (
    <button
      type="button"
      className="ghost notif-btn"
      aria-expanded={notifOpen}
      aria-haspopup="dialog"
      aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      onClick={onOpenNotif}
    >
      <span aria-hidden="true">🔔</span>
      {unreadCount > 0 && (
        <span className="notif-badge mono" aria-hidden="true">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  )

  const syncPill = demoMode ? (
    <span
      className="sync-pill sync-demo"
      role="status"
      title="Local sample data — changes are not saved to your account"
    >
      Demo · Local
    </span>
  ) : (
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
        <button type="button" className="ghost sync-retry" onClick={onRetrySave}>
          Retry
        </button>
      )}
    </span>
  )

  return (
    <header className="top card-bar">
      <div className="brand">
        <BrandMark />
        <div className="brand-copy">
          <h1>Attendance</h1>
          <span className="brand-sub header-subtitle">
            {SEASON_META[season]?.label} · {effectiveTone}
            {year ? ` · ${year.name}` : ''}
          </span>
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
            onClick={onOpenSettings}
          >
            <span aria-hidden="true">⚙</span>
          </button>
        </div>
      ) : (
        <div className="top-controls">
          {year && !demoMode && (
            <select
              id="header-year-select"
              name="academicYear"
              className="year-sel"
              aria-label="Academic year"
              value={year.id}
              onChange={(e) => onSelectYear(e.target.value)}
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.archived ? `${y.name} (Archived)` : y.name}
                </option>
              ))}
            </select>
          )}
          {syncPill}
          {notifButton}
          <button
            type="button"
            className="ghost settings-btn settings-btn-wide"
            aria-expanded={settingsOpen}
            aria-haspopup="dialog"
            aria-label="Settings and account"
            onClick={onOpenSettings}
          >
            <span aria-hidden="true">⚙</span>
            <span className="settings-lbl">Settings</span>
          </button>
        </div>
      )}
    </header>
  )
}

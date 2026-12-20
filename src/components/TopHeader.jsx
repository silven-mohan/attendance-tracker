// SPDX-License-Identifier: MIT

import { useEffect, useState } from 'react'
import { SEASONS } from '../domain/calc'
import { SEASON_META, TONE_LABEL } from '../constants'
import { BrandMark } from './BrandMark'
import { BellIcon, GearIcon, MoonIcon, SeasonIcon, SunIcon } from './ui/Icons'

export function SeasonControls({ prefSeason, setSeason, season = '' }) {
  const autoLabel = season && SEASON_META[season] ? `Auto · ${SEASON_META[season].label}` : SEASON_META.auto.label
  return (
    <div className="seg season-seg" role="group" aria-label="Season theme">
      {['auto', ...SEASONS].map((s) => (
        <button
          key={s}
          type="button"
          className={prefSeason === s ? 'on' : ''}
          aria-pressed={prefSeason === s}
          onClick={() => setSeason(s)}
          title={s === 'auto' ? autoLabel : SEASON_META[s].label}
        >
          <span className="s-ico season-ico-morph" key={`${s}-${prefSeason === s}`} aria-hidden="true">
            <SeasonIcon season={s} size={14} />
          </span>
          <span className="s-lbl">{s === 'auto' && prefSeason === 'auto' ? autoLabel : SEASON_META[s].label}</span>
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
        ['auto', 'Auto'],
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

const SEASON_CYCLE = ['auto', ...SEASONS]

export function TopHeader({
  prefSeason = 'auto',
  season,
  setSeason,
  prefTone = 'auto',
  effectiveTone,
  cycleTone,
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
  const [online, setOnline] = useState(true)
  useEffect(() => {
    if (typeof navigator === 'undefined') return undefined
    const sync = () => setOnline(navigator.onLine !== false)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  const notifButton = (
    <button
      type="button"
      className="ghost notif-btn"
      aria-expanded={notifOpen}
      aria-haspopup="dialog"
      aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      onClick={onOpenNotif}
    >
      <BellIcon size={18} />
      {unreadCount > 0 && (
        <span className="notif-badge mono" aria-hidden="true">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  )

  const syncPill = demoMode ? (
    <span
      className={`sync-pill sync-demo ${online ? '' : 'sync-offline'}`}
      role="status"
      title={
        online
          ? 'Local sample data — changes are not saved to your account'
          : 'You are offline — sample data remains local'
      }
    >
      {online ? 'Demo · Local' : 'Demo · Offline'}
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

  const handleCycleSeason = () => {
    if (!setSeason) return
    const idx = SEASON_CYCLE.indexOf(prefSeason)
    const next = SEASON_CYCLE[(idx + 1) % SEASON_CYCLE.length]
    setSeason(next)
  }

  const seasonLabel = SEASON_META[season]?.label || 'Season'
  const headerSeasonText = prefSeason === 'auto' ? `Auto · ${seasonLabel}` : seasonLabel

  return (
    <header className="top card-bar">
      <div className="brand">
        <BrandMark />
        <div className="brand-copy">
          <h1>Attendance</h1>
          <span className="brand-sub header-subtitle">
            {headerSeasonText} · {effectiveTone}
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
            <GearIcon size={18} />
          </button>
        </div>
      ) : (
        <div className="top-controls">
          {setSeason && (
            <button
              type="button"
              className="ghost header-season-btn"
              onClick={handleCycleSeason}
              title="Cycle season preview (Auto, Summer, Monsoon, Autumn, Winter)"
              aria-label={`Season theme: ${headerSeasonText}. Click to switch.`}
            >
              <span className="season-ico-morph" key={`${prefSeason}-${season}`} aria-hidden="true">
                <SeasonIcon season={season} size={15} />
              </span>
              {prefSeason === 'auto' ? (
                <span className="auto-season-badge">{headerSeasonText}</span>
              ) : (
                <span>{seasonLabel}</span>
              )}
            </button>
          )}
          {cycleTone && (
            <button
              type="button"
              className="ghost tone-btn"
              onClick={cycleTone}
              title={`Theme: ${TONE_LABEL[prefTone] || prefTone}`}
              aria-label={`Switch surface theme (currently ${effectiveTone})`}
            >
              <span className="season-ico-morph" key={effectiveTone} aria-hidden="true">
                {effectiveTone === 'light' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
              </span>
            </button>
          )}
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
            <GearIcon size={17} />
            <span className="settings-lbl">Settings</span>
          </button>
        </div>
      )}
    </header>
  )
}

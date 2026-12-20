// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../services/firebase'
import { formatAuthError, sendWithOptionalRedirect } from '../services/authHelpers'
import { deleteAccountCompletely } from '../services/persistence'
import { iso, validateBackupPayload } from '../domain/calc'
import { TONE_LABEL } from '../constants'
import { Dialog } from './ui/Primitives'
import { MoonIcon, SunIcon } from './ui/Icons'

export default function SettingsModal({
  user,
  data,
  year,
  demoMode = false,
  onToggleDemo,
  isMobileNav,
  seasonControls,
  effectsControls,
  effectiveTone,
  prefTone,
  cycleTone,
  moodWeatherEnabled = true,
  onToggleMoodWeather,
  fxTier = 'high',
  muteCelebrations,
  onToggleMute,
  askPerm,
  disablePush,
  pushSubscribed,
  pushBusy,
  pushSupported,
  hasVapidKey,
  onSwitchYear,
  onToggleArchiveYear,
  onDeleteYear,
  onRestoreBackup,
  onSetReminderHour,
  onPrepareDeleteAccount,
  onSignOut,
  onClose,
}) {
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [confirmDeleteAcct, setConfirmDeleteAcct] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deletingAcct, setDeletingAcct] = useState(false)
  const [confirmDeleteYearId, setConfirmDeleteYearId] = useState(null)
  const [resetBusy, setResetBusy] = useState(false)

  const exportBackup = () => {
    setErr('')
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      years: data.years,
      activeId: data.activeId,
      prefs: data.prefs,
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-backup-${iso(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMsg('JSON backup downloaded.')
  }

  const importBackup = async (e) => {
    setErr('')
    setMsg('')
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const validated = validateBackupPayload(parsed)
      onRestoreBackup(validated)
      setMsg(
        `Restored ${validated.years.length} academic ${validated.years.length === 1 ? 'year' : 'years'} from backup.`
      )
    } catch (ex) {
      setErr(ex?.message || 'Could not import JSON backup.')
    }
  }

  const handlePasswordReset = async () => {
    setErr('')
    setMsg('')
    if (!user?.email) {
      setErr('No email address found on this account.')
      return
    }
    if (!hasPasswordProvider) {
      setErr('Password reset applies to email/password accounts. This account signs in with Google.')
      return
    }
    setResetBusy(true)
    try {
      auth.useDeviceLanguage?.()
      await sendWithOptionalRedirect((settings) =>
        settings ? sendPasswordResetEmail(auth, user.email, settings) : sendPasswordResetEmail(auth, user.email)
      )
      setMsg(`Password reset email sent to ${user.email}. Check your inbox and spam/junk folder.`)
    } catch (ex) {
      setErr(formatAuthError(ex, 'Could not send reset email.'))
    } finally {
      setResetBusy(false)
    }
  }

  const providerIds = (auth.currentUser?.providerData || user?.providerData || [])
    .map((p) => p?.providerId)
    .filter(Boolean)
  const hasPasswordProvider = providerIds.includes('password') && Boolean(user?.email)
  const hasGoogleProvider = providerIds.includes('google.com')

  const handleDeleteAccount = async () => {
    setErr('')
    setMsg('')
    setDeletingAcct(true)
    try {
      await deleteAccountCompletely({
        currentUser: auth.currentUser,
        password: deletePassword,
        prepareDelete: onPrepareDeleteAccount,
      })
      onClose()
    } catch (ex) {
      if (ex?.code === 'auth/requires-recent-login') {
        setErr('For security, please sign out and sign back in right before deleting your account.')
      } else if (ex?.code === 'auth/wrong-password' || ex?.code === 'auth/invalid-credential') {
        setErr('Incorrect password. Your account and data were not deleted.')
      } else if (ex?.code === 'auth/popup-closed-by-user') {
        setErr('Google verification was cancelled. Your account and data were not deleted.')
      } else {
        setErr(ex?.message || 'Could not delete account.')
      }
    } finally {
      setDeletingAcct(false)
    }
  }

  const reminderHour = Number.isFinite(Number(data?.prefs?.reminderHour)) ? Number(data.prefs.reminderHour) : 18

  return (
    <Dialog label="Settings and account" title="Settings & Account" onClose={onClose} className="settings-menu">
      {isMobileNav && year && !demoMode && (
        <label className="settings-row" htmlFor="settings-year-select">
          <span>Academic year</span>
          <select
            id="settings-year-select"
            name="settingsAcademicYear"
            className="year-sel"
            aria-label="Academic year"
            value={year.id}
            onChange={(e) => onSwitchYear(e.target.value)}
          >
            {data.years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.archived ? `${y.name} (Archived)` : y.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {onToggleDemo && (
        <div className="settings-inline-row">
          <div>
            <strong>Sample Demo Workspace</strong>
            <p className="mut small-note">Explore B.Tech CSE sample data without altering your account.</p>
          </div>
          <button
            type="button"
            className={demoMode ? 'big' : 'ghost'}
            onClick={() => {
              onToggleDemo()
              onClose()
            }}
          >
            {demoMode ? 'Exit Demo Mode' : 'Launch Demo'}
          </button>
        </div>
      )}

      <div className="settings-section">
        <h3>Appearance &amp; Season</h3>
        <div className="settings-inline-row">
          <span>Surface theme</span>
          <button type="button" className="ghost tone-btn" onClick={cycleTone}>
            {effectiveTone === 'light' ? <SunIcon size={15} /> : <MoonIcon size={15} />} {TONE_LABEL[prefTone]}
          </button>
        </div>
        <div className="settings-row">
          <span>Season diorama</span>
          {seasonControls}
        </div>
        <div className="settings-row">
          <span>Visual effects (active tier: {fxTier})</span>
          {effectsControls}
        </div>
        {onToggleMoodWeather && (
          <label className="settings-check" htmlFor="settings-mood-weather" style={{ marginTop: 10 }}>
            <input
              id="settings-mood-weather"
              name="settingsMoodWeather"
              type="checkbox"
              checked={moodWeatherEnabled}
              onChange={onToggleMoodWeather}
            />
            <span>Mood-reactive weather (shapes sky from attendance health)</span>
          </label>
        )}
      </div>

      <div className="settings-section">
        <h3>Notifications &amp; Reminders</h3>
        <label className="settings-check" htmlFor="settings-mute-celebrations">
          <input
            id="settings-mute-celebrations"
            name="settingsMuteCelebrations"
            type="checkbox"
            checked={muteCelebrations}
            onChange={onToggleMute}
          />
          <span>Mute celebrations &amp; confetti</span>
        </label>
        <div className="settings-inline-row">
          <label className="inline-hour" htmlFor="settings-reminder-hour">
            <span>Daily reminder hour</span>
            <select
              id="settings-reminder-hour"
              name="reminderHour"
              aria-label="Daily reminder hour"
              value={reminderHour}
              onChange={(e) => onSetReminderHour(Number(e.target.value))}
            >
              {[17, 18, 19, 20, 21].map((h) => (
                <option key={h} value={h}>
                  {h}:00
                </option>
              ))}
            </select>
          </label>
          {typeof window !== 'undefined' &&
            'Notification' in window &&
            (Notification.permission === 'denied' ? (
              <span className="status-pill warn">Alerts blocked in browser</span>
            ) : pushSubscribed ? (
              <button type="button" className="ghost" disabled={pushBusy} onClick={disablePush}>
                {pushBusy ? 'Updating…' : 'Pause push alerts'}
              </button>
            ) : Notification.permission !== 'granted' || (pushSupported && hasVapidKey && !demoMode) ? (
              <button type="button" className="ghost" disabled={pushBusy} onClick={askPerm}>
                {pushBusy
                  ? 'Enabling…'
                  : pushSupported && hasVapidKey && !demoMode
                    ? 'Enable push alerts'
                    : 'Enable browser alerts'}
              </button>
            ) : (
              <span className="status-pill good">Browser alerts active</span>
            ))}
        </div>
        {typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied' && (
          <p className="mut small-note">
            Click the site settings icon next to the address bar, change Notifications from Block to Allow, and reload.
            (In Brave, enable Google push messaging in Privacy settings; Incognito windows always block alerts.)
          </p>
        )}
        {pushSubscribed && (
          <p className="mut small-note">
            Push alerts active on this device — daily reminders arrive even when the app is closed.
          </p>
        )}
        {!demoMode && pushSupported && !hasVapidKey && (
          <p className="mut small-note">
            Background push alerts are inactive because <code>VITE_VAPID_PUBLIC_KEY</code> is missing from this build.
          </p>
        )}
      </div>

      {!demoMode && data.years.length > 0 && (
        <div className="settings-section">
          <h3>Manage academic years</h3>
          <div className="year-mgr-list">
            {data.years.map((y) => (
              <div key={y.id} className="year-mgr-row">
                <div className="share-item-meta">
                  <strong>
                    {y.name} {y.archived && <span className="mut small-note">(Archived)</span>}
                  </strong>
                  <span className="mut small-note">
                    {y.start} → {y.end}
                  </span>
                </div>
                <div className="share-item-btns">
                  <button type="button" className="ghost" onClick={() => onToggleArchiveYear(y.id)}>
                    {y.archived ? 'Unarchive' : 'Archive'}
                  </button>
                  {confirmDeleteYearId === y.id ? (
                    <>
                      <button
                        type="button"
                        className="ghost share-del"
                        onClick={() => {
                          onDeleteYear(y.id)
                          setConfirmDeleteYearId(null)
                        }}
                      >
                        Confirm
                      </button>
                      <button type="button" className="ghost" onClick={() => setConfirmDeleteYearId(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" className="ghost share-del" onClick={() => setConfirmDeleteYearId(y.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!demoMode && (
        <div className="settings-section">
          <h3>Backup &amp; Account</h3>
          <div className="acts" style={{ marginTop: 0 }}>
            <button type="button" className="ghost" onClick={exportBackup}>
              Download JSON backup
            </button>
            <label className="ghost file-btn" htmlFor="settings-restore-json">
              <span>Restore JSON backup</span>
              <input
                id="settings-restore-json"
                name="restoreJsonFile"
                type="file"
                accept="application/json,.json"
                onChange={importBackup}
              />
            </label>
            {hasPasswordProvider ? (
              <button type="button" className="ghost" disabled={resetBusy} onClick={handlePasswordReset}>
                {resetBusy ? 'Sending…' : 'Send password reset'}
              </button>
            ) : (
              hasGoogleProvider && (
                <p className="mut small-note" style={{ width: '100%' }}>
                  Signed in with Google — password management is handled by your Google account.
                </p>
              )
            )}
          </div>
        </div>
      )}

      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      {msg && (
        <p className="ok-note" role="status">
          {msg}
        </p>
      )}

      <div className="settings-actions">
        {user ? (
          <button
            type="button"
            className="big alt"
            onClick={() => {
              onClose()
              void onSignOut()
            }}
          >
            Sign out
          </button>
        ) : !demoMode ? (
          <button
            type="button"
            className="big"
            onClick={() => {
              onClose()
              onToggleDemo?.()
            }}
          >
            Sign in / Create account
          </button>
        ) : (
          <span className="mut small-note">Local demo — changes are not synced to an account.</span>
        )}
        {!demoMode &&
          (confirmDeleteAcct ? (
            <div className="settings-section" style={{ marginTop: 4 }}>
              <p className="mut small-note">
                This permanently deletes your account, attendance records, and all shared timetable links.
              </p>
              {hasPasswordProvider && !hasGoogleProvider && (
                <label htmlFor="settings-delete-password" style={{ marginTop: 4 }}>
                  Current password
                  <input
                    id="settings-delete-password"
                    name="deleteConfirmPassword"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter password to confirm"
                  />
                </label>
              )}
              <div className="acts" style={{ marginTop: 4 }}>
                <button type="button" className="ghost share-del" disabled={deletingAcct} onClick={handleDeleteAccount}>
                  {deletingAcct
                    ? 'Deleting account…'
                    : hasGoogleProvider && !hasPasswordProvider
                      ? 'Verify with Google & delete'
                      : 'Permanently delete account'}
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={deletingAcct}
                  onClick={() => {
                    setConfirmDeleteAcct(false)
                    setDeletePassword('')
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="ghost share-del" onClick={() => setConfirmDeleteAcct(true)}>
              Delete account
            </button>
          ))}
      </div>
    </Dialog>
  )
}

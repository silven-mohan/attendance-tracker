// SPDX-License-Identifier: MIT

import { useEffect, useState } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../services/firebase'
import { deleteAccountCompletely } from '../services/persistence'
import { iso, validateBackupPayload } from '../domain/calc'
import { TONE_LABEL } from '../constants'

export default function SettingsModal({
  user,
  data,
  year,
  isMobileNav,
  seasonControls,
  effectsControls,
  effectiveTone,
  prefTone,
  cycleTone,
  muteCelebrations,
  onToggleMute,
  askPerm,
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

  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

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
    try {
      await sendPasswordResetEmail(auth, user.email)
      setMsg(`Password reset email sent to ${user.email}.`)
    } catch (ex) {
      setErr(ex?.code?.replace('auth/', '').replace(/-/g, ' ') || 'Could not send reset email.')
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
    <>
      <div className="sheet-backdrop settings-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="card settings-menu" role="dialog" aria-modal="true" aria-label="Settings and account">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="settings-head">
          <h3>Settings &amp; Account</h3>
          <button type="button" className="ghost" onClick={onClose}>
            Done
          </button>
        </div>

        {isMobileNav && (
          <>
            {year && (
              <label className="settings-row">
                <span>Academic year</span>
                <select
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
          </>
        )}

        <label className="settings-check">
          <input type="checkbox" checked={muteCelebrations} onChange={onToggleMute} />
          <span>Mute celebrations &amp; confetti</span>
        </label>

        <div className="settings-section">
          <h4>Reminders</h4>
          <div className="acts" style={{ marginTop: 6 }}>
            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
              <button type="button" className="ghost" onClick={askPerm}>
                Enable browser alerts
              </button>
            )}
            <label className="inline-hour">
              <span>Hour</span>
              <select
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
          </div>
        </div>

        {data.years.length > 0 && (
          <div className="settings-section">
            <h4>Manage academic years</h4>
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

        <div className="settings-section">
          <h4>Backup &amp; account</h4>
          <div className="acts" style={{ marginTop: 6 }}>
            <button type="button" className="ghost" onClick={exportBackup}>
              Download JSON backup
            </button>
            <label className="ghost file-btn">
              <span>Restore JSON backup</span>
              <input type="file" accept="application/json,.json" onChange={importBackup} />
            </label>
            <button type="button" className="ghost" onClick={handlePasswordReset}>
              Send password reset
            </button>
          </div>
        </div>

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
          {confirmDeleteAcct ? (
            <div className="settings-section" style={{ marginTop: 4 }}>
              <p className="mut small-note">
                This permanently deletes your account, attendance records, and all shared timetable links.
              </p>
              {hasPasswordProvider && !hasGoogleProvider && (
                <label style={{ marginTop: 8 }}>
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter password to confirm"
                  />
                </label>
              )}
              <div className="acts" style={{ marginTop: 8 }}>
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
          )}
        </div>
      </div>
    </>
  )
}

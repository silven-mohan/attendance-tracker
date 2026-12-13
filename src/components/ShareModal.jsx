// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useState } from 'react'
import { createShare, deleteShare, listMyShares } from '../services/persistence'
import { shareUrlFor } from '../domain/share'
import { QrCode } from './QrCode'
import { Dialog } from './ui/Primitives'

export default function ShareModal({ user, year, demoMode = false, onExitDemo, onClose }) {
  const [shares, setShares] = useState([])
  const [loading, setLoading] = useState(!demoMode)
  const [creating, setCreating] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [err, setErr] = useState('')
  const [copiedId, setCopiedId] = useState(null)

  const uid = user?.uid

  const refreshShares = useCallback(async () => {
    if (demoMode || !uid) return
    setLoading(true)
    setErr('')
    try {
      const list = await listMyShares(uid)
      setShares(list)
      setActiveId((prev) => prev || list[0]?.id || null)
    } catch (e) {
      setErr(e?.message || 'Could not load your share links.')
    } finally {
      setLoading(false)
    }
  }, [demoMode, uid])

  useEffect(() => {
    void refreshShares()
  }, [refreshShares])

  const onCreate = async () => {
    if (demoMode) return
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
    <Dialog label="Share academic structure" title="Share academic structure" onClose={onClose} className="share-modal">
      <p className="mut small-note">
        Shares only <b>{year.name}</b>’s term dates, target %, subjects, weekly timetable, and holidays — never your
        attendance records, email, or preferences.
      </p>

      {demoMode ? (
        <div className="share-active-box">
          <strong>Sharing is disabled in Demo Mode</strong>
          <p className="mut small-note">
            Sample data stays local so it does not publish temporary share links to your account. Exit Demo Mode to
            create or manage real share links and QR codes.
          </p>
          {onExitDemo && (
            <div>
              <button
                type="button"
                className="big"
                onClick={() => {
                  onExitDemo()
                  onClose()
                }}
              >
                Exit Demo Mode
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="acts" style={{ marginTop: 0 }}>
            <button type="button" className="big" disabled={creating} onClick={onCreate}>
              {creating ? 'Creating link…' : `Create link for ${year.name}`}
            </button>
          </div>
          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}

          {activeShare && (
            <div className="share-active-box share-active-grid">
              <div className="share-active-controls">
                <label htmlFor="share-active-url">
                  Share link
                  <input
                    id="share-active-url"
                    name="shareUrl"
                    readOnly
                    value={activeUrl}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <div className="acts" style={{ marginTop: 10 }}>
                  <button type="button" onClick={() => copyUrl(activeShare.id)}>
                    {copiedId === activeShare.id ? '✓ Copied link' : 'Copy link'}
                  </button>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button type="button" className="ghost" onClick={nativeShare}>
                      Share…
                    </button>
                  )}
                </div>
              </div>
              <QrCode value={activeUrl} size={132} />
            </div>
          )}

          <div className="share-list">
            <h3>Your shared links</h3>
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
                      {(s.year?.subjects || []).length} subjects ·{' '}
                      {s.createdAtMs ? new Date(s.createdAtMs).toLocaleDateString() : 'Just now'}
                    </span>
                  </div>
                  <div className="share-item-btns">
                    <button type="button" className="ghost" onClick={() => setActiveId(s.id)}>
                      QR / Link
                    </button>
                    <button type="button" className="ghost" onClick={() => copyUrl(s.id)}>
                      {copiedId === s.id ? '✓' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      className="ghost share-del"
                      aria-label={`Delete share link for ${s.year?.name || 'year'}`}
                      onClick={() => onDelete(s.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </Dialog>
  )
}

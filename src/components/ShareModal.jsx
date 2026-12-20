// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useState } from 'react'
import { createShare, deleteShare, listMyShares } from '../services/persistence'
import { inlineShareUrlFor, shareUrlFor } from '../domain/share'
import { QrCode } from './QrCode'
import { Dialog } from './ui/Primitives'

async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall back to execCommand when Clipboard API is restricted
    }
  }
  if (typeof document === 'undefined') return false
  const el = document.createElement('textarea')
  el.value = text
  el.setAttribute('readonly', '')
  el.style.position = 'fixed'
  el.style.opacity = '0'
  document.body.appendChild(el)
  el.select()
  let ok
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(el)
  return ok
}

export default function ShareModal({ user, year, demoMode = false, onExitDemo, onClose }) {
  const [shares, setShares] = useState([])
  const [loading, setLoading] = useState(!demoMode)
  const [creating, setCreating] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [portableUrl, setPortableUrl] = useState('')
  const [info, setInfo] = useState('')
  const [err, setErr] = useState('')
  const [copiedKey, setCopiedKey] = useState(null)
  const [qrExpanded, setQrExpanded] = useState(false)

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
      if (e?.code === 'permission-denied' || /permissions/i.test(e?.message || '')) {
        setPortableUrl((prev) => prev || inlineShareUrlFor(year))
        setInfo('Firestore /shares rules are not published yet — using a direct portable share link & QR code instead.')
      } else {
        setErr(e?.message || 'Could not load saved share links.')
      }
    } finally {
      setLoading(false)
    }
  }, [demoMode, uid, year])

  useEffect(() => {
    void refreshShares()
  }, [refreshShares])

  const onCreate = async () => {
    setErr('')
    setInfo('')
    if (demoMode || !uid) {
      setPortableUrl(inlineShareUrlFor(year))
      setInfo('Generated a portable share link for this structure.')
      return
    }
    setCreating(true)
    try {
      const created = await createShare(uid, year)
      setShares((prev) => [created, ...prev])
      setActiveId(created.id)
      setPortableUrl('')
    } catch (e) {
      const fallback = inlineShareUrlFor(year)
      setPortableUrl(fallback)
      if (e?.code === 'permission-denied' || /permissions/i.test(e?.message || '')) {
        setInfo(
          'Firestore /shares rules are not published yet — generated a direct portable share link & QR code instead.'
        )
      } else {
        setInfo('Cloud share could not be saved right now — generated a direct portable share link & QR code instead.')
      }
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
  const activeUrl = activeShare ? shareUrlFor(activeShare.id) : portableUrl
  const activeKey = activeShare ? activeShare.id : portableUrl ? 'portable' : null

  const copyUrl = async (url, key) => {
    const ok = await copyText(url)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000)
    } else {
      const input = document.getElementById('share-active-url')
      input?.focus?.()
      input?.select?.()
      setErr('Clipboard access was blocked — press Ctrl+C / Cmd+C to copy the selected link.')
    }
  }

  const nativeShare = async () => {
    if (!activeUrl || typeof navigator === 'undefined' || !navigator.share) return
    try {
      await navigator.share({
        title: `${activeShare?.year?.name || year.name || 'Academic Year'} — Attendance Tracker`,
        text: 'Import our class schedule, subjects, and holidays into Attendance Tracker.',
        url: activeUrl,
      })
    } catch (e) {
      if (e?.name !== 'AbortError') {
        await copyUrl(activeUrl, activeKey)
      }
    }
  }

  return (
    <Dialog label="Share academic structure" title="Share academic structure" onClose={onClose} className="share-modal">
      <p className="mut small-note">
        Shares only <b>{year.name}</b>’s term dates, target %, subjects, weekly timetable, and holidays — never your
        attendance records, email, or preferences.
      </p>

      <div className="acts" style={{ marginTop: 0 }}>
        <button type="button" className="big" disabled={creating} onClick={onCreate}>
          {creating ? 'Creating link…' : `Create link for ${year.name}`}
        </button>
        {demoMode && onExitDemo && (
          <button
            type="button"
            className="ghost"
            onClick={() => {
              onExitDemo()
              onClose()
            }}
          >
            Exit Demo Mode
          </button>
        )}
      </div>

      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      {info && (
        <p className="ok-note" role="status" style={{ marginTop: 0 }}>
          {info}
        </p>
      )}

      {activeUrl && (
        <div className={`share-active-box share-active-grid ${qrExpanded ? 'is-qr-expanded' : ''}`}>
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
              <button type="button" onClick={() => copyUrl(activeUrl, activeKey)}>
                {copiedKey === activeKey ? '✓ Copied link' : 'Copy link'}
              </button>
              <button
                type="button"
                className="ghost"
                aria-pressed={qrExpanded}
                onClick={() => setQrExpanded((v) => !v)}
              >
                {qrExpanded ? 'Shrink QR' : 'Enlarge QR'}
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button type="button" className="ghost" onClick={nativeShare}>
                  Share…
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            className="qr-toggle-btn"
            aria-label={qrExpanded ? 'Shrink QR code' : 'Enlarge QR code for easier scanning'}
            onClick={() => setQrExpanded((v) => !v)}
          >
            <QrCode value={activeUrl} size={qrExpanded ? 248 : 132} />
          </button>
        </div>
      )}

      {!demoMode && (
        <div className="share-list">
          <h3>Your saved links</h3>
          {loading ? (
            <p className="mut small-note">Loading your links…</p>
          ) : shares.length === 0 ? (
            <p className="mut small-note">No saved cloud share links yet.</p>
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
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      setActiveId(s.id)
                      setPortableUrl('')
                    }}
                  >
                    QR / Link
                  </button>
                  <button type="button" className="ghost" onClick={() => copyUrl(shareUrlFor(s.id), s.id)}>
                    {copiedKey === s.id ? '✓' : 'Copy'}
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
      )}
    </Dialog>
  )
}

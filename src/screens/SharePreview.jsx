// SPDX-License-Identifier: MIT

import { useEffect, useState } from 'react'
import { getShare } from '../services/persistence'
import { scheduleHours, scheduleSid, subjectColor } from '../domain/calc'
import { DOW } from '../constants'
import { AuthForm } from '../components/AuthForm'

export default function SharePreview({
  shareId,
  valid,
  inlineYear = null,
  pendingToken = '',
  user,
  season,
  tone,
  onImport,
  onDismiss,
}) {
  const [state, setState] = useState(() =>
    inlineYear
      ? { status: 'ok', share: { year: inlineYear }, err: '' }
      : { status: valid ? 'loading' : 'invalid', share: null, err: '' }
  )
  const [mode, setMode] = useState('in')

  useEffect(() => {
    if (inlineYear) {
      setState({ status: 'ok', share: { year: inlineYear }, err: '' })
      return undefined
    }
    if (!valid) {
      setState({ status: 'invalid', share: null, err: '' })
      return undefined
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
    return () => {
      cancelled = true
    }
  }, [shareId, valid, inlineYear])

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
                <button type="button" className="big" onClick={onDismiss}>
                  Go to Attendance Tracker
                </button>
              </div>
            </>
          )}

          {state.status === 'unsupported' && (
            <>
              <span className="status-pill warn">! Update required</span>
              <h2>Newer share format (v{state.share?.schemaVersion})</h2>
              <p className="mut">
                This link was created by a newer version of Attendance Tracker. Refresh the app to open it.
              </p>
              <div className="acts">
                <button type="button" className="big" onClick={() => window.location.reload()}>
                  Refresh page
                </button>
                <button type="button" className="ghost" onClick={onDismiss}>
                  Go to Attendance Tracker
                </button>
              </div>
            </>
          )}

          {state.status === 'error' && (
            <>
              <span className="status-pill bad">✕ Error</span>
              <h2>Couldn’t load share link</h2>
              <p className="mut">{state.err}</p>
              <div className="acts">
                <button type="button" className="big" onClick={() => window.location.reload()}>
                  Retry
                </button>
                <button type="button" className="ghost" onClick={onDismiss}>
                  Go to Attendance Tracker
                </button>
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
              <p className="mut">
                {y.start} to {y.end} · {(y.subjects || []).length} subjects · {(y.holidays || []).length} holidays
              </p>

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
                    .map((item) => ({
                      id: scheduleSid(item),
                      hours: scheduleHours(item),
                      sub: subjectById.get(scheduleSid(item)),
                    }))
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
                  <button type="button" className="big" onClick={() => onImport(y)}>
                    Customize &amp; import year
                  </button>
                  <button type="button" className="ghost" onClick={onDismiss}>
                    Not now
                  </button>
                </div>
              ) : (
                <div className="share-signin-box">
                  <h3>Sign in to import this year</h3>
                  <p className="mut small-note">
                    You can edit subjects, electives, lab durations, and holidays before saving.
                  </p>
                  <AuthForm mode={mode} setMode={setMode} pendingShareId={pendingToken || shareId} />
                  <button type="button" className="ghost full-btn" style={{ marginTop: 8 }} onClick={onDismiss}>
                    Back to main page
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  )
}

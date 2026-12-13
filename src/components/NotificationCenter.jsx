// SPDX-License-Identifier: MIT

import { useEffect, useMemo } from 'react'
import { iso, stats, unmarkedDays } from '../domain/calc'
import { computeRecoveryPlan } from '../domain/events'

export default function NotificationCenter({
  year,
  notifications,
  muteCelebrations,
  onToggleMute,
  onMarkAllRead,
  onClear,
  onOpenDate,
  onClose,
}) {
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

  const today = iso(new Date())
  const st = useMemo(() => (year ? stats(year, today) : null), [year, today])
  const recoveryPlans = useMemo(() => {
    if (!year || !st) return []
    return st.rows
      .filter((r) => r.cond > 0 && r.pct < r.target && r.need > 0 && r.need <= r.remaining)
      .map((r) => ({ row: r, plan: computeRecoveryPlan(year, r, today) }))
  }, [year, st, today])
  const unmarked = useMemo(() => (year ? unmarkedDays(year, today) : []), [year, today])

  return (
    <>
      <div className="sheet-backdrop notif-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="card notif-modal" role="dialog" aria-modal="true" aria-label="Notification centre">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="settings-head">
          <h3>Notification centre</h3>
          <button type="button" className="ghost" onClick={onClose}>
            Done
          </button>
        </div>

        <label className="settings-check">
          <input type="checkbox" checked={muteCelebrations} onChange={onToggleMute} />
          <span>Mute celebrations &amp; confetti</span>
        </label>

        {(unmarked.length > 0 || recoveryPlans.length > 0) && (
          <div className="notif-insights">
            <h4>Active suggestions</h4>
            {unmarked.length > 0 && (
              <div className="notif-item notif-warn">
                <span className="notif-sev" aria-label="Warning">
                  ! Warning
                </span>
                <div className="notif-copy">
                  <strong>
                    {unmarked.length} unmarked past {unmarked.length === 1 ? 'day' : 'days'}
                  </strong>
                  <span className="mut small-note">Start logging at {unmarked[0]} so percentages stay accurate.</span>
                </div>
                <button type="button" className="ghost" onClick={() => onOpenDate(unmarked[0])}>
                  Fill {unmarked[0]} →
                </button>
              </div>
            )}
            {recoveryPlans.map(({ row, plan }) => (
              <div key={row.id} className="notif-item notif-info">
                <span className="notif-sev" aria-label="Recovery plan">
                  → Plan
                </span>
                <div className="notif-copy">
                  <strong>
                    {row.name}: attend next {row.need}
                  </strong>
                  <span className="mut small-note">
                    {plan?.expectedDate
                      ? `Expected back at ${row.target}% by ${plan.expectedDate}.`
                      : `Need ${row.need} more to reach ${row.target}%.`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="notif-head-row">
          <h4>Recent alerts</h4>
          {notifications.length > 0 && (
            <div className="notif-hdr-btns">
              <button type="button" className="ghost" onClick={onMarkAllRead}>
                Mark all read
              </button>
              <button type="button" className="ghost" onClick={onClear}>
                Clear
              </button>
            </div>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="mut small-note">No alerts or milestones recorded yet.</p>
        ) : (
          <div className="notif-list">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`notif-item notif-${item.severity || 'info'} ${item.read ? 'is-read' : ''}`}
              >
                <span className="notif-sev" aria-hidden="true">
                  {item.icon || 'ℹ'}
                </span>
                <div className="notif-copy">
                  <strong>{item.title}</strong>
                  <span className="mut small-note">{item.body}</span>
                  {item.ts && <span className="mut tiny-ts">{new Date(item.ts).toLocaleString()}</span>}
                </div>
                {item.actionDate && (
                  <button type="button" className="ghost" onClick={() => onOpenDate(item.actionDate)}>
                    Open
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

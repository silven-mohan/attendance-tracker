// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { csvCell, days, iso, stats, subjectColor, subjectTarget, tally } from '../domain/calc'
import { computeRecoveryPlan } from '../domain/events'
import { monthName, pct } from '../constants'
import { AttBar } from '../components/AttBar'
import { EmptyState, StatusBadge } from '../components/ui/Primitives'

export default function Reports({ y, season, tone, notify, goLog }) {
  const today = iso(new Date())
  const months = [...new Set(days(y).map((d) => d.slice(0, 7)))]
  const cur = today.slice(0, 7)
  const [scope, setScope] = useState(months.includes(cur) ? cur : months[0] || 'all')

  const isAllTerm = scope === 'all'
  const termStats = stats(y, today)
  const rows = isAllTerm ? termStats.rows : tally(y, (d) => d.startsWith(scope), today)

  const c = rows.reduce((a, r) => a + r.cond, 0)
  const a = rows.reduce((q, r) => q + r.att, 0)
  const overallPct = c ? (a / c) * 100 : null
  const compliantCount = rows.filter((r) => r.cond > 0 && (r.att / r.cond) * 100 >= subjectTarget(y, r)).length
  const activeCount = rows.filter((r) => r.cond > 0).length

  const recoveryPlans = termStats.rows
    .filter((r) => r.cond > 0 && r.pct < r.target)
    .map((r) => ({ row: r, plan: computeRecoveryPlan(y, r, today) }))

  const scopeLabel = isAllTerm ? 'Full Term' : monthName(scope)

  const csv = () => {
    const body = [
      ['Code', 'Subject', 'Type', 'Min %', 'Held', 'Attended', 'Percent'].map(csvCell).join(','),
      ...rows.map((r) =>
        [
          csvCell(r.code || ''),
          csvCell(r.name),
          csvCell(r.type || ''),
          csvCell(`${subjectTarget(y, r)}%`),
          r.cond,
          r.att,
          r.cond ? ((r.att / r.cond) * 100).toFixed(1) : '',
        ].join(',')
      ),
      ['', csvCell('Overall'), '', csvCell(`${y.target || 75}%`), c, a, c ? ((a / c) * 100).toFixed(1) : ''].join(','),
    ].join('\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    const l = document.createElement('a')
    l.href = url
    l.download = `${y.name}-${scope}.csv`
    l.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section className="reports-stack">
      <div className="card rep">
        <div className="rep-head">
          <div className="rep-actions">
            <select
              id="report-class-range-select"
              name="reportClassRange"
              aria-label="Class attendance range"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">All Term ({y.name})</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}
                </option>
              ))}
            </select>
            <button type="button" className="ghost" disabled={c === 0} onClick={csv}>
              Download CSV
            </button>
            <button type="button" className="ghost" onClick={() => window.print()}>
              Print / PDF
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() =>
                notify(
                  `${scopeLabel} report`,
                  c ? `Attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.'
                )
              }
            >
              Preview summary alert
            </button>
          </div>
          <div className="rep-kpis">
            <span className="kpi-chip">
              Held <b>{c}</b>
            </span>
            <span className="kpi-chip">
              Attended <b>{a}</b>
            </span>
            <span className="kpi-chip">
              Rate <b>{pct(overallPct)}</b>
            </span>
            {activeCount > 0 && (
              <span className="kpi-chip">
                On target{' '}
                <b>
                  {compliantCount}/{activeCount}
                </b>
              </span>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <h2 className="sr-only">Subject attendance breakdown</h2>
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Min %</th>
                <th>Held</th>
                <th>Attended</th>
                <th>Progress</th>
                <th>Percent</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => {
                const p = r.cond ? (r.att / r.cond) * 100 : null
                const target = subjectTarget(y, r)
                const col = subjectColor(r, idx, season, tone)
                const termRow = termStats.rows.find((tr) => tr.id === r.id)
                const statusBadge =
                  p == null ? (
                    <StatusBadge tone="neutral">No logs</StatusBadge>
                  ) : p >= target ? (
                    <StatusBadge tone="good">On track</StatusBadge>
                  ) : termRow && termRow.need > termRow.remaining ? (
                    <StatusBadge tone="bad">Unreachable</StatusBadge>
                  ) : (
                    <StatusBadge tone="warn">Below {target}%</StatusBadge>
                  )

                return (
                  <tr key={r.id}>
                    <td data-label="Subject">
                      <div className="rep-sub-cell">
                        <i style={{ background: col }} />
                        <div className="rep-sub-meta">
                          <span>{r.name}</span>
                          {(r.code || r.type) && (
                            <span className="rep-sub-code mono">{[r.code, r.type].filter(Boolean).join(' · ')}</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Min %" className="mono mut">
                      {target}%
                    </td>
                    <td data-label="Held" className="mono">
                      {r.cond}
                    </td>
                    <td data-label="Attended" className="mono">
                      {r.att}
                    </td>
                    <td data-label="Progress" className="rep-progress-cell">
                      <AttBar
                        pct={p ?? 0}
                        target={target}
                        color={col}
                        size="sm"
                        delay={idx * 25}
                        subjectName={r.name}
                      />
                    </td>
                    <td
                      data-label="Percent"
                      className="mono"
                      style={{ color: p == null ? 'var(--mut)' : p < target ? 'var(--bad)' : 'var(--good)' }}
                    >
                      {pct(p)}
                    </td>
                    <td data-label="Status">{statusBadge}</td>
                  </tr>
                )
              })}
              <tr className="tot">
                <td data-label="Subject">Overall ({scopeLabel})</td>
                <td data-label="Min %" className="mono">
                  {y.target || 75}%
                </td>
                <td data-label="Held" className="mono">
                  {c}
                </td>
                <td data-label="Attended" className="mono">
                  {a}
                </td>
                <td data-label="Progress" className="rep-progress-cell">
                  <AttBar
                    pct={overallPct ?? 0}
                    target={y.target || 75}
                    color="var(--acc)"
                    size="sm"
                    subjectName={`Overall (${scopeLabel})`}
                  />
                </td>
                <td data-label="Percent" className="mono">
                  {pct(overallPct)}
                </td>
                <td data-label="Status">
                  {overallPct == null ? (
                    <StatusBadge tone="neutral">No logs</StatusBadge>
                  ) : overallPct >= (y.target || 75) ? (
                    <StatusBadge tone="good">Meeting goal</StatusBadge>
                  ) : (
                    <StatusBadge tone="warn">Needs focus</StatusBadge>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {c === 0 && (
          <EmptyState
            season={season}
            title={`Nothing logged for ${scopeLabel}`}
            description="Record attendance in the Log calendar to generate subject breakdowns and CSV exports."
            actionLabel={goLog ? 'Open Attendance Log' : undefined}
            onAction={goLog ? () => goLog(scope !== 'all' ? `${scope}-01` : today) : undefined}
          />
        )}
      </div>

      {recoveryPlans.length > 0 && (
        <div className="card recovery-card">
          <h2>Recovery Planner (Full Term)</h2>
          <p className="mut small-note">
            Consecutive upcoming classes needed for subjects currently below their minimum threshold.
          </p>
          <div className="recovery-grid">
            {recoveryPlans.map(({ row, plan }) => (
              <div key={row.id} className="recovery-item">
                <div className="recovery-item-head">
                  <strong>
                    {row.code ? `${row.code} · ` : ''}
                    {row.name}
                  </strong>
                  <span className="mono" style={{ color: 'var(--bad)', fontWeight: 700 }}>
                    {pct(row.pct)} / {row.target}%
                  </span>
                </div>
                <span className="mut small-note">
                  {row.need > row.remaining
                    ? `Cannot reach ${row.target}% (${row.remaining} left, ${row.need} needed).`
                    : plan?.expectedDate
                      ? `Attend next ${plan.need} classes — recovers by ${plan.expectedDate}.`
                      : `Attend next ${row.need} classes (${row.remaining} remaining).`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

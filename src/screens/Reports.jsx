// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { csvCell, days, iso, subjectColor, subjectTarget, tally } from '../domain/calc'
import { monthName, pct } from '../constants'
import { useInViewPause } from '../hooks/useMediaQuery'
import { AttBar } from '../components/AttBar'

export default function Reports({ y, season, tone, notify }) {
  const months = [...new Set(days(y).map((d) => d.slice(0, 7)))]
  const cur = iso(new Date()).slice(0, 7)
  const [ym, setYm] = useState(months.includes(cur) ? cur : months[0])
  const rows = tally(y, (d) => d.startsWith(ym))
  const c = rows.reduce((a, r) => a + r.cond, 0)
  const a = rows.reduce((q, r) => q + r.att, 0)
  const overallPct = c ? (a / c) * 100 : null

  const repRef = useInViewPause()
  const csv = () => {
    const body = [
      ['Subject', 'Min %', 'Held', 'Attended', 'Percent'].map(csvCell).join(','),
      ...rows.map((r) =>
        [
          csvCell(r.name),
          csvCell(`${subjectTarget(y, r)}%`),
          r.cond,
          r.att,
          r.cond ? ((r.att / r.cond) * 100).toFixed(1) : '',
        ].join(',')
      ),
      [csvCell('Overall'), csvCell(`${y.target || 75}%`), c, a, c ? ((a / c) * 100).toFixed(1) : ''].join(','),
    ].join('\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }))
    const l = document.createElement('a')
    l.href = url
    l.download = `${y.name}-${ym}.csv`
    l.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section ref={repRef} className="card rep">
      <div className="rep-head">
        <div className="acts" style={{ marginTop: 0 }}>
          <select aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
          <button type="button" className="ghost" onClick={csv}>
            Download CSV
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() =>
              notify(
                `${monthName(ym)} report`,
                c ? `Attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.'
              )
            }
          >
            Send notification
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
            Month <b>{pct(overallPct)}</b>
          </span>
        </div>
      </div>

      <div className="rep-bars">
        {rows.map((r, idx) => {
          const p = r.cond ? (r.att / r.cond) * 100 : 0
          const target = subjectTarget(y, r)
          const col = subjectColor(r, idx, season, tone)
          return (
            <div key={r.id} className="rep-bar-row">
              <span className="rep-bar-lbl">
                <i style={{ background: col }} />
                {r.name}
              </span>
              <AttBar pct={p} target={target} color={col} size="md" delay={idx * 35} />
              <span className="mono rep-bar-val">{r.cond ? pct(p) : '–'}</span>
            </div>
          )
        })}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Min %</th>
              <th>Held</th>
              <th>Attended</th>
              <th>Percent</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const p = r.cond ? (r.att / r.cond) * 100 : null
              const target = subjectTarget(y, r)
              return (
                <tr key={r.id}>
                  <td data-label="Subject">
                    <i style={{ background: subjectColor(r, idx, season, tone) }} />
                    {r.name}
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
                  <td
                    data-label="Percent"
                    className="mono"
                    style={{ color: p == null ? 'var(--mut)' : p < target ? 'var(--bad)' : 'var(--good)' }}
                  >
                    {pct(p)}
                  </td>
                </tr>
              )
            })}
            <tr className="tot">
              <td data-label="Subject">Overall</td>
              <td data-label="Min %" className="mono">
                {y.target || 75}%
              </td>
              <td data-label="Held" className="mono">
                {c}
              </td>
              <td data-label="Attended" className="mono">
                {a}
              </td>
              <td data-label="Percent" className="mono">
                {pct(overallPct)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {c === 0 && <p className="mut">Nothing logged for this month yet.</p>}
    </section>
  )
}

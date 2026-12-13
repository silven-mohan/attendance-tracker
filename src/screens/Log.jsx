// SPDX-License-Identifier: MIT

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  conducted,
  daySummary,
  holidayOn,
  iso,
  isUnscheduledHoliday,
  logged,
  parse,
  subjectColor,
} from '../domain/calc'
import { monthName } from '../constants'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { spawnSparkles } from '../components/sparkles'
import { Step } from '../components/Step'
import { StatusBadge } from '../components/ui/Primitives'

function DayEditor({ y, season, tone, date, onSave, sheetOpen, onCloseSheet }) {
  const today = iso(new Date())
  const isFuture = date > today
  const r0 = y.records[date] || {}
  const [status, setStatus] = useState(r0.status || 'normal')
  const [cond, setCond] = useState(r0.cond || {})
  const [att, setAtt] = useState(isFuture ? {} : r0.att || {})
  const hasSnapshot = Boolean(r0.condSnapshot && Object.keys(cond).length > 0 && status !== 'holiday')
  const eff = {
    ...y,
    records: { ...y.records, [date]: { status, cond, ...(hasSnapshot ? { condSnapshot: true } : {}) } },
  }
  const rows = y.subjects
    .map((s, idx) => ({ s, idx, c: conducted(eff, date, s.id) }))
    .filter((x) => x.c > 0 || cond[x.s.id] != null)
  const hol = holidayOn(y, date)
  const noScheduledSubjects = isUnscheduledHoliday(y, date)
  const weekdayLong = parse(date).toLocaleDateString('en', { weekday: 'long' })
  const a = (s, c) => Math.min(att[s.id] ?? c, c)

  const commit = (e) => {
    if (isFuture) {
      if (status === 'holiday') {
        onSave(date, { status: 'holiday' }, e?.currentTarget)
      } else if (status === 'working' || Object.keys(cond).length > 0) {
        onSave(date, { status, ...(Object.keys(cond).length > 0 ? { cond } : {}) }, e?.currentTarget)
      } else {
        onSave(date, null, e?.currentTarget)
      }
      return
    }
    if (status === 'holiday') {
      onSave(date, { status: 'holiday' }, e?.currentTarget)
      return
    }
    const o = {}
    const nextCond = { ...cond }
    rows.forEach(({ s, c }) => {
      nextCond[s.id] = c
      o[s.id] = a(s, c)
    })
    onSave(date, { status, cond: nextCond, att: o }, e?.currentTarget)
  }

  return (
    <div className={`card day ${sheetOpen ? 'is-sheet-open' : ''}`}>
      <div className="sheet-handle" aria-hidden="true" />
      <div className="day-head">
        <h2>{parse(date).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        <div className="day-head-badges">
          {hol && <StatusBadge tone="neutral">Public holiday: {hol.name}</StatusBadge>}
          {!hol && noScheduledSubjects && status !== 'holiday' && (
            <StatusBadge tone="neutral">Off day · Holiday</StatusBadge>
          )}
          <button type="button" className="ghost sheet-close" onClick={onCloseSheet} aria-label="Close day editor">
            Done
          </button>
        </div>
      </div>

      <div className="seg day-seg" role="group" aria-label="Day type">
        {[
          ['normal', 'Regular day'],
          ['holiday', 'Holiday'],
          ['working', 'Working day'],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={status === k ? 'on' : ''}
            aria-pressed={status === k}
            onClick={() => setStatus(k)}
          >
            {l}
          </button>
        ))}
      </div>

      {isFuture && (
        <p className="mut small-note">
          Future date — you can mark it as a holiday or working day, and log attendance once the day arrives.
        </p>
      )}
      {status === 'holiday' && <p className="mut small-note">Marked as a holiday — 0 classes counted for this date.</p>}
      {status !== 'holiday' && rows.length === 0 && noScheduledSubjects && (
        <p className="mut small-note">
          No subjects are scheduled on {weekdayLong}s, so this day is treated as a holiday. Add an extra session below
          if a makeup class took place.
        </p>
      )}
      {status !== 'holiday' && rows.length === 0 && !noScheduledSubjects && hol && (
        <p className="mut small-note">
          Public holiday ({hol.name}). Switch to “Working day” above if classes were held.
        </p>
      )}

      {rows.map(({ s, idx, c }) => {
        const curAtt = a(s, c)
        return (
          <div className="row day-row" key={s.id}>
            <span className="sub-label">
              <i style={{ background: subjectColor(s, idx, season, tone) }} />
              <span className="sub-label-meta">
                <span>{s.name}</span>
                {(s.code || s.type) && (
                  <span className="sub-label-code mono">{[s.code, s.type].filter(Boolean).join(' · ')}</span>
                )}
              </span>
            </span>
            <div className="steppers">
              <label>
                Held
                <Step
                  v={c}
                  min={0}
                  max={12}
                  label="held"
                  set={(v) => {
                    setCond({ ...cond, [s.id]: v })
                    setAtt({ ...att, [s.id]: Math.min(curAtt, v) })
                  }}
                />
              </label>
              {!isFuture && (
                <>
                  <label>
                    Attended
                    <Step v={curAtt} min={0} max={c} label="attended" set={(v) => setAtt({ ...att, [s.id]: v })} />
                  </label>
                  {c > 0 && (
                    <div className="quick-mark-btns">
                      <button
                        type="button"
                        className={curAtt === c ? 'is-present' : 'ghost'}
                        onClick={() => setAtt({ ...att, [s.id]: c })}
                        title={`Mark all ${c} attended`}
                      >
                        ✓ Full
                      </button>
                      <button
                        type="button"
                        className={curAtt === 0 ? 'is-absent' : 'ghost'}
                        onClick={() => setAtt({ ...att, [s.id]: 0 })}
                        title="Mark absent (0 attended)"
                      >
                        ✕ 0
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )
      })}

      {status !== 'holiday' && (
        <div className="extra-row">
          <select
            id="log-extra-session"
            name="extraSession"
            value=""
            onChange={(e) =>
              e.target.value && setCond({ ...cond, [e.target.value]: (conducted(eff, date, e.target.value) || 0) + 1 })
            }
            aria-label="Add extra session"
          >
            <option value="">+ Add extra class / hour…</option>
            {y.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code ? `${s.code} · ${s.name}` : s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="acts">
        <button type="button" className="big" onClick={commit}>
          {isFuture ? 'Save day mark' : 'Save day'}
        </button>
        {!isFuture && rows.length > 0 && (
          <button
            type="button"
            className="ghost"
            onClick={(e) => {
              setAtt(Object.fromEntries(rows.map(({ s, c }) => [s.id, c])))
              spawnSparkles(e.currentTarget)
            }}
          >
            All attended
          </button>
        )}
        {y.records[date] && (
          <button type="button" className="ghost" onClick={() => onSave(date, null)}>
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

export default function Log({ y, season, tone, date, setDate, appEl, onSave }) {
  const [ym, setYm] = useState(date.slice(0, 7))
  const [calDir, setCalDir] = useState(1)
  const [sheetOpen, setSheetOpen] = useState(false)
  const isSheetMode = useMediaQuery('(max-width: 820px)')

  useEffect(() => {
    const nextYm = date.slice(0, 7)
    if (nextYm !== ym) {
      setCalDir(nextYm >= ym ? 1 : -1)
      setYm(nextYm)
    }
  }, [date, ym])

  useEffect(() => {
    if (!sheetOpen || !isSheetMode) return undefined
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') setSheetOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [sheetOpen, isSheetMode])

  const first = parse(ym + '-01')
  const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = [
    ...Array(first.getDay()).fill(null),
    ...Array.from({ length: n }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth(), i + 1))),
  ]
  const today = iso(new Date())

  const shift = (k) => {
    setCalDir(k)
    const d = new Date(first.getFullYear(), first.getMonth() + k, 1)
    setYm(iso(d).slice(0, 7))
  }
  const jumpToday = () => {
    setCalDir(today.slice(0, 7) >= ym ? 1 : -1)
    setDate(today)
    setYm(today.slice(0, 7))
    setSheetOpen(true)
  }

  const cls = (d) => {
    if (d < y.start || d > y.end) return 'out'
    const r = y.records[d]
    const held = y.subjects.reduce((a, s) => a + conducted(y, d, s.id), 0)
    if (r?.status === 'holiday' || (!r && holidayOn(y, d))) return 'hol'
    if (logged(r) && held > 0) return 'done'
    if (held === 0 && r?.status !== 'working') return 'hol'
    if (logged(r)) return 'done'
    return held > 0 && d <= today ? 'due' : ''
  }

  const monthHistory = useMemo(() => {
    const startOfMonth = parse(ym + '-01')
    const daysInMonth = new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() + 1, 0).getDate()
    const items = []
    for (let i = daysInMonth; i >= 1; i--) {
      const d = iso(new Date(startOfMonth.getFullYear(), startOfMonth.getMonth(), i))
      if (d < y.start || d > y.end || d > today) continue
      const r = y.records[d]
      const info = daySummary(y, d)
      if (r?.status === 'holiday') {
        items.push({ d, type: 'holiday', label: 'Marked holiday' })
      } else if (logged(r) && info.held > 0) {
        items.push({ d, type: 'logged', label: `${info.att}/${info.held} attended` })
      } else if (info.held > 0 && d < today) {
        items.push({ d, type: 'unmarked', label: `${info.held} unmarked` })
      }
    }
    return items.slice(0, 14)
  }, [ym, today, y])

  const sheetNodes = (
    <>
      {sheetOpen && <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
      <DayEditor
        key={date + JSON.stringify(y.records[date] || 0)}
        y={y}
        season={season}
        tone={tone}
        date={date}
        onSave={onSave}
        sheetOpen={sheetOpen}
        onCloseSheet={() => setSheetOpen(false)}
      />
    </>
  )

  return (
    <section className="log">
      <div className="log-left">
        <div className="card cal-card">
          <div className="mhead">
            <button type="button" className="ghost icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
              ‹
            </button>
            <div className="mhead-mid">
              <b>{monthName(ym)}</b>
              {ym !== today.slice(0, 7) && today >= y.start && today <= y.end && (
                <button type="button" className="today-btn" onClick={jumpToday}>
                  Today
                </button>
              )}
            </div>
            <button type="button" className="ghost icon-btn" onClick={() => shift(1)} aria-label="Next month">
              ›
            </button>
          </div>
          <div className={`cal ${calDir > 0 ? 'cal-next' : 'cal-prev'}`} key={ym}>
            {'SMTWTFS'.split('').map((c, i) => (
              <span key={i} className="dh">
                {c}
              </span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={'e' + i} />
              const st = cls(d)
              const info = st === 'out' ? { held: 0, ratio: null, dots: [] } : daySummary(y, d)
              const style = info.ratio != null ? { '--heat': `${Math.round(14 + info.ratio * 34)}%` } : undefined
              return (
                <button
                  key={d}
                  type="button"
                  disabled={st === 'out'}
                  style={style}
                  className={`${st} ${d === date ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                  onClick={() => {
                    setDate(d)
                    setSheetOpen(true)
                  }}
                  title={info.held > 0 ? `${info.held} classes` : 'Holiday / Off'}
                >
                  <span>{+d.slice(8)}</span>
                  {info.dots.length > 0 && st !== 'hol' && (
                    <span className="cal-dots" aria-hidden="true">
                      {info.dots.map((s) => (
                        <em key={s.id} style={{ background: subjectColor(s, y.subjects.indexOf(s), season, tone) }} />
                      ))}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="cal-foot">
            <p className="legend mut">
              <span className="legend-item">
                <i className="done" /> Logged
              </span>
              <span className="legend-item">
                <i className="due" /> Needs log
              </span>
              <span className="legend-item">
                <i className="hol" /> Holiday / Off
              </span>
            </p>
            <button type="button" className="ghost sheet-fab" onClick={() => setSheetOpen(true)}>
              Edit {parse(date).toLocaleDateString('en', { day: 'numeric', month: 'short' })}
            </button>
          </div>
        </div>

        <div className="card history-card">
          <h2>Recent activity · {monthName(ym)}</h2>
          {monthHistory.length === 0 ? (
            <p className="mut small-note">No logged or scheduled past days in this month yet.</p>
          ) : (
            <div className="history-list">
              {monthHistory.map((item) => (
                <button
                  key={item.d}
                  type="button"
                  className={`history-item ${item.d === date ? 'is-selected' : ''}`}
                  onClick={() => {
                    setDate(item.d)
                    setSheetOpen(true)
                  }}
                >
                  <span className="history-date mono">{item.d}</span>
                  <StatusBadge tone={item.type === 'unmarked' ? 'warn' : item.type === 'holiday' ? 'neutral' : 'good'}>
                    {item.label}
                  </StatusBadge>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {isSheetMode && sheetOpen && appEl ? (
        createPortal(sheetNodes, appEl)
      ) : (
        <DayEditor
          key={date + JSON.stringify(y.records[date] || 0)}
          y={y}
          season={season}
          tone={tone}
          date={date}
          onSave={onSave}
          sheetOpen={false}
          onCloseSheet={() => setSheetOpen(false)}
        />
      )}
    </section>
  )
}

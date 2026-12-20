// SPDX-License-Identifier: MIT

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  applyClassPercentages,
  baseScheduledHoursForSubject,
  conducted,
  daySummary,
  holidayOn,
  iso,
  isUnscheduledHoliday,
  logged,
  parse,
  subjectColor,
  summarizeClassSubjects,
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
  const allDayRows = y.subjects.map((s, idx) => ({
    s,
    idx,
    c: conducted(eff, date, s.id),
    sched: baseScheduledHoursForSubject(y, date, s.id),
  }))
  const rows = allDayRows.filter((x) => x.c > 0)
  const removedRows =
    status === 'holiday'
      ? []
      : allDayRows.filter((x) => x.c === 0 && cond[x.s.id] === 0 && (x.sched > 0 || r0.cond?.[x.s.id] === 0))
  const hol = holidayOn(y, date)
  const noScheduledSubjects = isUnscheduledHoliday(y, date)
  const weekdayLong = parse(date).toLocaleDateString('en', { weekday: 'long' })
  const a = (s, c) => Math.min(att[s.id] ?? c, c)

  const removeSubject = (sid) => {
    const sched = baseScheduledHoursForSubject(y, date, sid)
    if (sched > 0 || hasSnapshot) {
      setCond({ ...cond, [sid]: 0 })
    } else {
      const nextCond = { ...cond }
      delete nextCond[sid]
      setCond(nextCond)
    }
    const nextAtt = { ...att }
    delete nextAtt[sid]
    setAtt(nextAtt)
  }

  const restoreSubject = (sid) => {
    const sched = baseScheduledHoursForSubject(y, date, sid)
    if (sched > 0 && !hasSnapshot) {
      const nextCond = { ...cond }
      delete nextCond[sid]
      setCond(nextCond)
      setAtt({ ...att, [sid]: sched })
    } else {
      const targetH = Math.max(1, sched || 1)
      setCond({ ...cond, [sid]: targetH })
      setAtt({ ...att, [sid]: targetH })
    }
  }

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
          Future date — you can mark it as a holiday or working day, adjust classes, and log attendance once the day
          arrives.
        </p>
      )}
      {status === 'holiday' && <p className="mut small-note">Marked as a holiday — 0 classes counted for this date.</p>}
      {status !== 'holiday' && rows.length === 0 && noScheduledSubjects && removedRows.length === 0 && (
        <p className="mut small-note">
          No subjects are scheduled on {weekdayLong}s, so this day is treated as a holiday. Add an extra session below
          if a makeup class took place.
        </p>
      )}
      {status !== 'holiday' && rows.length === 0 && !noScheduledSubjects && hol && removedRows.length === 0 && (
        <p className="mut small-note">
          Public holiday ({hol.name}). Switch to “Working day” above if classes were held.
        </p>
      )}
      {status !== 'holiday' && rows.length === 0 && removedRows.length > 0 && (
        <p className="mut small-note">
          All classes were removed for this day. Restore any class below or save to count 0 classes.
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
                    if (v === 0) {
                      removeSubject(s.id)
                    } else {
                      setCond({ ...cond, [s.id]: v })
                      setAtt({ ...att, [s.id]: Math.min(curAtt, v) })
                    }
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
              <button
                type="button"
                className="ghost rm-class-btn"
                onClick={() => removeSubject(s.id)}
                title={`Remove ${s.name} for this day (e.g. teacher absent)`}
                aria-label={`Remove ${s.name} for this day`}
              >
                Remove
              </button>
            </div>
          </div>
        )
      })}

      {removedRows.length > 0 && (
        <div className="removed-classes-bar" role="region" aria-label="Removed classes">
          <span className="mut small-note">Removed for this day (0h):</span>
          <div className="removed-chips">
            {removedRows.map(({ s, idx }) => (
              <button
                key={s.id}
                type="button"
                className="ghost removed-chip"
                onClick={() => restoreSubject(s.id)}
                title={`Restore ${s.name} for this day`}
              >
                <i style={{ background: subjectColor(s, idx, season, tone) }} />
                <span>{s.code || s.name}</span>
                <span aria-hidden="true">↺</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {status !== 'holiday' && (
        <div className="extra-row">
          <select
            id="log-extra-session"
            name="extraSession"
            value=""
            onChange={(e) => {
              const sid = e.target.value
              if (!sid) return
              const nextHeld = (conducted(eff, date, sid) || 0) + 1
              setCond({ ...cond, [sid]: nextHeld })
              setAtt({ ...att, [sid]: (att[sid] ?? 0) + 1 })
            }}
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

function ClassPercentageCard({ y, season, tone, expanded, onToggle, onApplyClasses }) {
  const today = iso(new Date())
  const maxEnd = today < y.end ? (today >= y.start ? today : y.end) : y.end
  const [fromDate, setFromDate] = useState(y.start)
  const [toDate, setToDate] = useState(maxEnd)
  const [skipLogged, setSkipLogged] = useState(false)
  const [bulkPct, setBulkPct] = useState('')
  const [entries, setEntries] = useState({})
  const [err, setErr] = useState('')

  useEffect(() => {
    setFromDate(y.start)
    setToDate(today < y.end ? (today >= y.start ? today : y.end) : y.end)
    setEntries({})
    setBulkPct('')
    setErr('')
  }, [y.id, y.start, y.end, today])

  const summary = useMemo(
    () => summarizeClassSubjects(y, fromDate, toDate, today, skipLogged),
    [y, fromDate, toDate, today, skipLogged]
  )

  const setPreset = (kind) => {
    setErr('')
    if (kind === 'term') {
      setFromDate(y.start)
      setToDate(maxEnd)
      return
    }
    const base = parse(maxEnd)
    if (kind === 'thisMonth') {
      const mStart = iso(new Date(base.getFullYear(), base.getMonth(), 1))
      setFromDate(mStart < y.start ? y.start : mStart)
      setToDate(maxEnd)
    } else if (kind === 'lastMonth') {
      const prevStart = iso(new Date(base.getFullYear(), base.getMonth() - 1, 1))
      const prevEnd = iso(new Date(base.getFullYear(), base.getMonth(), 0))
      const clampedStart = prevStart < y.start ? y.start : prevStart
      const clampedEnd = prevEnd > maxEnd ? maxEnd : prevEnd
      if (clampedStart <= clampedEnd) {
        setFromDate(clampedStart)
        setToDate(clampedEnd)
      }
    }
  }

  const updateEntry = (sid, field, val) => {
    setErr('')
    setEntries((prev) => ({
      ...prev,
      [sid]: { ...(prev[sid] || {}), [field]: val },
    }))
  }

  const applyAllPct = () => {
    setErr('')
    const num = Number(bulkPct)
    if (bulkPct.trim() === '' || !Number.isFinite(num) || num < 0 || num > 100) {
      setErr('Enter a percentage between 0 and 100 to fill all subjects.')
      return
    }
    const next = { ...entries }
    const hasScheduled = summary.subjects.some((s) => s.scheduledHeld > 0)
    summary.subjects.forEach((s) => {
      if (!hasScheduled || s.scheduledHeld > 0) {
        next[s.id] = { ...(next[s.id] || {}), pct: String(num) }
      }
    })
    setEntries(next)
  }

  const handleApply = () => {
    setErr('')
    try {
      const res = applyClassPercentages(y, {
        fromDate,
        toDate,
        entries,
        skipLogged,
        today,
      })
      onApplyClasses?.(res.records, res.daysUpdated, res.applied)
    } catch (e) {
      setErr(e?.message || 'Could not apply class attendance.')
    }
  }

  return (
    <div id="log-class-panel" className="card class-bulk-card">
      <div className="class-bulk-head">
        <div>
          <h2>Enter % for classes</h2>
          <p className="mut small-note">
            Fill in class percentages across selected dates instead of logging one day at a time.
          </p>
        </div>
        <button type="button" className="ghost" aria-expanded={expanded} onClick={() => onToggle(!expanded)}>
          {expanded ? 'Hide class % ▲' : 'Enter class % ▼'}
        </button>
      </div>

      {expanded && (
        <div className="class-bulk-body">
          <div className="class-bulk-range-row">
            <label htmlFor="log-class-from">
              From
              <input
                id="log-class-from"
                name="classFrom"
                type="date"
                min={y.start}
                max={maxEnd}
                value={fromDate}
                onChange={(e) => {
                  const v = e.target.value
                  setFromDate(v)
                  if (v && toDate && v > toDate) setToDate(v)
                  setErr('')
                }}
              />
            </label>
            <label htmlFor="log-class-to">
              To
              <input
                id="log-class-to"
                name="classTo"
                type="date"
                min={fromDate || y.start}
                max={maxEnd}
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setErr('')
                }}
              />
            </label>
            <div className="class-bulk-presets" role="group" aria-label="Quick class date presets">
              <button type="button" className="ghost" onClick={() => setPreset('term')}>
                Term to date
              </button>
              <button type="button" className="ghost" onClick={() => setPreset('thisMonth')}>
                This month
              </button>
              <button type="button" className="ghost" onClick={() => setPreset('lastMonth')}>
                Last month
              </button>
            </div>
          </div>

          <div className="class-bulk-meta-bar">
            <label className="inline-check" htmlFor="log-class-skip-logged">
              <input
                id="log-class-skip-logged"
                name="skipLogged"
                type="checkbox"
                checked={skipLogged}
                onChange={(e) => setSkipLogged(e.target.checked)}
              />
              <span>Skip days already logged</span>
            </label>
            <span className="status-pill neutral">
              {summary.activeDays} active class {summary.activeDays === 1 ? 'day' : 'days'} in range
            </span>
          </div>

          <div className="class-bulk-fill-row">
            <label htmlFor="log-class-fill-all">
              <span>Fill all classes (%)</span>
              <input
                id="log-class-fill-all"
                name="bulkPct"
                type="number"
                min="0"
                max="100"
                step="0.1"
                placeholder="e.g. 80"
                value={bulkPct}
                onChange={(e) => setBulkPct(e.target.value)}
              />
            </label>
            <button type="button" className="ghost" onClick={applyAllPct}>
              Fill all
            </button>
          </div>

          <div className="class-bulk-rows">
            {summary.subjects.map((item, idx) => {
              const s = y.subjects[idx]
              const cfg = entries[s.id] || {}
              const pctRaw = cfg.pct ?? ''
              const heldOverride = cfg.held ?? ''
              const effectiveHeld =
                heldOverride !== '' && Number.isFinite(Number(heldOverride))
                  ? Math.max(0, Math.round(Number(heldOverride)))
                  : item.scheduledHeld
              const parsedPct = pctRaw !== '' ? Number(pctRaw) : null
              const validPct = parsedPct != null && Number.isFinite(parsedPct) && parsedPct >= 0 && parsedPct <= 100
              const estAtt =
                validPct && effectiveHeld > 0
                  ? Math.min(effectiveHeld, Math.max(0, Math.round((parsedPct / 100) * effectiveHeld)))
                  : 0
              const actualPct = validPct && effectiveHeld > 0 ? (estAtt / effectiveHeld) * 100 : null

              return (
                <div key={s.id} className="class-bulk-row">
                  <span className="sub-label">
                    <i style={{ background: subjectColor(s, idx, season, tone) }} />
                    <span className="sub-label-meta">
                      <span>{s.name}</span>
                      {(s.code || s.type) && (
                        <span className="sub-label-code mono">{[s.code, s.type].filter(Boolean).join(' · ')}</span>
                      )}
                    </span>
                  </span>

                  <div className="class-bulk-inputs">
                    <label className="class-bulk-num-field" htmlFor={`class-pct-${s.id}`}>
                      <span>%</span>
                      <input
                        id={`class-pct-${s.id}`}
                        name={`classPct_${s.id}`}
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        placeholder={item.currentPct != null ? item.currentPct.toFixed(1) : '—'}
                        value={pctRaw}
                        onChange={(e) => updateEntry(s.id, 'pct', e.target.value)}
                      />
                    </label>
                    <label className="class-bulk-num-field" htmlFor={`class-held-${s.id}`}>
                      <span>Held</span>
                      <input
                        id={`class-held-${s.id}`}
                        name={`classHeld_${s.id}`}
                        type="number"
                        min="0"
                        max="999"
                        placeholder={String(item.scheduledHeld)}
                        value={heldOverride}
                        onChange={(e) => updateEntry(s.id, 'held', e.target.value)}
                      />
                    </label>
                    <span className="class-bulk-preview mut mono">
                      {validPct
                        ? effectiveHeld > 0
                          ? `≈ ${estAtt}/${effectiveHeld} (${actualPct.toFixed(1)}%)`
                          : '0 held'
                        : item.currentHeld > 0
                          ? `Now ${item.currentAtt}/${item.currentHeld} (${item.currentPct.toFixed(0)}%)`
                          : 'Unchanged'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}

          <div className="acts">
            <button type="button" className="big" onClick={handleApply}>
              Apply to classes
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setEntries({})
                setBulkPct('')
                setErr('')
              }}
            >
              Reset inputs
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Log({ y, season, tone, date, setDate, appEl, onSave, onApplyClasses }) {
  const [ym, setYm] = useState(date.slice(0, 7))
  const [calDir, setCalDir] = useState(1)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [classBulkExpanded, setClassBulkExpanded] = useState(false)
  const [justLoggedDate, setJustLoggedDate] = useState(null)
  const isSheetMode = useMediaQuery('(max-width: 820px)')
  const prevDateRef = useRef(date)
  const calGridRef = useRef(null)
  const pendingFocusDateRef = useRef(null)

  const handleDaySave = (d, rec, btnEl) => {
    onSave(d, rec, btnEl)
    if (rec) {
      setJustLoggedDate(d)
      setTimeout(() => setJustLoggedDate((cur) => (cur === d ? null : cur)), 650)
    }
  }

  useEffect(() => {
    if (prevDateRef.current === date) return
    prevDateRef.current = date
    const nextYm = date.slice(0, 7)
    setYm((curYm) => {
      if (nextYm === curYm) return curYm
      setCalDir(nextYm >= curYm ? 1 : -1)
      return nextYm
    })
  }, [date])

  useEffect(() => {
    const target = pendingFocusDateRef.current
    if (!target || target.slice(0, 7) !== ym) return
    pendingFocusDateRef.current = null
    const btn = calGridRef.current?.querySelector(`button[data-date="${target}"]`)
    btn?.focus()
  }, [date, ym])

  const handleCalKeyDown = (e, curDate) => {
    let delta = 0
    if (e.key === 'ArrowLeft') delta = -1
    else if (e.key === 'ArrowRight') delta = 1
    else if (e.key === 'ArrowUp') delta = -7
    else if (e.key === 'ArrowDown') delta = 7
    if (!delta) return
    e.preventDefault()
    const base = parse(curDate)
    base.setDate(base.getDate() + delta)
    const next = iso(base)
    if (next < y.start || next > y.end) return
    pendingFocusDateRef.current = next
    setDate(next)
  }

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
      } else if (logged(r) && info.held === 0) {
        items.push({ d, type: 'holiday', label: 'Cancelled (0 held)' })
      } else if (info.held > 0 && d < today) {
        items.push({ d, type: 'unmarked', label: `${info.held} unmarked` })
      }
    }
    return items.slice(0, 14)
  }, [ym, today, y])

  const openClassPanel = () => {
    setClassBulkExpanded(true)
    setTimeout(() => {
      document.getElementById('log-class-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 30)
  }

  const sheetNodes = (
    <>
      {sheetOpen && <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
      <DayEditor
        key={date + JSON.stringify(y.records[date] || 0)}
        y={y}
        season={season}
        tone={tone}
        date={date}
        onSave={handleDaySave}
        sheetOpen={sheetOpen}
        onCloseSheet={() => setSheetOpen(false)}
      />
    </>
  )

  return (
    <div className="log-screen">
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
            <div ref={calGridRef} className={`cal ${calDir > 0 ? 'cal-next' : 'cal-prev'}`} key={ym}>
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
                    data-date={d}
                    disabled={st === 'out'}
                    style={style}
                    className={`${st} ${d === date ? 'sel' : ''} ${d === today ? 'is-today' : ''} ${d === justLoggedDate ? 'is-just-logged' : ''}`}
                    onKeyDown={(e) => handleCalKeyDown(e, d)}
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
              <div className="cal-foot-actions">
                <button type="button" className="ghost" onClick={openClassPanel}>
                  % Classes
                </button>
                <button type="button" className="ghost sheet-fab" onClick={() => setSheetOpen(true)}>
                  Edit {parse(date).toLocaleDateString('en', { day: 'numeric', month: 'short' })}
                </button>
              </div>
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
                    <span className="history-date">
                      {parse(item.d).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                    <StatusBadge
                      tone={item.type === 'unmarked' ? 'warn' : item.type === 'holiday' ? 'neutral' : 'good'}
                    >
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

      <ClassPercentageCard
        y={y}
        season={season}
        tone={tone}
        expanded={classBulkExpanded}
        onToggle={setClassBulkExpanded}
        onApplyClasses={onApplyClasses}
      />
    </div>
  )
}

import { useState } from 'react'
import {
  COLORS,
  conducted,
  days,
  migrateRecordsBeforeScheduleEdit,
  scheduleHours,
  scheduledForDay,
  scheduleSid,
  subjectColor,
  uid,
} from '../domain/calc'
import { DOW, DURATIONS } from '../constants'
import { parseIcsEvents } from '../domain/ics'

export default function Setup({ y, initialDraft = null, season, tone, onSave, onCancel, onArchiveToggle, onDeleteYear }) {
  const [f, setF] = useState(() => (
    initialDraft
      ? structuredClone(initialDraft)
      : y
        ? structuredClone(migrateRecordsBeforeScheduleEdit(y))
        : { id: uid(), name: '', start: '', end: '', target: 75, subjects: [], schedule: {}, holidays: [], records: {} }
  ))
  const [sub, setSub] = useState('')
  const [subMin, setSubMin] = useState('')
  const [hd, setHd] = useState('')
  const [hn, setHn] = useState('')
  const [icsMsg, setIcsMsg] = useState('')
  const [durs, setDurs] = useState({})
  const [step, setStep] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const set = (k, v) => setF((o) => ({ ...o, [k]: v }))
  const targetNum = Number(f.target)
  const validTarget = f.target !== '' && Number.isFinite(targetNum) && targetNum >= 1 && targetNum <= 100
  const valid = Boolean(f.name.trim() && f.start && f.end && f.start < f.end && f.subjects.length > 0 && validTarget)
  const total = f.start && f.end && f.start < f.end
    ? days(f).reduce((a, d) => a + f.subjects.reduce((q, s) => q + conducted(f, d, s.id), 0), 0)
    : 0

  const addSubject = () => {
    if (!sub.trim()) return
    const parsedMin = Number(subMin)
    const minPct = Number.isFinite(parsedMin) && parsedMin >= 1 && parsedMin <= 100 ? parsedMin : null
    set('subjects', [
      ...f.subjects,
      { id: uid(), name: sub.trim(), color: COLORS[f.subjects.length % COLORS.length], ...(minPct ? { minPct } : {}) },
    ])
    setSub('')
    setSubMin('')
  }

  const updateSubjectMin = (sid, raw) => {
    const val = raw === '' ? null : Math.max(1, Math.min(100, Number(raw)))
    set('subjects', f.subjects.map((s) => {
      if (s.id !== sid) return s
      if (val == null || Number.isNaN(val)) {
        const { minPct: _, ...rest } = s
        return rest
      }
      return { ...s, minPct: val }
    }))
  }

  const updateOpeningBalance = (sid, field, raw) => {
    const num = Math.max(0, Math.round(Number(raw) || 0))
    set('subjects', f.subjects.map((s) => {
      if (s.id !== sid) return s
      const next = { ...s, [field]: num }
      const held = Math.max(0, Math.round(Number(next.initialHeld) || 0))
      const att = Math.min(held, Math.max(0, Math.round(Number(next.initialAttended) || 0)))
      if (held === 0) {
        delete next.initialHeld
        delete next.initialAttended
      } else {
        next.initialHeld = held
        next.initialAttended = att
      }
      return next
    }))
  }

  const removeSubject = (sid) => {
    setF((o) => ({
      ...o,
      subjects: o.subjects.filter((x) => x.id !== sid),
      schedule: Object.fromEntries(
        Object.entries(o.schedule).map(([k, v]) => [k, v.filter((item) => scheduleSid(item) !== sid)])
      ),
    }))
  }

  const addScheduleEntry = (d, sid) => {
    if (!sid) return
    const hours = durs[d] || 1
    set('schedule', {
      ...f.schedule,
      [d]: [...(f.schedule[d] || []), { id: sid, hours }],
    })
  }

  const setEntryHours = (d, idx, nextHours) => {
    const h = Math.max(1, Math.min(8, nextHours))
    set('schedule', {
      ...f.schedule,
      [d]: (f.schedule[d] || []).map((item, j) => (j === idx ? { id: scheduleSid(item), hours: h } : item)),
    })
  }

  const addNational = () => {
    const out = [...f.holidays]
    for (let yr = +f.start.slice(0, 4); yr <= +f.end.slice(0, 4); yr++)
      [['01-26', 'Republic Day'], ['08-15', 'Independence Day'], ['10-02', 'Gandhi Jayanti'], ['12-25', 'Christmas']].forEach(([md, name]) => {
        const d = `${yr}-${md}`
        if (d >= f.start && d <= f.end && !out.some((h) => h.date === d)) out.push({ date: d, name })
      })
    set('holidays', out.sort((a, b) => a.date.localeCompare(b.date)))
  }

  const importIcs = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const text = await file.text()
    const parsed = parseIcsEvents(text, f.start, f.end)
    if (parsed.length === 0) {
      setIcsMsg('No events found inside your term dates.')
      return
    }
    const existing = new Set(f.holidays.map((h) => `${h.date}::${h.name.toLowerCase()}`))
    const added = parsed.filter((h) => !existing.has(`${h.date}::${h.name.toLowerCase()}`))
    set('holidays', [...f.holidays, ...added].sort((a, b) => a.date.localeCompare(b.date)))
    setIcsMsg(`Imported ${added.length} ${added.length === 1 ? 'event' : 'events'} from ${file.name}.`)
  }

  const offWeekdays = DOW.filter(([d]) => scheduledForDay(f, d).filter((e) => f.subjects.some((s) => s.id === e.id)).length === 0).length
  const WIZARD_STEPS = [
    ['01', 'Term dates'],
    ['02', 'Subjects'],
    ['03', 'Schedule'],
    ['04', 'Holidays'],
  ]

  return (
    <section className="setup">
      <div className="card wizard-bar">
        <div className="wizard-steps" role="tablist" aria-label="Setup steps">
          {WIZARD_STEPS.map(([num, label], i) => (
            <button
              key={num}
              type="button"
              role="tab"
              aria-selected={step === i}
              className={`wizard-step ${step === i ? 'is-active' : ''} ${i < step ? 'is-done' : ''}`}
              onClick={() => setStep(i)}
            >
              <span className="sec-num">{num}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="wizard-track" aria-hidden="true">
          <span style={{ width: `${((step + 1) / WIZARD_STEPS.length) * 100}%` }} />
        </div>
      </div>

      {step === 0 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">01</span>
            <div>
              <h2>{y ? 'Edit academic year' : initialDraft ? 'Customize imported year' : 'Set up your academic year'}</h2>
              <p className="mut">Define your semester window and default attendance target.</p>
            </div>
          </div>
          <div className="f2">
            <label>Name<input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="2026–27, Semester 3" /></label>
            <label>Default target %<input type="number" min="1" max="100" value={f.target} onChange={(e) => set('target', e.target.value === '' ? '' : Number(e.target.value))} /></label>
            <label>Starts<input type="date" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label>Ends<input type="date" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          {!validTarget && <p className="err" role="alert">Default target % must be between 1 and 100.</p>}
          {y && (onArchiveToggle || onDeleteYear) && (
            <div className="acts" style={{ paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              {onArchiveToggle && (
                <button type="button" className="ghost" onClick={() => onArchiveToggle(y.id)}>
                  {y.archived ? 'Unarchive year' : 'Archive year'}
                </button>
              )}
              {onDeleteYear && (
                confirmDelete ? (
                  <>
                    <button type="button" className="ghost share-del" onClick={() => onDeleteYear(y.id)}>Confirm delete year</button>
                    <button type="button" className="ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  </>
                ) : (
                  <button type="button" className="ghost share-del" onClick={() => setConfirmDelete(true)}>Delete year</button>
                )
              )}
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">02</span>
            <div>
              <h3>Subjects, Min % &amp; Opening Balance</h3>
              <p className="mut">Add courses, optional minimum %, and prior held/attended counts if starting mid-term (defaults to 0).</p>
            </div>
          </div>
          <div className="chips subject-chips">
            {f.subjects.map((s, idx) => (
              <span key={s.id} className="chip subject-chip">
                <i style={{ background: subjectColor(s, idx, season, tone) }} />
                <span className="chip-name">{s.name}</span>
                <label className="min-inline">
                  <span>Min</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    aria-label={`Minimum percentage for ${s.name}`}
                    value={s.minPct ?? ''}
                    placeholder={String(f.target || 75)}
                    onChange={(e) => updateSubjectMin(s.id, e.target.value)}
                  />
                  <span>%</span>
                </label>
                <label className="min-inline" title="Opening balance if joining mid-term">
                  <span>Prior</span>
                  <input
                    type="number"
                    min="0"
                    max="999"
                    aria-label={`Prior attended for ${s.name}`}
                    value={s.initialAttended ?? ''}
                    placeholder="0"
                    onChange={(e) => updateOpeningBalance(s.id, 'initialAttended', e.target.value)}
                  />
                  <span>/</span>
                  <input
                    type="number"
                    min="0"
                    max="999"
                    aria-label={`Prior held for ${s.name}`}
                    value={s.initialHeld ?? ''}
                    placeholder="0"
                    onChange={(e) => updateOpeningBalance(s.id, 'initialHeld', e.target.value)}
                  />
                </label>
                <button type="button" className="rm-btn" aria-label={`Remove ${s.name}`} onClick={() => removeSubject(s.id)}>×</button>
              </span>
            ))}
          </div>
          <div className="acts subject-add-acts">
            <input
              value={sub}
              onChange={(e) => setSub(e.target.value)}
              placeholder="Subject name (e.g. Data Structures)"
              onKeyDown={(e) => e.key === 'Enter' && addSubject()}
            />
            <input
              className="min-pct-input"
              type="number"
              min="1"
              max="100"
              aria-label="Subject minimum percentage"
              value={subMin}
              onChange={(e) => setSubMin(e.target.value)}
              placeholder={`Min % (${f.target || 75})`}
              onKeyDown={(e) => e.key === 'Enter' && addSubject()}
            />
            <button type="button" disabled={!sub.trim()} onClick={addSubject}>Add subject</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">03</span>
            <div>
              <h3>Weekly schedule</h3>
              <p className="mut">Pick a class duration when adding each subject (1 hr = 1 class, 2 hr = 2 classes). Weekdays with no subjects added are treated as holidays, just like weekends.</p>
            </div>
          </div>

          <div className="sched-list">
            {DOW.map(([d, shortName, fullName]) => {
              const entries = (f.schedule[d] || [])
                .map((item, idx) => ({ idx, id: scheduleSid(item), hours: scheduleHours(item), subObj: f.subjects.find((x) => x.id === scheduleSid(item)) }))
                .filter((e) => e.subObj)
              const dayClasses = entries.reduce((sum, e) => sum + e.hours, 0)
              const selectedDur = durs[d] || 1

              return (
                <div className={`sched-row ${entries.length === 0 ? 'is-off' : ''}`} key={d}>
                  <div className="sched-day">
                    <b title={fullName}>{shortName}</b>
                    {entries.length === 0
                      ? <span className="day-badge off">Holiday · Off</span>
                      : <span className="day-badge">{dayClasses} {dayClasses === 1 ? 'class' : 'classes'}</span>}
                  </div>

                  <div className="sched-chips">
                    {entries.length === 0 ? (
                      <span className="mut small-note">No subjects added — treated as a holiday</span>
                    ) : (
                      entries.map(({ idx, hours, subObj }) => (
                        <span key={idx} className="chip sched-chip">
                          <i style={{ background: subjectColor(subObj, f.subjects.indexOf(subObj), season, tone) }} />
                          <span className="chip-name">{subObj.name}</span>
                          <span className="dur-pill" title={`${hours} hr = ${hours} ${hours === 1 ? 'class' : 'classes'}`}>
                            <button type="button" aria-label={`Decrease duration for ${subObj.name} on ${fullName}`} disabled={hours <= 1} onClick={() => setEntryHours(d, idx, hours - 1)}>−</button>
                            <span>{hours}h</span>
                            <button type="button" aria-label={`Increase duration for ${subObj.name} on ${fullName}`} disabled={hours >= 8} onClick={() => setEntryHours(d, idx, hours + 1)}>+</button>
                          </span>
                          <button type="button" className="rm-btn" aria-label={`Remove ${subObj.name} on ${fullName}`} onClick={() => set('schedule', { ...f.schedule, [d]: (f.schedule[d] || []).filter((_, j) => j !== idx) })}>×</button>
                        </span>
                      ))
                    )}
                  </div>

                  <div className="sched-add">
                    <select
                      className="dur-sel"
                      aria-label={`Class duration for ${fullName}`}
                      value={selectedDur}
                      onChange={(e) => setDurs({ ...durs, [d]: Number(e.target.value) })}
                      disabled={f.subjects.length === 0}
                    >
                      {DURATIONS.map((h) => (
                        <option key={h} value={h}>{h} hr ({h} {h === 1 ? 'class' : 'classes'})</option>
                      ))}
                    </select>
                    <select
                      className="sub-sel"
                      value=""
                      aria-label={`Add class on ${fullName}`}
                      disabled={f.subjects.length === 0}
                      onChange={(e) => addScheduleEntry(d, e.target.value)}
                    >
                      <option value="">+ Add subject…</option>
                      {f.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card page-enter">
          <div className="sec-head">
            <span className="sec-num">04</span>
            <div>
              <h3>Public holidays &amp; calendar import</h3>
              <p className="mut">Exclude institutional breaks, national holidays, or exam weeks from your total class count.</p>
            </div>
          </div>
          <div className="acts holiday-acts">
            <input type="date" aria-label="Holiday date" value={hd} onChange={(e) => setHd(e.target.value)} />
            <input value={hn} aria-label="Holiday name" onChange={(e) => setHn(e.target.value)} placeholder="Holiday name" />
            <button type="button" disabled={!hd} onClick={() => { set('holidays', [...f.holidays, { date: hd, name: hn || 'Holiday' }].sort((a, b) => a.date.localeCompare(b.date))); setHd(''); setHn('') }}>Add</button>
            <button type="button" className="ghost" disabled={!f.start || !f.end} onClick={addNational}>Add national holidays</button>
            <label className="ghost file-btn">
              <span>Import .ics calendar</span>
              <input type="file" accept=".ics,text/calendar" onChange={importIcs} />
            </label>
          </div>
          {icsMsg && <p className="ok-note" role="status">{icsMsg}</p>}
          <div className="chips">
            {f.holidays.map((h, i) => (
              <span key={`${h.date}-${i}`} className="chip">
                <span className="mono">{h.date.slice(5)}</span> {h.name}
                <button type="button" className="rm-btn" aria-label={`Remove ${h.name}`} onClick={() => set('holidays', f.holidays.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="acts sticky">
        <div className="sticky-meta">
          <b>{total} classes this year</b>
          <span className="mut">{7 - offWeekdays} active · {offWeekdays} holiday {offWeekdays === 1 ? 'day' : 'days'}/week</span>
        </div>
        <span className="sp" />
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>Cancel</button>}
        {step > 0 && <button type="button" className="ghost" onClick={() => setStep(step - 1)}>← Back</button>}
        {step < WIZARD_STEPS.length - 1 ? (
          <button type="button" className="big" onClick={() => setStep(step + 1)}>Next →</button>
        ) : (
          <button type="button" className="big" disabled={!valid} onClick={() => onSave({ ...f, name: f.name.trim(), target: Math.max(1, Math.min(100, Math.round(targetNum))) })}>Save academic year</button>
        )}
      </div>
    </section>
  )
}

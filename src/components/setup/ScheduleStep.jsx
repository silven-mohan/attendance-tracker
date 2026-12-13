// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { scheduleHours, scheduleSid, subjectColor } from '../../domain/calc'
import { DOW, DURATIONS } from '../../constants'

export function ScheduleStep({ f, season, tone, set }) {
  const [durs, setDurs] = useState({})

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

  return (
    <div className="card page-enter">
      <div className="sec-head">
        <span className="sec-num">03</span>
        <div>
          <h2>Weekly schedule</h2>
          <p className="mut">
            Pick a class duration when adding each subject (1 hr = 1 class, 2 hr = 2 classes). Weekdays with no subjects
            added are treated as holidays, just like weekends.
          </p>
        </div>
      </div>

      <div className="sched-list">
        {DOW.map(([d, shortName, fullName]) => {
          const entries = (f.schedule[d] || [])
            .map((item, idx) => ({
              idx,
              id: scheduleSid(item),
              hours: scheduleHours(item),
              subObj: f.subjects.find((x) => x.id === scheduleSid(item)),
            }))
            .filter((e) => e.subObj)
          const dayClasses = entries.reduce((sum, e) => sum + e.hours, 0)
          const selectedDur = durs[d] || 1

          return (
            <div className={`sched-row ${entries.length === 0 ? 'is-off' : ''}`} key={d}>
              <div className="sched-day">
                <b title={fullName}>{shortName}</b>
                {entries.length === 0 ? (
                  <span className="day-badge off">Holiday · Off</span>
                ) : (
                  <span className="day-badge">
                    {dayClasses} {dayClasses === 1 ? 'class' : 'classes'}
                  </span>
                )}
              </div>

              <div className="sched-chips">
                {entries.length === 0 ? (
                  <span className="mut small-note">No subjects added — treated as a holiday</span>
                ) : (
                  entries.map(({ idx, hours, subObj }) => (
                    <span key={idx} className="chip sched-chip">
                      <i style={{ background: subjectColor(subObj, f.subjects.indexOf(subObj), season, tone) }} />
                      <span className="chip-name schedule-chip-name">{subObj.name}</span>
                      <span className="dur-pill" title={`${hours} hr = ${hours} ${hours === 1 ? 'class' : 'classes'}`}>
                        <button
                          type="button"
                          aria-label={`Decrease duration for ${subObj.name} on ${fullName}`}
                          disabled={hours <= 1}
                          onClick={() => setEntryHours(d, idx, hours - 1)}
                        >
                          −
                        </button>
                        <span>{hours}h</span>
                        <button
                          type="button"
                          aria-label={`Increase duration for ${subObj.name} on ${fullName}`}
                          disabled={hours >= 8}
                          onClick={() => setEntryHours(d, idx, hours + 1)}
                        >
                          +
                        </button>
                      </span>
                      <button
                        type="button"
                        className="rm-btn"
                        aria-label={`Remove ${subObj.name} on ${fullName}`}
                        onClick={() =>
                          set('schedule', { ...f.schedule, [d]: (f.schedule[d] || []).filter((_, j) => j !== idx) })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="sched-add">
                <select
                  id={`sched-dur-${d}`}
                  name={`schedDur_${d}`}
                  className="dur-sel"
                  aria-label={`Class duration for ${fullName}`}
                  value={selectedDur}
                  onChange={(e) => setDurs({ ...durs, [d]: Number(e.target.value) })}
                  disabled={f.subjects.length === 0}
                >
                  {DURATIONS.map((h) => (
                    <option key={h} value={h}>
                      {h} hr ({h} {h === 1 ? 'class' : 'classes'})
                    </option>
                  ))}
                </select>
                <select
                  id={`sched-add-${d}`}
                  name={`schedAdd_${d}`}
                  className="sub-sel"
                  value=""
                  aria-label={`Add class on ${fullName}`}
                  disabled={f.subjects.length === 0}
                  onChange={(e) => addScheduleEntry(d, e.target.value)}
                >
                  <option value="">+ Add subject…</option>
                  {f.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

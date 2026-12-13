// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { COLORS, scheduleSid, subjectColor, uid } from '../../domain/calc'

export function SubjectsStep({ f, season, tone, set, setF }) {
  const [sub, setSub] = useState('')
  const [subMin, setSubMin] = useState('')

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
    set(
      'subjects',
      f.subjects.map((s) => {
        if (s.id !== sid) return s
        if (val == null || Number.isNaN(val)) {
          const { minPct: _, ...rest } = s
          return rest
        }
        return { ...s, minPct: val }
      })
    )
  }

  const updateOpeningBalance = (sid, field, raw) => {
    const num = Math.max(0, Math.round(Number(raw) || 0))
    set(
      'subjects',
      f.subjects.map((s) => {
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
      })
    )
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

  return (
    <div className="card page-enter">
      <div className="sec-head">
        <span className="sec-num">02</span>
        <div>
          <h3>Subjects, Min % &amp; Opening Balance</h3>
          <p className="mut">
            Add courses, optional minimum %, and prior held/attended counts if starting mid-term (defaults to 0).
          </p>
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
            <button
              type="button"
              className="rm-btn"
              aria-label={`Remove ${s.name}`}
              onClick={() => removeSubject(s.id)}
            >
              ×
            </button>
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
        <button type="button" disabled={!sub.trim()} onClick={addSubject}>
          Add subject
        </button>
      </div>
    </div>
  )
}

// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { COLORS, scheduleSid, subjectColor, uid } from '../../domain/calc'

export function SubjectsStep({ f, season, tone, set, setF }) {
  const [sub, setSub] = useState('')
  const [subCode, setSubCode] = useState('')
  const [subType, setSubType] = useState('Theory')
  const [subMin, setSubMin] = useState('')

  const addSubject = () => {
    if (!sub.trim()) return
    const parsedMin = Number(subMin)
    const minPct = Number.isFinite(parsedMin) && parsedMin >= 1 && parsedMin <= 100 ? parsedMin : null
    set('subjects', [
      ...f.subjects,
      {
        id: uid(),
        name: sub.trim(),
        ...(subCode.trim() ? { code: subCode.trim().toUpperCase() } : {}),
        ...(subType ? { type: subType } : {}),
        color: COLORS[f.subjects.length % COLORS.length],
        ...(minPct ? { minPct } : {}),
      },
    ])
    setSub('')
    setSubCode('')
    setSubMin('')
  }

  const updateSubjectField = (sid, field, val) => {
    set(
      'subjects',
      f.subjects.map((s) => {
        if (s.id !== sid) return s
        if (!val) {
          const next = { ...s }
          delete next[field]
          return next
        }
        return { ...s, [field]: val }
      })
    )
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
          <h2>Subjects, Targets &amp; Opening Balance</h2>
          <p className="mut">
            Configure course codes, Theory/Lab types, custom minimum %, and prior attended / held counts if joining
            mid-term.
          </p>
        </div>
      </div>

      {f.subjects.length > 0 && (
        <div className="subject-rows">
          {f.subjects.map((s, idx) => (
            <div key={s.id} className="subject-row">
              <i style={{ background: subjectColor(s, idx, season, tone) }} />
              <div className="subject-row-title">{s.name}</div>
              <input
                id={`sub-code-${s.id}`}
                name={`subCode_${s.id}`}
                aria-label={`Course code for ${s.name}`}
                value={s.code || ''}
                placeholder="Code"
                onChange={(e) => updateSubjectField(s.id, 'code', e.target.value.toUpperCase())}
              />
              <select
                id={`sub-type-${s.id}`}
                name={`subType_${s.id}`}
                aria-label={`Type for ${s.name}`}
                value={s.type || 'Theory'}
                onChange={(e) => updateSubjectField(s.id, 'type', e.target.value)}
              >
                <option value="Theory">Theory</option>
                <option value="Laboratory">Laboratory</option>
              </select>
              <label className="min-inline" htmlFor={`sub-min-${s.id}`}>
                <span>Min</span>
                <input
                  id={`sub-min-${s.id}`}
                  name={`subMin_${s.id}`}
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
              <label
                className="min-inline prior-inline"
                htmlFor={`sub-prior-att-${s.id}`}
                title="Prior attended / held classes if joining mid-term"
              >
                <span>Prior attended / held</span>
                <input
                  id={`sub-prior-att-${s.id}`}
                  name={`subPriorAtt_${s.id}`}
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
                  id={`sub-prior-held-${s.id}`}
                  name={`subPriorHeld_${s.id}`}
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
            </div>
          ))}
        </div>
      )}

      <div className="subject-add-acts">
        <input
          id="new-sub-name"
          name="newSubName"
          aria-label="New subject name"
          value={sub}
          onChange={(e) => setSub(e.target.value)}
          placeholder="Subject name"
          onKeyDown={(e) => e.key === 'Enter' && addSubject()}
        />
        <input
          id="new-sub-code"
          name="newSubCode"
          aria-label="New subject code"
          value={subCode}
          onChange={(e) => setSubCode(e.target.value)}
          placeholder="Code (CS401)"
          onKeyDown={(e) => e.key === 'Enter' && addSubject()}
        />
        <select
          id="new-sub-type"
          name="newSubType"
          aria-label="New subject type"
          value={subType}
          onChange={(e) => setSubType(e.target.value)}
        >
          <option value="Theory">Theory</option>
          <option value="Laboratory">Laboratory</option>
        </select>
        <input
          id="new-sub-min"
          name="newSubMin"
          type="number"
          min="1"
          max="100"
          aria-label="Subject minimum percentage"
          value={subMin}
          onChange={(e) => setSubMin(e.target.value)}
          placeholder={`Min % (${f.target || 75})`}
          onKeyDown={(e) => e.key === 'Enter' && addSubject()}
        />
        <button type="button" className="big" disabled={!sub.trim()} onClick={addSubject}>
          Add subject
        </button>
      </div>
    </div>
  )
}

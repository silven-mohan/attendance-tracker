// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { conducted, days, migrateRecordsBeforeScheduleEdit, scheduledForDay, uid } from '../domain/calc'
import { DOW } from '../constants'
import { TermStep } from '../components/setup/TermStep'
import { SubjectsStep } from '../components/setup/SubjectsStep'
import { ScheduleStep } from '../components/setup/ScheduleStep'
import { HolidaysStep } from '../components/setup/HolidaysStep'

const WIZARD_STEPS = [
  ['01', 'Term dates'],
  ['02', 'Subjects'],
  ['03', 'Schedule'],
  ['04', 'Holidays'],
]

export default function Setup({
  y,
  initialDraft = null,
  season,
  tone,
  onSave,
  onCancel,
  onArchiveToggle,
  onDeleteYear,
}) {
  const [f, setF] = useState(() =>
    initialDraft
      ? structuredClone(initialDraft)
      : y
        ? structuredClone(migrateRecordsBeforeScheduleEdit(y))
        : { id: uid(), name: '', start: '', end: '', target: 75, subjects: [], schedule: {}, holidays: [], records: {} }
  )
  const [step, setStep] = useState(0)

  const set = (k, v) => setF((o) => ({ ...o, [k]: v }))
  const targetNum = Number(f.target)
  const validTarget = f.target !== '' && Number.isFinite(targetNum) && targetNum >= 1 && targetNum <= 100
  const valid = Boolean(f.name.trim() && f.start && f.end && f.start < f.end && f.subjects.length > 0 && validTarget)
  const total =
    f.start && f.end && f.start < f.end
      ? days(f).reduce((a, d) => a + f.subjects.reduce((q, s) => q + conducted(f, d, s.id), 0), 0)
      : 0

  const offWeekdays = DOW.filter(
    ([d]) => scheduledForDay(f, d).filter((e) => f.subjects.some((s) => s.id === e.id)).length === 0
  ).length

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
        <TermStep
          f={f}
          y={y}
          initialDraft={initialDraft}
          validTarget={validTarget}
          set={set}
          onArchiveToggle={onArchiveToggle}
          onDeleteYear={onDeleteYear}
        />
      )}

      {step === 1 && <SubjectsStep f={f} season={season} tone={tone} set={set} setF={setF} />}

      {step === 2 && <ScheduleStep f={f} season={season} tone={tone} set={set} />}

      {step === 3 && <HolidaysStep f={f} set={set} />}

      <div className="acts sticky">
        <div className="sticky-meta">
          <b>{total} classes this year</b>
          <span className="mut">
            {7 - offWeekdays} active · {offWeekdays} holiday {offWeekdays === 1 ? 'day' : 'days'}/week
          </span>
        </div>
        <span className="sp" />
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        {step > 0 && (
          <button type="button" className="ghost" onClick={() => setStep(step - 1)}>
            ← Back
          </button>
        )}
        {step < WIZARD_STEPS.length - 1 ? (
          <button type="button" className="big" onClick={() => setStep(step + 1)}>
            Next →
          </button>
        ) : (
          <button
            type="button"
            className="big"
            disabled={!valid}
            onClick={() =>
              onSave({ ...f, name: f.name.trim(), target: Math.max(1, Math.min(100, Math.round(targetNum))) })
            }
          >
            Save academic year
          </button>
        )}
      </div>
    </section>
  )
}

// SPDX-License-Identifier: MIT

import { useState } from 'react'

export function TermStep({ f, y, initialDraft, validTarget, set, onArchiveToggle, onDeleteYear }) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div className="card page-enter">
      <div className="sec-head">
        <span className="sec-num">01</span>
        <div>
          <h2>{y ? 'Edit academic year' : initialDraft ? 'Customize imported year' : 'Set up your academic year'}</h2>
          <p className="mut">Define your semester window and default attendance target.</p>
        </div>
      </div>
      <div className="f2">
        <label htmlFor="term-name">
          Name
          <input
            id="term-name"
            name="termName"
            value={f.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="2026–27, Semester 3"
          />
        </label>
        <label htmlFor="term-target">
          Default target %
          <input
            id="term-target"
            name="termTarget"
            type="number"
            min="1"
            max="100"
            value={f.target}
            onChange={(e) => set('target', e.target.value === '' ? '' : Number(e.target.value))}
          />
        </label>
        <label htmlFor="term-start">
          Starts
          <input
            id="term-start"
            name="termStart"
            type="date"
            value={f.start}
            onChange={(e) => set('start', e.target.value)}
          />
        </label>
        <label htmlFor="term-end">
          Ends
          <input id="term-end" name="termEnd" type="date" value={f.end} onChange={(e) => set('end', e.target.value)} />
        </label>
      </div>
      {!validTarget && (
        <p className="err" role="alert">
          Default target % must be between 1 and 100.
        </p>
      )}
      {y && (onArchiveToggle || onDeleteYear) && (
        <div className="acts" style={{ paddingTop: 10, borderTop: '1px solid var(--line)' }}>
          {onArchiveToggle && (
            <button type="button" className="ghost" onClick={() => onArchiveToggle(y.id)}>
              {y.archived ? 'Unarchive year' : 'Archive year'}
            </button>
          )}
          {onDeleteYear &&
            (confirmDelete ? (
              <>
                <button type="button" className="ghost share-del" onClick={() => onDeleteYear(y.id)}>
                  Confirm delete year
                </button>
                <button type="button" className="ghost" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="ghost share-del" onClick={() => setConfirmDelete(true)}>
                Delete year
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

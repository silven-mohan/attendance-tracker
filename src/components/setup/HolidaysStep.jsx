// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { parseIcsEvents } from '../../domain/ics'

export function HolidaysStep({ f, set }) {
  const [hd, setHd] = useState('')
  const [hn, setHn] = useState('')
  const [icsMsg, setIcsMsg] = useState('')

  const addNational = () => {
    const out = [...f.holidays]
    for (let yr = +f.start.slice(0, 4); yr <= +f.end.slice(0, 4); yr++)
      [
        ['01-26', 'Republic Day'],
        ['08-15', 'Independence Day'],
        ['10-02', 'Gandhi Jayanti'],
        ['12-25', 'Christmas'],
      ].forEach(([md, name]) => {
        const d = `${yr}-${md}`
        if (d >= f.start && d <= f.end && !out.some((h) => h.date === d)) out.push({ date: d, name })
      })
    set(
      'holidays',
      out.sort((a, b) => a.date.localeCompare(b.date))
    )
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
    set(
      'holidays',
      [...f.holidays, ...added].sort((a, b) => a.date.localeCompare(b.date))
    )
    setIcsMsg(`Imported ${added.length} ${added.length === 1 ? 'event' : 'events'} from ${file.name}.`)
  }

  return (
    <div className="card page-enter">
      <div className="sec-head">
        <span className="sec-num">04</span>
        <div>
          <h2>Public holidays &amp; calendar import</h2>
          <p className="mut">
            Exclude institutional breaks, national holidays, or exam weeks from your total class count.
          </p>
        </div>
      </div>
      <div className="acts holiday-acts">
        <input
          id="holiday-date"
          name="holidayDate"
          type="date"
          aria-label="Holiday date"
          value={hd}
          onChange={(e) => setHd(e.target.value)}
        />
        <input
          id="holiday-name"
          name="holidayName"
          value={hn}
          aria-label="Holiday name"
          onChange={(e) => setHn(e.target.value)}
          placeholder="Holiday name"
        />
        <button
          type="button"
          disabled={!hd}
          onClick={() => {
            set(
              'holidays',
              [...f.holidays, { date: hd, name: hn || 'Holiday' }].sort((a, b) => a.date.localeCompare(b.date))
            )
            setHd('')
            setHn('')
          }}
        >
          Add
        </button>
        <button type="button" className="ghost" disabled={!f.start || !f.end} onClick={addNational}>
          Add national holidays
        </button>
        <label className="ghost file-btn" htmlFor="holiday-ics-file">
          <span>Import .ics calendar</span>
          <input
            id="holiday-ics-file"
            name="holidayIcsFile"
            type="file"
            accept=".ics,text/calendar"
            onChange={importIcs}
          />
        </label>
      </div>
      <p className="mut small-note" style={{ marginTop: 8 }}>
        National holidays adds 26 Jan (Republic Day), 15 Aug (Independence Day), 2 Oct (Gandhi Jayanti), and 25 Dec
        (Christmas) inside your term dates.
      </p>
      {icsMsg && (
        <p className="ok-note" role="status">
          {icsMsg}
        </p>
      )}
      <div className="chips">
        {f.holidays.map((h, i) => (
          <span key={`${h.date}-${i}`} className="chip">
            <span className="mono">{h.date.slice(5)}</span> {h.name}
            <button
              type="button"
              className="rm-btn"
              aria-label={`Remove ${h.name}`}
              onClick={() =>
                set(
                  'holidays',
                  f.holidays.filter((_, idx) => idx !== i)
                )
              }
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}

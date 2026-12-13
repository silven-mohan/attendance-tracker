// SPDX-License-Identifier: MIT

import { describe, it, expect } from 'vitest'
import { parseIcsEvents } from './ics'

describe('Phase 8 .ics holiday and exam calendar import', () => {
  it('parses single-day and multi-day VEVENT entries within term bounds', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20260815',
      'SUMMARY:Independence Day\\, India',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20261019',
      'DTEND;VALUE=DATE:20261022',
      'SUMMARY:Mid-Sem Break',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20270101',
      'SUMMARY:Out of term',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')

    const parsed = parseIcsEvents(ics, '2026-07-01', '2026-12-31')
    expect(parsed).toEqual([
      { date: '2026-08-15', name: 'Independence Day, India' },
      { date: '2026-10-19', name: 'Mid-Sem Break' },
      { date: '2026-10-20', name: 'Mid-Sem Break' },
      { date: '2026-10-21', name: 'Mid-Sem Break' },
    ])
  })
})

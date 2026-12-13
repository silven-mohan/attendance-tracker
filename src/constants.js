// SPDX-License-Identifier: MIT

import { parse } from './domain/calc.js'

export const DOW = [
  [1, 'Mon', 'Monday'],
  [2, 'Tue', 'Tuesday'],
  [3, 'Wed', 'Wednesday'],
  [4, 'Thu', 'Thursday'],
  [5, 'Fri', 'Friday'],
  [6, 'Sat', 'Saturday'],
  [0, 'Sun', 'Sunday'],
]

export const SEASON_META = {
  auto: { label: 'Auto', icon: '✦' },
  summer: { label: 'Summer', icon: '☀' },
  monsoon: { label: 'Monsoon', icon: '☂' },
  autumn: { label: 'Autumn', icon: '🍂' },
  winter: { label: 'Winter', icon: '❄' },
}

export const TONE_CYCLE = ['auto', 'dark', 'light']
export const TONE_LABEL = { auto: 'Theme', dark: 'Dark', light: 'Light' }
export const DURATIONS = [1, 2, 3, 4, 5, 6]
export const pct = (v) => (v == null ? '–' : v.toFixed(1) + '%')
export const monthName = (ym) => parse(ym + '-01').toLocaleString('en', { month: 'long', year: 'numeric' })

// SPDX-License-Identifier: MIT

export const seasonFor = (d) => {
  const m = d.getMonth() + 1 // India: Mar-May summer, Jun-Sep monsoon, Oct-Nov autumn, Dec-Feb winter
  return m >= 3 && m <= 5 ? 'summer' : m >= 6 && m <= 9 ? 'monsoon' : m >= 10 && m <= 11 ? 'autumn' : 'winter'
}

export const timeOfDay = (d = new Date()) => {
  const h = d.getHours()
  if (h >= 5 && h < 8) return 'dawn'
  if (h >= 8 && h < 17) return 'day'
  if (h >= 17 && h < 20) return 'dusk'
  return 'night'
}

export const SEASONS = ['summer', 'monsoon', 'autumn', 'winter']
export const COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc', '#ffa94d', '#38d9a9', '#f783ac']

export const SEASON_COLORS = {
  winter: ['#7dd3fc', '#a7f3d0', '#c4b5fd', '#fda4af', '#fde047', '#67e8f9', '#f9a8d4', '#93c5fd'],
  summer: ['#c2410c', '#0369a1', '#15803d', '#7e22ce', '#be123c', '#0f766e', '#b45309', '#1d4ed8'],
  monsoon: ['#56ccf2', '#4ade80', '#fbbf24', '#fb7185', '#a78bfa', '#2dd4bf', '#f472b6', '#60a5fa'],
  autumn: ['#fbbf24', '#a3e635', '#fb7185', '#fdba74', '#38bdf8', '#facc15', '#c084fc', '#34d399'],
}

export const subjectColor = (s, idx, season, tone) => {
  if (tone === 'light' && season !== 'summer') {
    return SEASON_COLORS.summer[idx % SEASON_COLORS.summer.length]
  }
  if (tone === 'dark' && season === 'summer') {
    return SEASON_COLORS.autumn[idx % SEASON_COLORS.autumn.length]
  }
  const palette = SEASON_COLORS[season] || COLORS
  const defIdx = COLORS.indexOf(s.color)
  return palette[(defIdx >= 0 ? defIdx : idx) % palette.length]
}

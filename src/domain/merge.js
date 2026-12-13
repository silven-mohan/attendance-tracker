// SPDX-License-Identifier: MIT

/** Validate a parsed JSON backup payload before restoring user data. */
export function validateBackupPayload(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.years)) {
    throw new Error('Invalid backup file: expected a JSON object with a years array.')
  }
  const years = raw.years.filter(
    (y) =>
      y && typeof y === 'object' && typeof y.id === 'string' && typeof y.name === 'string' && Array.isArray(y.subjects)
  )
  if (raw.years.length > 0 && years.length === 0) {
    throw new Error('Backup contains no valid academic year entries.')
  }
  const activeId =
    typeof raw.activeId === 'string' && years.some((y) => y.id === raw.activeId) ? raw.activeId : (years[0]?.id ?? null)
  const prefs = raw.prefs && typeof raw.prefs === 'object' ? raw.prefs : { season: 'auto', tone: 'auto' }
  return { years, activeId, prefs }
}

/** Escape quotes and neutralize spreadsheet formula prefixes for CSV export. */
export function csvCell(value) {
  let str = String(value ?? '')
  if (/^[\t\r ]*[=+\-@]/.test(str) || /^[\t\r]/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

const eqJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function mergeYear(baseY, localY, remoteY) {
  if (!baseY) return localY || remoteY
  const out = { ...remoteY }
  for (const k of ['name', 'start', 'end', 'target', 'subjects', 'schedule', 'holidays']) {
    if (!eqJson(localY[k], baseY[k])) out[k] = localY[k]
  }
  const baseRecs = baseY.records || {}
  const localRecs = localY.records || {}
  const remoteRecs = remoteY.records || {}
  const allDates = new Set([...Object.keys(baseRecs), ...Object.keys(localRecs), ...Object.keys(remoteRecs)])
  const mergedRecs = {}
  for (const d of allDates) {
    const localChanged = !eqJson(localRecs[d], baseRecs[d])
    const val = localChanged ? localRecs[d] : remoteRecs[d]
    if (val !== undefined) mergedRecs[d] = val
  }
  out.records = mergedRecs
  return out
}

/** Three-way merge of user documents so concurrent edits on separate devices combine cleanly. */
export function mergeUserData(base, local, remote) {
  if (!remote) return local
  if (!local) return remote
  const b = base || { years: [], activeId: null, prefs: {} }

  const basePrefs = b.prefs || {}
  const localPrefs = local.prefs || {}
  const remotePrefs = remote.prefs || {}
  const mergedPrefs = { ...remotePrefs }
  for (const k of new Set([...Object.keys(localPrefs), ...Object.keys(remotePrefs)])) {
    if (k === 'reported') {
      mergedPrefs.reported = { ...(remotePrefs.reported || {}), ...(localPrefs.reported || {}) }
    } else if (k === 'shownEvents') {
      const mergedShown = { ...(remotePrefs.shownEvents || {}) }
      for (const [yid, map] of Object.entries(localPrefs.shownEvents || {})) {
        mergedShown[yid] = { ...(mergedShown[yid] || {}), ...(map || {}) }
      }
      mergedPrefs.shownEvents = mergedShown
    } else if (k === 'lastPrompt') {
      mergedPrefs.lastPrompt = [localPrefs.lastPrompt, remotePrefs.lastPrompt].filter(Boolean).sort().pop()
    } else if (k === 'pushSubscriptions') {
      const byEndpoint = new Map()
      for (const s of [...(remotePrefs.pushSubscriptions || []), ...(localPrefs.pushSubscriptions || [])]) {
        if (!s?.endpoint) continue
        const prev = byEndpoint.get(s.endpoint)
        if (!prev || (s.updatedAt || 0) >= (prev.updatedAt || 0)) {
          byEndpoint.set(s.endpoint, s)
        }
      }
      mergedPrefs.pushSubscriptions = [...byEndpoint.values()].slice(-5)
    } else if (!eqJson(localPrefs[k], basePrefs[k])) {
      mergedPrefs[k] = localPrefs[k]
    }
  }

  const byId = (arr) => new Map((arr || []).map((y) => [y.id, y]))
  const baseMap = byId(b.years)
  const localMap = byId(local.years)
  const remoteMap = byId(remote.years)

  const orderedIds = []
  const seen = new Set()
  for (const y of [...(remote.years || []), ...(local.years || [])]) {
    if (!seen.has(y.id)) {
      seen.add(y.id)
      orderedIds.push(y.id)
    }
  }

  const mergedYears = []
  for (const id of orderedIds) {
    const inBase = baseMap.has(id)
    const inLocal = localMap.has(id)
    const inRemote = remoteMap.has(id)
    if (inBase && (!inLocal || !inRemote)) continue
    if (inLocal && inRemote) {
      mergedYears.push(mergeYear(baseMap.get(id), localMap.get(id), remoteMap.get(id)))
    } else if (inLocal) {
      mergedYears.push(localMap.get(id))
    } else if (inRemote) {
      mergedYears.push(remoteMap.get(id))
    }
  }

  const activeChanged = local.activeId !== b.activeId
  const candidateActive = activeChanged ? local.activeId : remote.activeId
  const activeId = mergedYears.some((y) => y.id === candidateActive) ? candidateActive : (mergedYears[0]?.id ?? null)

  return {
    ...remote,
    ...local,
    rev: Math.max(Number(local.rev) || 0, Number(remote.rev) || 0),
    activeId,
    prefs: mergedPrefs,
    years: mergedYears,
  }
}

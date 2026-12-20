// SPDX-License-Identifier: MIT

import { useMemo, useState } from 'react'
import {
  attendanceStreak,
  conducted,
  iso,
  overallSummary,
  simulateLeavePlan,
  stats,
  subjectColor,
  subjectSparklines,
  unmarkedDays,
} from '../domain/calc'
import { computeRecoveryPlan } from '../domain/events'
import { pct } from '../constants'
import { getMinutesNow } from '../scene/core/useSkyClock'
import { CountUp } from '../components/CountUp'
import LightDial from '../components/LightDial'
import SubjectCard from '../components/SubjectCard'
import { Step } from '../components/Step'
import { EmptyState, StatusBadge } from '../components/ui/Primitives'
import { FlameIcon } from '../components/ui/Icons'

export default function Overview({ y, season, tone, goLog, onQuickSaveToday }) {
  const today = iso(new Date())
  const st = useMemo(() => stats(y, today), [y, today])
  const { rows, all } = st
  const t = all.target
  const sparks = useMemo(() => subjectSparklines(y, today), [y, today])
  const streak = useMemo(() => attendanceStreak(y, today), [y, today])
  const unmarkedList = useMemo(() => unmarkedDays(y, today), [y, today])

  const [simAtt, setSimAtt] = useState(0)
  const [simMiss, setSimMiss] = useState(0)
  const [openSub, setOpenSub] = useState(null)
  const [subSims, setSubSims] = useState({})
  const [subFilter, setSubFilter] = useState('all')
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveDateInput, setLeaveDateInput] = useState(today)
  const [leaveDates, setLeaveDates] = useState([])

  const todayRows = useMemo(() => {
    if (today < y.start || today > y.end) return []
    const r = (y.records || {})[today]
    if (r?.status === 'holiday') return []
    return (y.subjects || []).map((s, idx) => ({ s, idx, c: conducted(y, today, s.id) })).filter((x) => x.c > 0)
  }, [y, today])

  const todayClasses = useMemo(() => todayRows.reduce((sum, x) => sum + x.c, 0), [todayRows])
  const todayRec = (y.records || {})[today]
  const hr = Math.floor(getMinutesNow().minutes / 60)
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'

  const summary = useMemo(() => overallSummary(st, { a: simAtt, m: simMiss }), [st, simAtt, simMiss])
  const { isSim, pct: displayPct, tone: statusTone, statusText, msg } = summary
  const leadMsg = useMemo(() => {
    if (!isSim && summary.unreachable?.length > 1) {
      return `${summary.unreachable.length} subjects can no longer reach their minimum${
        displayPct != null && displayPct >= t ? ` · overall ${displayPct.toFixed(1)}%` : ''
      }.`
    }
    if (!isSim && summary.below?.length > 1) {
      if (displayPct != null && displayPct >= t) {
        return `Overall is ${displayPct.toFixed(1)}% · ${summary.below.length} subjects below target.`
      }
      if (summary.need <= summary.remaining) {
        return `Attend the next ${summary.need} classes to reach ${t}% overall · ${summary.below.length} subjects below target.`
      }
    }
    return msg
  }, [isSim, summary, displayPct, t, msg])

  const recoveryBySub = useMemo(() => {
    const map = {}
    for (const r of rows) {
      if (r.cond > 0 && r.pct < r.target && r.need > 0 && r.need <= r.remaining) {
        map[r.id] = computeRecoveryPlan(y, r, today)
      }
    }
    return map
  }, [y, rows, today])

  const leavePlan = useMemo(
    () => (leaveOpen && leaveDates.length > 0 ? simulateLeavePlan(y, leaveDates, today) : null),
    [leaveOpen, leaveDates, y, today]
  )

  const hasTypes = rows.some((r) => r.type === 'Theory' || r.type === 'Laboratory')
  const hasLow = rows.some((r) => r.cond > 0 && r.pct < r.target)
  const filteredRows = useMemo(() => {
    if (subFilter === 'low') return rows.filter((r) => r.cond > 0 && r.pct < r.target)
    if (subFilter === 'theory') return rows.filter((r) => r.type === 'Theory')
    if (subFilter === 'lab') return rows.filter((r) => r.type === 'Laboratory')
    return rows
  }, [rows, subFilter])

  const R = 78
  const C = 2 * Math.PI * R
  const p = displayPct ?? 0
  const realP = all.pct ?? 0
  const statusIcon = statusTone === 'good' ? '✓' : statusTone === 'bad' ? '✕' : statusTone === 'warn' ? '!' : '•'

  const markTodaySubject = (sid, attVal, btnEl) => {
    const nextCond = { ...(todayRec?.cond || {}) }
    const nextAtt = { ...(todayRec?.att || {}) }
    for (const { s, c } of todayRows) {
      nextCond[s.id] = c
      if (nextAtt[s.id] == null) nextAtt[s.id] = c
    }
    nextAtt[sid] = attVal
    onQuickSaveToday(today, { status: todayRec?.status || 'normal', cond: nextCond, att: nextAtt }, btnEl)
  }

  return (
    <section className="overview">
      <div className="hero card">
        <LightDial
          p={p}
          t={t}
          R={R}
          C={C}
          isSim={isSim}
          realP={realP}
          displayPct={displayPct}
          statusTone={statusTone}
          summary={summary}
        />

        <div className="hero-body">
          <div className="hero-top">
            <StatusBadge tone={statusTone} icon={statusIcon}>
              {statusText}
            </StatusBadge>
            {streak > 0 && (
              <StatusBadge tone="streak">
                <span
                  className="streak-flame fx-loop"
                  data-tier={streak >= 7 ? '3' : streak >= 3 ? '2' : '1'}
                  aria-hidden="true"
                >
                  <FlameIcon size={13} />
                </span>{' '}
                {streak}-day streak
              </StatusBadge>
            )}
            {y.archived && <StatusBadge tone="neutral">Archived</StatusBadge>}
            <span className="mut mono-tag">
              {greet} · {todayClasses > 0 ? `${todayClasses} classes today` : 'Off day today'}
            </span>
          </div>

          <h2 className="hero-title">{y.name}</h2>
          <p className="lead">{leadMsg}</p>

          <dl className="facts">
            <div>
              <dt>Attended</dt>
              <dd className="mono">
                <CountUp value={all.att + simAtt} />
              </dd>
            </div>
            <div>
              <dt>Held so far</dt>
              <dd className="mono">
                <CountUp value={all.cond + simAtt + simMiss} />
              </dd>
            </div>
            <div>
              <dt>Left in term</dt>
              <dd className="mono">
                <CountUp value={Math.max(0, all.remaining - simAtt - simMiss)} />
              </dd>
            </div>
            <div>
              <dt>Term total</dt>
              <dd className="mono">
                <CountUp value={all.total} />
              </dd>
            </div>
          </dl>

          {all.unmarked > 0 && (
            <div className="unmarked-warn" role="status">
              <StatusBadge tone="warn" icon="!">
                {all.unmarked} unmarked {all.unmarked === 1 ? 'class' : 'classes'}
              </StatusBadge>
              <span className="mut">
                {unmarkedList.length} past {unmarkedList.length === 1 ? 'day has' : 'days have'} no log and{' '}
                {unmarkedList.length === 1 ? 'is' : 'are'} excluded from percentages.
              </span>
              <button type="button" onClick={() => goLog(unmarkedList[0])}>
                Fill {unmarkedList[0]} →
              </button>
            </div>
          )}

          <div className="sim-bar">
            <span className="sim-title">What-if simulator</span>
            <div className="sim-ctrls">
              <label>
                Attend
                <Step v={simAtt} min={0} max={Math.max(20, all.remaining)} label="simulate attend" set={setSimAtt} />
              </label>
              <label>
                Miss
                <Step v={simMiss} min={0} max={Math.max(20, all.remaining)} label="simulate miss" set={setSimMiss} />
              </label>
              {isSim && (
                <button
                  type="button"
                  className="ghost sim-reset"
                  onClick={() => {
                    setSimAtt(0)
                    setSimMiss(0)
                  }}
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                className={`sim-reset ${leaveOpen ? 'big' : 'ghost'}`}
                onClick={() => setLeaveOpen((v) => !v)}
                aria-expanded={leaveOpen}
              >
                {leaveOpen ? 'Hide leave planner' : 'Leave planner'}
              </button>
            </div>
          </div>

          {all.cond === 0 && (
            <div className="acts">
              <button type="button" className="big" onClick={() => goLog()}>
                Log today’s classes
              </button>
            </div>
          )}
        </div>
      </div>

      {todayRows.length > 0 && (
        <div className="card today-card">
          <div className="today-head">
            <div>
              <h3>Today’s classes ({today})</h3>
              <p className="mut small-note">One-tap check-in for today’s scheduled sessions.</p>
            </div>
            <button type="button" className="ghost" onClick={() => goLog(today)}>
              Edit in Log →
            </button>
          </div>
          <div className="today-list">
            {todayRows.map(({ s, idx, c }) => {
              const savedAtt = todayRec?.att?.[s.id]
              const isPresent = savedAtt === c
              const isAbsent = savedAtt === 0
              return (
                <div key={s.id} className="today-row">
                  <span className="sub-label">
                    <i style={{ background: subjectColor(s, idx, season, tone) }} />
                    <span>{s.name}</span>
                    {s.code && <span className="sub-code mono">{s.code}</span>}
                    <span className="mut mono small-note">({c}h)</span>
                  </span>
                  <div className="today-btns">
                    <button
                      type="button"
                      className={isPresent ? 'on-good' : 'ghost'}
                      onClick={(e) => markTodaySubject(s.id, c, e.currentTarget)}
                    >
                      ✓ Present
                    </button>
                    <button
                      type="button"
                      className={isAbsent ? 'on-bad' : 'ghost'}
                      onClick={(e) => markTodaySubject(s.id, 0, e.currentTarget)}
                    >
                      ✕ Absent
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {leaveOpen && (
        <div className="card leave-card">
          <div className="today-head">
            <div>
              <h3>Leave planner</h3>
              <p className="mut small-note">
                Pick future dates to preview the impact of missing all scheduled classes on those days.
              </p>
            </div>
            {leaveDates.length > 0 && (
              <button type="button" className="ghost" onClick={() => setLeaveDates([])}>
                Clear all
              </button>
            )}
          </div>
          <div className="leave-controls">
            <input
              id="leave-date-input"
              name="leaveDate"
              type="date"
              aria-label="Planned leave date"
              min={today}
              max={y.end}
              value={leaveDateInput}
              onChange={(e) => setLeaveDateInput(e.target.value)}
            />
            <button
              type="button"
              className="big"
              disabled={
                !leaveDateInput ||
                leaveDateInput < today ||
                leaveDateInput > y.end ||
                leaveDates.includes(leaveDateInput)
              }
              onClick={() => setLeaveDates((prev) => [...prev, leaveDateInput].sort())}
            >
              Add leave date
            </button>
          </div>
          {leaveDates.length > 0 && (
            <div className="chips">
              {leaveDates.map((d) => (
                <span key={d} className="chip">
                  <span className="mono">{d}</span>
                  <button
                    type="button"
                    className="rm-btn"
                    aria-label={`Remove planned leave ${d}`}
                    onClick={() => setLeaveDates((prev) => prev.filter((x) => x !== d))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {leavePlan && (
            <div className="leave-results">
              <div className="leave-summary">
                <StatusBadge tone={leavePlan.summary.tone}>{leavePlan.summary.statusText}</StatusBadge>
                <strong>Projected overall: {pct(leavePlan.all.pct)}</strong>
                <span className="mut small-note">({leavePlan.missedTotal} scheduled classes missed)</span>
              </div>
              <div className="leave-sub-grid">
                {leavePlan.rows.map((r) => (
                  <div key={r.id} className="leave-sub-row">
                    <span>
                      {r.code ? `${r.code} · ` : ''}
                      {r.name}
                    </span>
                    <span
                      className="mono"
                      style={{ color: r.pct != null && r.pct < r.target ? 'var(--bad)' : 'var(--good)' }}
                    >
                      {pct(r.pct)} · {r.spare >= 0 ? `${r.spare} spare` : `${Math.abs(r.spare)} short`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="subjects-header">
        <div className="subjects-title-row">
          <h2>Subjects ({filteredRows.length})</h2>
          <span className="mut small-note">Default target {t}%</span>
        </div>
        {(hasTypes || hasLow || rows.length > 0) && (
          <div className="filter-pills" role="group" aria-label="Filter subjects">
            <button type="button" className={subFilter === 'all' ? 'on' : ''} onClick={() => setSubFilter('all')}>
              All ({rows.length})
            </button>
            <button type="button" className={subFilter === 'low' ? 'on' : ''} onClick={() => setSubFilter('low')}>
              Below target
            </button>
            {hasTypes && (
              <>
                <button
                  type="button"
                  className={subFilter === 'theory' ? 'on' : ''}
                  onClick={() => setSubFilter('theory')}
                >
                  Theory
                </button>
                <button type="button" className={subFilter === 'lab' ? 'on' : ''} onClick={() => setSubFilter('lab')}>
                  Laboratory
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid">
        {filteredRows.length === 0 ? (
          <EmptyState
            season={season}
            title={subFilter === 'low' ? 'All subjects are on target' : 'No matching subjects'}
            description={
              subFilter === 'low'
                ? 'Every active subject is currently meeting or above its minimum attendance target.'
                : 'Try switching back to All to view your subjects.'
            }
            actionLabel="Show all subjects"
            onAction={() => setSubFilter('all')}
          />
        ) : (
          filteredRows.map((s) => {
            const origIdx = rows.indexOf(s)
            return (
              <SubjectCard
                key={s.id}
                s={s}
                idx={origIdx}
                color={subjectColor(s, origIdx, season, tone)}
                spark={sparks[s.id]}
                recoveryPlan={recoveryBySub[s.id] || null}
                isOpen={openSub === s.id}
                onToggle={() => setOpenSub(openSub === s.id ? null : s.id)}
                sim={subSims[s.id] || { a: 0, m: 0 }}
                onSimChange={(next) => setSubSims({ ...subSims, [s.id]: next })}
                goLog={goLog}
              />
            )
          })
        )}
      </div>
    </section>
  )
}

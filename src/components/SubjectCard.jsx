// SPDX-License-Identifier: MIT

import { memo } from 'react'
import { simulateSubject } from '../domain/calc'
import { AttBar } from './AttBar'
import { BunkPips } from './BunkPips'
import { CountUp } from './CountUp'
import { Sparkline } from './Sparkline'

const SubjectCard = memo(function SubjectCard({
  s,
  idx,
  color,
  spark,
  recoveryPlan,
  isOpen,
  onToggle,
  sim,
  onSimChange,
  goLog,
}) {
  const hasSim = sim.a > 0 || sim.m > 0
  const simStats = hasSim ? simulateSubject(s, sim) : s
  const sCond = simStats.cond
  const sAtt = simStats.att
  const sRemaining = simStats.remaining
  const sNeed = simStats.need
  const sSpare = simStats.spare
  const activePct = simStats.pct
  const hasLogs = activePct != null
  const isLow = hasLogs && activePct < s.target

  const isUnreachable = sNeed > sRemaining
  const isBelowTarget = isLow && sNeed > 0
  const isTermNeedOnly = hasLogs && !isLow && sSpare === 0 && sNeed > 0
  const adviceIcon = isUnreachable ? '✕' : isBelowTarget ? '!' : sSpare > 0 || isTermNeedOnly ? '✓' : '•'
  const adviceTone = isUnreachable ? 'bad' : isBelowTarget ? 'warn' : sSpare > 0 || isTermNeedOnly ? 'good' : ''

  const advice = isUnreachable
    ? `Can't reach ${s.target}% anymore`
    : isBelowTarget
      ? `Attend next ${sNeed}`
      : sSpare > 0
        ? `Can miss ${sSpare} more`
        : sRemaining === 0 && sNeed === 0
          ? `Finished at ${hasLogs ? activePct.toFixed(1) : s.target}%`
          : isTermNeedOnly || (!hasLogs && sNeed > 0)
            ? `Need ${sNeed} of ${sRemaining} left`
            : `Right on ${s.target}% target`

  return (
    <article
      className={`card sub interactive-card ${isOpen ? 'is-open' : ''} ${isLow ? 'is-low' : ''}`}
      style={{ '--sub-c': color, '--stagger': `${idx * 35}ms` }}
    >
      <button type="button" className="sub-toggle" onClick={onToggle} aria-expanded={isOpen}>
        <div className="sub-head">
          <div className="sub-title-block">
            <h3>
              <i style={{ background: color }} />
              <span>{s.name}</span>
            </h3>
            {(s.code || s.type) && (
              <div className="sub-badges">
                {s.code && <span className="sub-code mono">{s.code}</span>}
                {s.type && <span className="sub-type">{s.type}</span>}
              </div>
            )}
          </div>
          <span
            className="num mono"
            style={{ color: activePct == null ? 'var(--ink)' : isLow ? 'var(--bad)' : 'var(--good)' }}
          >
            <CountUp value={activePct} decimals={1} suffix="%" />
          </span>
        </div>

        <AttBar pct={activePct ?? 0} target={s.target} color={color} size="md" delay={idx * 35} subjectName={s.name} />
        <Sparkline pts={spark} target={s.target} color={color} />

        <div className="sub-meta">
          <span className="mut">
            {sAtt}/{sCond} · min <b className="mono">{s.target}%</b> · {sRemaining} left
            {!hasSim && s.unmarked > 0 ? ` · ${s.unmarked} unmarked` : ''}
          </span>
          <span className={`advice ${adviceTone}`}>
            <span aria-hidden="true">{adviceIcon}</span> {advice}
          </span>
        </div>
        <BunkPips spare={sSpare} need={sNeed} />
      </button>

      {isOpen && (
        <div className="sub-drawer">
          {!hasSim && recoveryPlan && (
            <div className="sub-recovery-note">
              <span>
                Recovery: attend next <strong>{recoveryPlan.need}</strong>{' '}
                {recoveryPlan.need === 1 ? 'class' : 'classes'}
              </span>
              {recoveryPlan.expectedDate && <span className="mono">Target by {recoveryPlan.expectedDate}</span>}
            </div>
          )}
          <div className="drawer-row">
            <span>Quick simulate:</span>
            <div className="drawer-btns">
              <button type="button" onClick={() => onSimChange({ ...sim, a: sim.a + 1 })}>
                +1 Attend
              </button>
              <button type="button" onClick={() => onSimChange({ ...sim, m: sim.m + 1 })}>
                +1 Miss
              </button>
              {hasSim && (
                <button type="button" className="ghost" onClick={() => onSimChange({ a: 0, m: 0 })}>
                  Reset
                </button>
              )}
            </div>
          </div>
          <button type="button" className="ghost drawer-go" onClick={() => goLog()}>
            Open Log →
          </button>
        </div>
      )}
    </article>
  )
})

export default SubjectCard

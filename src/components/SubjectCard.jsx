// SPDX-License-Identifier: MIT

import { memo } from 'react'
import { simulateSubject } from '../domain/calc'
import { AttBar } from './AttBar'
import { BunkPips } from './BunkPips'
import { CountUp } from './CountUp'
import { Sparkline } from './Sparkline'

const SubjectCard = memo(function SubjectCard({ s, idx, color, spark, isOpen, onToggle, sim, onSimChange, goLog }) {
  const hasSim = sim.a > 0 || sim.m > 0
  const simStats = hasSim ? simulateSubject(s, sim) : s
  const sCond = simStats.cond
  const sAtt = simStats.att
  const sRemaining = simStats.remaining
  const sNeed = simStats.need
  const sSpare = simStats.spare
  const activePct = simStats.pct
  const isLow = activePct != null && activePct < s.target
  const adviceIcon = sNeed > sRemaining ? '✕' : sSpare > 0 ? '✓' : '!'

  const advice =
    sNeed > sRemaining
      ? `Can't reach ${s.target}% anymore`
      : sSpare > 0
        ? `Can miss ${sSpare} more`
        : sRemaining === 0 && sNeed === 0
          ? `Finished at ${activePct != null ? activePct.toFixed(1) : s.target}%`
          : sNeed === 0
            ? `Right on ${s.target}% target`
            : `Attend next ${sNeed}`

  return (
    <article
      className={`card sub interactive-card ${isOpen ? 'is-open' : ''} ${isLow ? 'is-low' : ''}`}
      style={{ '--sub-c': color, '--stagger': `${idx * 45}ms` }}
    >
      <button type="button" className="sub-toggle" onClick={onToggle} aria-expanded={isOpen}>
        <div className="sub-head">
          <h3>
            <i style={{ background: color }} />
            {s.name}
          </h3>
          <span
            className="num mono"
            style={{ color: activePct == null ? 'var(--ink)' : isLow ? 'var(--bad)' : 'var(--good)' }}
          >
            <CountUp value={activePct} decimals={1} suffix="%" />
          </span>
        </div>
        <AttBar pct={activePct ?? 0} target={s.target} color={color} size="md" delay={idx * 45} />
        <Sparkline pts={spark} target={s.target} color={color} />
        <div className="sub-meta">
          <span className="mut">
            {sAtt}/{sCond} · min <b className="mono">{s.target}%</b> · {sRemaining} left
            {!hasSim && s.unmarked > 0 ? ` · ${s.unmarked} unmarked` : ''}
          </span>
          <span className={`advice ${sNeed > sRemaining ? 'bad' : sSpare > 0 ? 'good' : sNeed > 0 ? 'warn' : ''}`}>
            <span aria-hidden="true">{adviceIcon}</span> {advice}
          </span>
        </div>
        <BunkPips spare={sSpare} need={sNeed} />
      </button>

      {isOpen && (
        <div className="sub-drawer">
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
            Log in calendar →
          </button>
        </div>
      )}
    </article>
  )
})

export default SubjectCard

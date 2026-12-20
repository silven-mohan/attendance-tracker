// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { COLORS, subjectColor } from '../domain/calc'
import { useInViewPause } from '../hooks/useMediaQuery'
import { AttBar } from '../components/AttBar'
import { AuthForm } from '../components/AuthForm'
import { StatusBadge } from '../components/ui/Primitives'

export default function Login({ season, tone, onStartDemo }) {
  const [mode, setMode] = useState('in')
  const [previewOpen, setPreviewOpen] = useState(false)
  const previewRef = useInViewPause()
  const previewColors = [
    subjectColor({ color: COLORS[0] }, 0, season, tone),
    subjectColor({ color: COLORS[1] }, 1, season, tone),
    subjectColor({ color: COLORS[3] }, 3, season, tone),
  ]

  return (
    <main className="login-wrap page-enter">
      <div className="login-grid">
        <section className="login card">
          <div className="login-head">
            <span className="pill-tag">Academic Attendance Planner</span>
            <h1>Know exactly how many classes you can miss.</h1>
            <p className="mut">
              Track subjects with custom min %, 1 hr &amp; 2 hr class durations, and automatic holiday detection.
            </p>
          </div>
          <AuthForm mode={mode} setMode={setMode} />
          {onStartDemo && (
            <div className="demo-entry">
              <div className="divider">
                <span>or explore sample workspace</span>
              </div>
              <button type="button" className="demo-launch-btn full-btn" onClick={onStartDemo}>
                Explore B.Tech CSE Sample Workspace →
              </button>
            </div>
          )}
        </section>

        <div className="login-preview-shell">
          <button
            type="button"
            className="ghost full-btn preview-toggle"
            aria-expanded={previewOpen}
            onClick={() => setPreviewOpen((v) => !v)}
          >
            {previewOpen ? 'Hide live preview ▲' : 'Show live preview ▼'}
          </button>

          <aside ref={previewRef} className={`card login-preview ${previewOpen ? 'is-open' : ''}`} aria-hidden="true">
            <div className="login-preview-gloss fx-loop" aria-hidden="true" />
            <div className="preview-top">
              <StatusBadge tone="good" icon="✓">
                On Track
              </StatusBadge>
              <span className="mut mono-tag">B.Tech CSE · Sem 4</span>
            </div>
            <div className="preview-ring login-preview-ring">
              <svg viewBox="0 0 120 120" width="106" height="106">
                <circle cx="60" cy="60" r="46" className="trk" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  className="arc"
                  style={{
                    strokeDasharray: '242 290',
                    stroke: tone === 'light' ? 'var(--good)' : 'var(--light-color, var(--good))',
                  }}
                  transform="rotate(-90 60 60)"
                />
                <text x="60" y="64" textAnchor="middle" className="big-n" style={{ fontSize: '24px' }}>
                  84%
                </text>
              </svg>
              <div>
                <strong>Can miss 6 more classes</strong>
                <p className="mut small-note">75% target · 18 left in term</p>
              </div>
            </div>
            <div className="preview-bars">
              {[
                ['CS401 · Database Management Systems', 88, 75, previewColors[0]],
                ['CSL406 · DBMS Laboratory (2h)', 92, 80, previewColors[1]],
                ['CS402 · Operating Systems', 81, 75, previewColors[2]],
              ].map(([n, v, t, c], i) => (
                <div key={n} className="preview-row">
                  <div className="preview-lbl">
                    <span>
                      <i style={{ background: c }} />
                      <span className="preview-name">{n}</span>
                    </span>
                    <b className="mono">{v}%</b>
                  </div>
                  <AttBar pct={v} target={t} color={c} size="sm" delay={i * 55} />
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>

      <section className="public-landing card" aria-label="About Attendance Tracker">
        <div className="landing-cols">
          <div>
            <h2>Built for college timetables</h2>
            <ul className="landing-list mut">
              <li>Track subject-wise minimums (75% default or custom lab thresholds).</li>
              <li>Model 1 hr, 2 hr, and 3 hr practical sessions accurately.</li>
              <li>Exclude public holidays, weekends, and unscheduled off days automatically.</li>
              <li>Share your timetable link or QR code with classmates without sharing personal logs.</li>
            </ul>
          </div>
          <div>
            <h2>How the 75% math works</h2>
            <p className="mut">
              Live percentage is <b>Attended ÷ Held so far × 100</b>. Only today and upcoming unlogged classes count as
              remaining; past unlogged days stay flagged as unmarked so your percentage is never inflated. Safe skip
              buffer equals <b>Remaining − Classes needed</b> across overall and per-subject targets.
            </p>
          </div>
        </div>
        <div className="landing-faq">
          <h2>Frequently asked questions</h2>
          <dl>
            <div>
              <dt>Does editing my weekly timetable rewrite past attendance?</dt>
              <dd className="mut">
                No. Saved days snapshot held class counts so schedule changes only affect future dates.
              </dd>
            </div>
            <div>
              <dt>Can I use it offline or install it on my phone?</dt>
              <dd className="mut">
                Yes. Install it from Chrome or Safari; offline edits cache locally and sync when reconnected.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  )
}

// SPDX-License-Identifier: MIT

export function SkeletonLoader() {
  return (
    <div className="shell" aria-label="Loading workspace">
      <div className="card-bar top skel-bar">
        <span className="skel-line is-short" style={{ width: '132px', height: '24px' }} />
        <span className="skel-pill" />
      </div>
      <div className="card skel-hero">
        <div className="skel-ring" aria-hidden="true" />
        <div className="skel-lines" aria-hidden="true">
          <span className="skel-pill" />
          <span className="skel-line is-title" />
          <span className="skel-line" style={{ width: '78%' }} />
          <span className="skel-line is-short" />
        </div>
      </div>
      <div className="grid">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card skel-card" aria-hidden="true">
            <span className="skel-line is-title" style={{ height: '18px', width: '68%' }} />
            <span className="skel-line" style={{ height: '12px', width: '100%' }} />
            <span className="skel-pill" />
          </div>
        ))}
      </div>
    </div>
  )
}

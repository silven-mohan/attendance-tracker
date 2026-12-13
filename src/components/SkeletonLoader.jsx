// SPDX-License-Identifier: MIT

export function SkeletonLoader() {
  return (
    <div className="shell" aria-label="Loading workspace">
      <div className="card-bar top skel-bar" />
      <div className="card skel-hero" />
      <div className="grid">
        <div className="card skel-card" />
        <div className="card skel-card" />
        <div className="card skel-card" />
      </div>
    </div>
  )
}

// SPDX-License-Identifier: MIT

import { useEffect, useId, useRef } from 'react'
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap'

export function StatusBadge({ tone = 'neutral', icon = null, children, className = '' }) {
  return (
    <span className={`status-pill ${tone} ${className}`.trim()}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </span>
  )
}

function SeasonEmptyEmblem({ season = 'winter' }) {
  if (season === 'summer') {
    return (
      <svg className="empty-season-art fx-loop" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r="10" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="2" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <line
            key={deg}
            x1="26"
            y1="6"
            x2="26"
            y2="12"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            transform={`rotate(${deg} 26 26)`}
          />
        ))}
      </svg>
    )
  }
  if (season === 'monsoon') {
    return (
      <svg className="empty-season-art fx-loop" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <path
          d="M15 29h22a7 7 0 0 0 1-14 10 10 0 0 0-19-2 6.5 6.5 0 0 0-4 16z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="19" y1="35" x2="17" y2="42" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <line x1="27" y1="35" x2="25" y2="44" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <line x1="35" y1="35" x2="33" y2="41" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }
  if (season === 'autumn') {
    return (
      <svg className="empty-season-art fx-loop" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <path
          d="M26 8C16 14 12 24 16 34c4 6 10 8 10 11 0-3 6-5 10-11 4-10 0-20-10-26z"
          fill="currentColor"
          fillOpacity="0.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M26 15v26M26 26l-6-4M26 30l6-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg className="empty-season-art fx-loop" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
      {[0, 60, 120].map((deg) => (
        <line
          key={deg}
          x1="26"
          y1="10"
          x2="26"
          y2="42"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          transform={`rotate(${deg} 26 26)`}
        />
      ))}
      <circle cx="26" cy="26" r="5" fill="currentColor" fillOpacity="0.28" />
    </svg>
  )
}

export function Dialog({ label, title, onClose, children, className = '' }) {
  const dialogRef = useRef(null)
  const titleId = useId()

  useDialogFocusTrap(true, dialogRef, onClose)

  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
    }
  }, [])

  return (
    <>
      <div className="sheet-backdrop modal-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`card modal-dialog ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : label}
      >
        <div className="modal-header settings-head">
          <div className="sheet-handle" aria-hidden="true" />
          <div className="modal-header-row">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="ghost modal-close-btn" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </>
  )
}

export function EmptyState({ title, description, actionLabel, onAction, season = '' }) {
  const resolvedSeason =
    season ||
    (typeof document !== 'undefined' ? document.querySelector('.app')?.getAttribute('data-season') : '') ||
    'winter'
  return (
    <div className="rep-empty">
      <SeasonEmptyEmblem season={resolvedSeason} />
      <strong>{title}</strong>
      {description && <p className="mut small-note">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" className="big" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}

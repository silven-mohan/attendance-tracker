// SPDX-License-Identifier: MIT

import { useEffect } from 'react'

export function StatusBadge({ tone = 'neutral', icon = null, children, className = '' }) {
  return (
    <span className={`status-pill ${tone} ${className}`.trim()}>
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
    </span>
  )
}

export function Dialog({ label, title, onClose, children, className = '' }) {
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <>
      <div className="sheet-backdrop modal-backdrop" onClick={onClose} aria-hidden="true" />
      <div className={`card modal-dialog ${className}`.trim()} role="dialog" aria-modal="true" aria-label={label}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="settings-head">
          <h3>{title}</h3>
          <button type="button" className="ghost" onClick={onClose}>
            Done
          </button>
        </div>
        {children}
      </div>
    </>
  )
}

export function EmptyState({ title, description, actionLabel, onAction }) {
  return (
    <div className="rep-empty">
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

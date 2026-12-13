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

export function Dialog({ label, title, onClose, children, className = '' }) {
  const dialogRef = useRef(null)
  const titleId = useId()

  useDialogFocusTrap(true, dialogRef, onClose)

  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    const appRoot = dialogRef.current?.closest('.app')
    const inertTargets = []
    if (appRoot) {
      for (const child of appRoot.children) {
        if (
          child !== dialogRef.current &&
          !child.classList.contains('modal-backdrop') &&
          !child.classList.contains('toasts') &&
          child.getAttribute('aria-live') !== 'assertive'
        ) {
          inertTargets.push({ el: child, prevInert: child.inert })
          child.inert = true
        }
      }
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      for (const { el, prevInert } of inertTargets) {
        el.inert = prevInert
      }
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

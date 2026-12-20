// SPDX-License-Identifier: MIT

export function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div
          className={`toast toast-${t.severity || 'info'} ${t.leaving ? 'is-leaving' : ''}`}
          style={{ '--toast-dur': `${t.durationMs || 6200}ms` }}
          key={t.id}
          role="status"
        >
          <b>
            <span className="toast-ico" aria-hidden="true">
              {t.icon || 'ℹ'}
            </span>{' '}
            {t.title}
          </b>
          <span>{t.body}</span>
          <div>
            {t.actionLabel && t.actionFn && (
              <button
                type="button"
                onClick={() => {
                  t.actionFn()
                  onDismiss(t.id)
                }}
              >
                {t.actionLabel}
              </button>
            )}
            {t.go && (
              <button
                type="button"
                onClick={() => {
                  t.go()
                  onDismiss(t.id)
                }}
              >
                Open
              </button>
            )}
            <button type="button" className="ghost" onClick={() => onDismiss(t.id)}>
              Dismiss
            </button>
          </div>
          <span className="toast-bar" aria-hidden="true" />
        </div>
      ))}
    </div>
  )
}

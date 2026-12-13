// SPDX-License-Identifier: MIT

import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useDialogFocusTrap(isOpen, dialogRef, onClose) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return undefined
    const prevFocused = typeof document.activeElement?.focus === 'function' ? document.activeElement : null
    const dialog = dialogRef.current
    if (!dialog) return undefined

    const appRoot = dialog.closest('.app')
    const inertTargets = []
    if (appRoot) {
      for (const child of appRoot.children) {
        if (
          child !== dialog &&
          !child.classList.contains('modal-backdrop') &&
          !child.classList.contains('toasts') &&
          child.getAttribute('aria-live') !== 'assertive'
        ) {
          inertTargets.push({ el: child, prevInert: child.inert })
          child.inert = true
        }
      }
    }

    const getFocusable = () =>
      Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) =>
          typeof el.focus === 'function' &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden'
      )

    const initialTarget = getFocusable()[0] ?? dialog
    initialTarget.focus({ preventScroll: true })

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCloseRef.current?.()
        return
      }
      if (e.key !== 'Tab') return
      const items = getFocusable()
      if (items.length === 0) {
        e.preventDefault()
        dialog.focus({ preventScroll: true })
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      for (const { el, prevInert } of inertTargets) {
        el.inert = prevInert
      }
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [isOpen, dialogRef])
}

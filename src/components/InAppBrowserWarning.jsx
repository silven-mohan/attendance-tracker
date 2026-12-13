// SPDX-License-Identifier: MIT

import { useState } from 'react'
import { isInAppBrowser } from '../domain/share'

export function InAppBrowserWarning() {
  const [copied, setCopied] = useState(false)
  if (typeof navigator === 'undefined' || !isInAppBrowser()) return null
  const copyCurrent = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }
  return (
    <div className="inapp-warn" role="alert">
      <strong>Open in your browser to sign in</strong>
      <p className="mut">
        Google sign-in often fails inside WhatsApp or Instagram browsers. Tap <b>⋮</b> or <b>•••</b> and choose{' '}
        <b>Open in browser</b> (Chrome/Safari), or copy this link:
      </p>
      <button type="button" className="ghost" onClick={copyCurrent}>
        {copied ? '✓ Link copied' : 'Copy page link'}
      </button>
    </div>
  )
}

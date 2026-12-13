// SPDX-License-Identifier: MIT

import { useMemo } from 'react'
import { encode as encodeQr } from 'uqr'

export function QrCode({ value, size = 180 }) {
  const path = useMemo(() => {
    if (!value) return null
    const qr = encodeQr(value)
    let d = ''
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.data[r][c]) d += `M${c},${r}h1v1h-1z`
      }
    }
    return { size: qr.size, d }
  }, [value])
  if (!path) return null
  return (
    <div className="qr-box" aria-label="QR code for share link">
      <svg
        viewBox={`-2 -2 ${path.size + 4} ${path.size + 4}`}
        width={size}
        height={size}
        role="img"
        aria-label="QR code"
      >
        <rect x="-2" y="-2" width={path.size + 4} height={path.size + 4} fill="#ffffff" rx="2" />
        <path d={path.d} fill="#07111f" />
      </svg>
    </div>
  )
}

// SPDX-License-Identifier: MIT

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="10"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="1.5"
      />
      <circle cx="18" cy="18" r="10" fill="none" stroke="var(--line-strong)" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r="10"
        fill="none"
        stroke="var(--acc)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="46 63"
        transform="rotate(-90 18 18)"
      />
      <path
        d="M13.5 18.3L16.5 21.3L22.5 14.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

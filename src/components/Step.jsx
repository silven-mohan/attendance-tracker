// SPDX-License-Identifier: MIT

export function Step({ v, set, min, max, label }) {
  return (
    <span className="step">
      <button type="button" aria-label={`Less ${label}`} disabled={v <= min} onClick={() => set(v - 1)}>
        −
      </button>
      <output>{v}</output>
      <button type="button" aria-label={`More ${label}`} disabled={v >= max} onClick={() => set(v + 1)}>
        +
      </button>
    </span>
  )
}

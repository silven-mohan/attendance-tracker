// SPDX-License-Identifier: MIT

export function BunkPips({ spare, need }) {
  if (spare <= 0 && need <= 0) return null
  const count = spare > 0 ? spare : need
  const shown = Math.min(10, count)
  const extra = count - shown
  return (
    <div className="pips" title={spare > 0 ? `${spare} spare classes you can miss` : `${need} classes you must attend`}>
      <span className="pips-label">Upcoming</span>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={`pip ${spare > 0 ? 'spare' : 'need'}`} />
      ))}
      {extra > 0 && <span className="pip-more mono">+{extra}</span>}
    </div>
  )
}

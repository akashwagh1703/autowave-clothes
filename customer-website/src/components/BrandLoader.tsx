export default function BrandLoader({
  overlay = false,
  compact = false,
}: {
  overlay?: boolean
  compact?: boolean
  label?: string
}) {
  const wave = (
    <img className="aw-wave-mark" src="/loader.svg" width={120} height={48} alt="" role="status" aria-live="polite" aria-label="Loading" />
  )

  if (!overlay) {
    return <div className={compact ? "aw-wave-inline" : "aw-wave-panel"}>{wave}</div>
  }

  return <div className="aw-wave-overlay">{wave}</div>
}

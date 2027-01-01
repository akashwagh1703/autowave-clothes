export default function WaveRibbon({ className = "" }: { className?: string }) {
  return (
    <svg className={`aw-wave-ribbon ${className}`} viewBox="0 0 1440 140" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 78 C 180 28, 320 118, 520 72 S 860 18, 1080 70 S 1320 118, 1440 64 L 1440 140 L 0 140 Z" />
      <path className="is-soft" d="M0 96 C 220 58, 380 128, 600 88 S 940 42, 1160 92 S 1340 124, 1440 86 L 1440 140 L 0 140 Z" />
    </svg>
  )
}

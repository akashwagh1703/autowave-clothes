"use client"

import { useEffect, useId, useRef, useState } from "react"

function finePointer() {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function Magnetic({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node || !finePointer() || reducedMotion()) return

    const move = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect()
      const x = event.clientX - (rect.left + rect.width / 2)
      const y = event.clientY - (rect.top + rect.height / 2)
      const pullX = Math.max(-10, Math.min(10, x * 0.22))
      const pullY = Math.max(-8, Math.min(8, y * 0.22))
      node.style.transform = `translate(${pullX}px, ${pullY}px)`
    }
    const leave = () => {
      node.style.transform = ""
    }
    node.addEventListener("pointermove", move)
    node.addEventListener("pointerleave", leave)
    return () => {
      node.removeEventListener("pointermove", move)
      node.removeEventListener("pointerleave", leave)
    }
  }, [])

  return (
    <span ref={ref} className={`aw-magnetic ${className}`}>
      {children}
    </span>
  )
}

export function useVelocityTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const node = ref.current
    if (!node || !finePointer() || reducedMotion()) return

    let lastX = 0
    let lastY = 0
    let lastT = 0

    const move = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect()
      const now = performance.now()
      const dt = Math.max(16, now - lastT || 16)
      const vx = (event.clientX - lastX) / dt
      const vy = (event.clientY - lastY) / dt
      lastX = event.clientX
      lastY = event.clientY
      lastT = now
      const px = (event.clientX - rect.left) / rect.width - 0.5
      const py = (event.clientY - rect.top) / rect.height - 0.5
      const tiltX = Math.max(-11, Math.min(11, -py * 12 - vy * 1.6))
      const tiltY = Math.max(-11, Math.min(11, px * 12 + vx * 1.6))
      node.style.transform = `perspective(820px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(-4px)`
    }
    const leave = () => {
      node.style.transform = ""
    }
    node.addEventListener("pointermove", move)
    node.addEventListener("pointerleave", leave)
    return () => {
      node.removeEventListener("pointermove", move)
      node.removeEventListener("pointerleave", leave)
    }
  }, [])

  return ref
}

export function ProgressButton({
  busy = false,
  done = false,
  className = "",
  children,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; done?: boolean }) {
  const [fill, setFill] = useState(0)

  useEffect(() => {
    if (done) {
      setFill(100)
      return
    }
    if (!busy) {
      setFill(0)
      return
    }
    setFill(14)
    const timer = window.setInterval(() => setFill((value) => Math.min(88, value + 9)), 160)
    return () => window.clearInterval(timer)
  }, [busy, done])

  return (
    <button
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${className} aw-progress-btn ${busy ? "is-busy" : ""} ${done ? "is-done" : ""}`}
      style={{ ["--aw-fill" as string]: `${fill}%`, ...rest.style }}
    >
      <span className="aw-progress-btn-label">{children}</span>
    </button>
  )
}

export function HoldConfirm({
  onConfirm,
  children,
  className = "",
  disabled,
  holdLabel = "Keep holding",
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  onConfirm: () => void
  holdLabel?: string
}) {
  const [progress, setProgress] = useState(0)
  const holding = useRef(false)
  const started = useRef(0)
  const frame = useRef(0)
  const done = useRef(false)

  function stop() {
    holding.current = false
    cancelAnimationFrame(frame.current)
    if (!done.current) setProgress(0)
  }

  function tick(now: number) {
    if (!holding.current) return
    const next = Math.min(1, (now - started.current) / 850)
    setProgress(next)
    if (next >= 1) {
      holding.current = false
      done.current = true
      setProgress(0)
      onConfirm()
      window.setTimeout(() => {
        done.current = false
      }, 400)
      return
    }
    frame.current = requestAnimationFrame(tick)
  }

  function start() {
    if (disabled || holding.current) return
    holding.current = true
    started.current = performance.now()
    frame.current = requestAnimationFrame(tick)
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return (
    <button
      {...rest}
      type={rest.type || "button"}
      disabled={disabled}
      className={`${className} aw-hold ${progress > 0 ? "is-holding" : ""}`}
      style={{ ["--aw-hold" as string]: `${progress * 100}%`, ...rest.style }}
      onPointerDown={(event) => {
        rest.onPointerDown?.(event)
        if (event.button === 0) start()
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => {
        rest.onKeyDown?.(event)
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          start()
        }
      }}
      onKeyUp={(event) => {
        rest.onKeyUp?.(event)
        if (event.key === " " || event.key === "Enter") stop()
      }}
      onClick={(event) => event.preventDefault()}
    >
      <span className="aw-hold-label">{progress > 0.08 ? holdLabel : children}</span>
    </button>
  )
}

const HEART = "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"

export function LiquidHeart({ filled, size = 16 }: { filled: boolean; size?: number }) {
  const clip = useId()
  return (
    <span className={`aw-liquid-heart ${filled ? "is-filled" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size}>
        <defs>
          <clipPath id={clip}>
            <path d={HEART} />
          </clipPath>
        </defs>
        <path className="aw-heart-outline" d={HEART} />
        <g clipPath={`url(#${clip})`}>
          <rect className="aw-heart-liquid" x="0" y="0" width="24" height="24" />
          <path className="aw-heart-wave" d="M0 14 C4 11 8 17 12 14 C16 11 20 17 24 14 V24 H0 Z" />
        </g>
      </svg>
    </span>
  )
}

export function ProductSkeletons({ count = 8 }: { count?: number }) {
  return (
    <div className="aw-skeleton-grid" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="aw-skeleton-card">
          <div className="aw-skeleton aw-skeleton-media" />
          <div className="aw-skeleton aw-skeleton-line" />
          <div className="aw-skeleton aw-skeleton-line is-short" />
        </div>
      ))}
    </div>
  )
}

export function CartSkeletons() {
  return (
    <div className="aw-skeleton-cart" aria-busy="true" aria-label="Loading cart">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="aw-skeleton-cart-row">
          <div className="aw-skeleton aw-skeleton-thumb" />
          <div className="flex-1">
            <div className="aw-skeleton aw-skeleton-line" />
            <div className="aw-skeleton aw-skeleton-line is-short" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function OrderSkeletons() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading account">
      <div className="aw-skeleton aw-skeleton-panel" />
      <div className="aw-skeleton aw-skeleton-panel" />
    </div>
  )
}

export function CheckoutSkeleton() {
  return (
    <div className="aw-page" aria-busy="true" aria-label="Loading checkout">
      <div className="aw-skeleton aw-skeleton-line is-short mx-auto mb-6" />
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="aw-skeleton aw-skeleton-panel" />
        <div className="aw-skeleton aw-skeleton-panel" />
      </div>
    </div>
  )
}

export default function ListingLoading() {
  return (
    <div className="aw-page aw-listing">
      <div className="aw-skeleton aw-skeleton-line is-short mb-4" />
      <ProductSkeletons />
    </div>
  )
}

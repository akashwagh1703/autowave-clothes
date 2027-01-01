"use client"

import { useEffect, useState } from "react"
import { CheckCircle2, Home, Package, Shirt, Truck, X } from "lucide-react"

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })

const ICONS: Record<string, typeof Package> = {
  placed: Package,
  confirmed: CheckCircle2,
  processing: Shirt,
  shipped: Truck,
  delivered: Home,
  cancelled: X,
}

export default function OrderTracking({ progress, play = false }: { progress: any[]; play?: boolean }) {
  const steps = progress || []
  const last = steps.reduce((found: number, step: any, index: number) => (step.at ? index : found), 0)
  const [shown, setShown] = useState(play ? -1 : last)

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!play || reduce) {
      setShown(last)
      return
    }
    setShown(-1)
    let index = 0
    const timer = window.setInterval(() => {
      setShown(index)
      index += 1
      if (index > last) window.clearInterval(timer)
    }, 320)
    return () => window.clearInterval(timer)
  }, [play, last, steps.map((step: any) => `${step.key}:${step.at || ""}`).join("|")])

  return (
    <ol className={`aw-track aw-track-rich ${play ? "aw-track-play" : ""}`} aria-label="Order progress">
      {steps.map((step: any, index: number) => {
        const Icon = ICONS[step.key] || Package
        const revealed = index <= shown
        const done = revealed && index <= last
        const current = revealed && index === last
        return (
          <li
            key={step.key}
            className={`${revealed ? "is-revealed" : ""} ${done ? "is-done" : ""} ${current ? "is-current" : ""}`}
            aria-current={current ? "step" : undefined}
            style={play ? undefined : { animationDelay: `${index * 80}ms` }}
          >
            <span className="aw-track-dot"><Icon size={13} /></span>
            <b>{step.label}</b>
            <small>{step.at && revealed ? day.format(new Date(step.at)) : ""}</small>
          </li>
        )
      })}
    </ol>
  )
}

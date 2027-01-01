"use client"

import { Check } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"

const STEPS = ["Cart", "Checkout", "Confirmed"] as const

export default function ProcessSteps({ current }: { current: 1 | 2 | 3 }) {
  const list = useRef<HTMLOListElement>(null)
  const [pill, setPill] = useState({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const root = list.current
    const active = root?.querySelector(".is-active") as HTMLElement | null
    if (!root || !active) return
    setPill({ left: active.offsetLeft, width: active.offsetWidth })
  }, [current])

  return (
    <ol ref={list} className="aw-steps" aria-label="Checkout progress">
      <span className="aw-steps-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} aria-hidden="true" />
      {STEPS.map((label, index) => {
        const step = (index + 1) as 1 | 2 | 3
        const done = step < current
        const active = step === current
        return (
          <li key={label} className={done ? "is-done" : active ? "is-active" : ""}>
            <span>{done ? <Check size={14} /> : step}</span>
            {label}
          </li>
        )
      })}
    </ol>
  )
}

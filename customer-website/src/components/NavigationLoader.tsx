"use client"

import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

export default function NavigationLoader() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(false)
  const hideTimer = useRef<number | null>(null)

  function hideSoon() {
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setVisible(false), 180)
  }

  useEffect(() => {
    hideSoon()
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    }
  }, [pathname])

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as HTMLElement | null)?.closest("a")
      if (!link) return
      const href = link.getAttribute("href")
      if (!href || href.startsWith("http") || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || link.target === "_blank") return
      if (href.split("?")[0] === pathname) return
      setVisible(true)
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [pathname])

  return <div className={`aw-progress ${visible ? "is-on" : ""}`} aria-hidden={!visible} />
}

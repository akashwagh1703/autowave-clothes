"use client"

import Link from "next/link"
import { useEffect, useId, useRef, useState } from "react"
import { Search } from "lucide-react"
import { api } from "@/lib/api"

export default function SearchBox({ compact = false, expand = false }: { compact?: boolean; expand?: boolean }) {
  const inputId = useId()
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState("")
  const [items, setItems] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(!expand)

  useEffect(() => {
    if (q.trim().length < 2) {
      setItems([])
      return
    }
    const timer = setTimeout(() => {
      api(`/storefront/suggestions?q=${encodeURIComponent(q)}`)
        .then((res) => {
          setItems(res.data || [])
          setOpen(true)
        })
        .catch(() => setItems([]))
    }, 160)
    return () => clearTimeout(timer)
  }, [q])

  useEffect(() => {
    if (!expand || !expanded) return
    input.current?.focus()
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node) && !q.trim()) setExpanded(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !q.trim()) setExpanded(false)
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", onKey)
    }
  }, [expand, expanded, q])

  if (expand && !expanded) {
    return (
      <button type="button" className="aw-search-launch" aria-label="Search nightwear" onClick={() => setExpanded(true)}>
        <Search size={18} />
      </button>
    )
  }

  return (
    <div ref={root} className={`aw-search ${compact ? "is-compact" : ""} ${expand ? "is-expanded" : ""}`}>
      <form
        action="/search"
        onSubmit={(event) => {
          if (q.trim().length < 2) event.preventDefault()
        }}
      >
        <label className="sr-only" htmlFor={inputId}>Search nightwear</label>
        <Search size={15} className="aw-search-icon" />
        <input
          ref={input}
          id={inputId}
          name="q"
          className="aw-search-input"
          placeholder="Search nightwear"
          value={q}
          maxLength={80}
          onChange={(e) => setQ(e.target.value.slice(0, 80))}
          onFocus={() => items.length > 0 && setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false)
          }}
          autoComplete="off"
        />
        <button type="submit" className="aw-search-go" aria-label="Search">Go</button>
      </form>
      {open && items.length > 0 && (
        <ul className="aw-search-suggest">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/product/${item.slug}`} onClick={() => setOpen(false)}>
                {item.name} · ₹{item.selling_price}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

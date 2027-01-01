"use client"

import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { SlidersHorizontal, X } from "lucide-react"
import { api } from "@/lib/api"
import { isCataloguePrice, priceInput } from "@/lib/validators"

type FilterDraft = {
  audience: string
  size: string
  fabric: string
  colour: string
  print: string
  min_price: string
  max_price: string
  sort: string
  available: string
}

const EMPTY: FilterDraft = {
  audience: "",
  size: "",
  fabric: "",
  colour: "",
  print: "",
  min_price: "",
  max_price: "",
  sort: "latest",
  available: "",
}

function fromParams(searchParams: URLSearchParams): FilterDraft {
  return {
    audience: searchParams.get("audience") || "",
    size: searchParams.get("size") || "",
    fabric: searchParams.get("fabric") || "",
    colour: searchParams.get("colour") || "",
    print: searchParams.get("print") || "",
    min_price: searchParams.get("min_price") || "",
    max_price: searchParams.get("max_price") || "",
    sort: searchParams.get("sort") || "latest",
    available: searchParams.get("available") || "",
  }
}

function activeCount(draft: FilterDraft, lockedAudience: boolean) {
  return [
    lockedAudience ? "" : draft.audience,
    draft.size,
    draft.fabric,
    draft.colour,
    draft.print,
    draft.min_price,
    draft.max_price,
    draft.available,
    draft.sort !== "latest" ? draft.sort : "",
  ].filter(Boolean).length
}

export default function ListingFilters() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [filters, setFilters] = useState<any>(null)
  const [open, setOpen] = useState(false)
  const lockedAudience = ["/women", "/girls", "/kids"].includes(pathname)
  const applied = useMemo(() => fromParams(new URLSearchParams(searchParams.toString())), [searchParams])
  const [draft, setDraft] = useState<FilterDraft>(applied)
  const [priceError, setPriceError] = useState("")
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const audience = lockedAudience ? pathname.replace("/", "") : ""
    const query = audience ? `?audience=${encodeURIComponent(audience)}` : ""
    api(`/storefront/filters${query}`).then((res) => setFilters(res.data)).catch(() => setFilters({}))
  }, [lockedAudience, pathname])

  useEffect(() => {
    setDraft(applied)
  }, [applied])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKey)
    }
  }, [open])

  function setField(key: keyof FilterDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function apply() {
    const minPrice = Number(filters?.min_price || 399)
    const maxPrice = Number(filters?.max_price || 1599)
    if (!isCataloguePrice(draft.min_price, minPrice, maxPrice) || !isCataloguePrice(draft.max_price, minPrice, maxPrice)) {
      setPriceError(`Enter a price between ₹${minPrice} and ₹${maxPrice}.`)
      return
    }
    if (draft.min_price && draft.max_price && Number(draft.min_price) > Number(draft.max_price)) {
      setPriceError("Minimum price cannot be higher than maximum price.")
      return
    }
    setPriceError("")
    const params = new URLSearchParams(searchParams.toString())
    const next = lockedAudience ? { ...draft, audience: "" } : draft
    Object.entries(next).forEach(([key, value]) => {
      if (!value || (key === "sort" && value === "latest")) params.delete(key)
      else params.set(key, value)
    })
    params.delete("page")
    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname)
    setOpen(false)
  }

  function clear() {
    setDraft(EMPTY)
    const params = new URLSearchParams()
    const category = searchParams.get("category")
    if (category) params.set("category", category)
    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname)
    setOpen(false)
  }

  const count = activeCount(applied, lockedAudience)

  return (
    <div className="aw-filter-bar">
      <button type="button" className="aw-filter-btn" onClick={() => { setDraft(applied); setOpen(true) }}>
        <SlidersHorizontal size={14} />
        Filter{count ? ` · ${count}` : ""}
      </button>
      <label className="aw-filter-sort">
        <span className="sr-only">Sort</span>
        <select
          value={applied.sort}
          onChange={(event) => {
            const params = new URLSearchParams(searchParams.toString())
            if (event.target.value === "latest") params.delete("sort")
            else params.set("sort", event.target.value)
            params.delete("page")
            const query = params.toString()
            router.push(query ? `${pathname}?${query}` : pathname)
          }}
        >
          <option value="latest">Latest</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
        </select>
      </label>

      {mounted && createPortal(
      <div className={`aw-filter-root ${open ? "is-open" : ""}`} aria-hidden={!open}>
        <button type="button" className="aw-filter-backdrop" aria-label="Close filters" onClick={() => setOpen(false)} />
        <aside className="aw-filter-panel" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="aw-filter-head">
            <h2>Filters</h2>
            <button type="button" className="aw-drawer-close" aria-label="Close filters" onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <div className="aw-filter-body">
            {!lockedAudience && (
              <fieldset>
                <legend>Audience</legend>
                <div className="aw-filter-chips">
                  {[["", "All"], ["women", "Women"], ["girls", "Girls"], ["kids", "Kids"]].map(([value, label]) => (
                    <button key={label} type="button" className={`aw-chip ${draft.audience === value ? "is-active" : ""}`} onClick={() => setField("audience", value)}>{label}</button>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend>Size</legend>
              <div className="aw-filter-chips">
                <button type="button" className={`aw-chip ${!draft.size ? "is-active" : ""}`} onClick={() => setField("size", "")}>All</button>
                {(filters?.sizes || []).map((size: string) => (
                  <button key={size} type="button" className={`aw-chip ${draft.size === size ? "is-active" : ""}`} onClick={() => setField("size", size)}>{size}</button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Fabric</legend>
              <div className="aw-filter-chips">
                <button type="button" className={`aw-chip ${!draft.fabric ? "is-active" : ""}`} onClick={() => setField("fabric", "")}>All</button>
                {(filters?.fabrics || []).map((fabric: string) => (
                  <button key={fabric} type="button" className={`aw-chip ${draft.fabric === fabric ? "is-active" : ""}`} onClick={() => setField("fabric", fabric)}>{fabric}</button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Colour</legend>
              <div className="aw-filter-chips">
                <button type="button" className={`aw-chip ${!draft.colour ? "is-active" : ""}`} onClick={() => setField("colour", "")}>All</button>
                {(filters?.colours || []).map((colour: string) => (
                  <button key={colour} type="button" className={`aw-chip ${draft.colour === colour ? "is-active" : ""}`} onClick={() => setField("colour", colour)}>{colour}</button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Print</legend>
              <div className="aw-filter-chips">
                <button type="button" className={`aw-chip ${!draft.print ? "is-active" : ""}`} onClick={() => setField("print", "")}>All</button>
                {(filters?.prints || []).map((print: string) => (
                  <button key={print} type="button" className={`aw-chip ${draft.print === print ? "is-active" : ""}`} onClick={() => setField("print", print)}>{print}</button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Price</legend>
              <div className="aw-filter-price">
                <input className={`aw-input ${priceError ? "is-invalid" : ""}`} inputMode="numeric" maxLength={4} placeholder={`Min ₹${Number(filters?.min_price || 399)}`} value={draft.min_price} onChange={(e) => { setField("min_price", priceInput(e.target.value)); setPriceError("") }} />
                <input className={`aw-input ${priceError ? "is-invalid" : ""}`} inputMode="numeric" maxLength={4} placeholder={`Max ₹${Number(filters?.max_price || 1599)}`} value={draft.max_price} onChange={(e) => { setField("max_price", priceInput(e.target.value)); setPriceError("") }} />
              </div>
              {priceError && <p className="aw-field-error" role="alert">{priceError}</p>}
            </fieldset>
            <button
              type="button"
              className={`aw-stock-toggle ${draft.available === "1" ? "is-on" : ""}`}
              role="switch"
              aria-checked={draft.available === "1"}
              onClick={() => setField("available", draft.available === "1" ? "" : "1")}
            >
              <span className="aw-stock-toggle-track" aria-hidden="true"><span /></span>
              In stock only
            </button>
          </div>
          <div className="aw-filter-foot">
            <button type="button" className="aw-btn-ghost" onClick={clear}>Clear</button>
            <button type="button" className="aw-btn" onClick={apply}>Apply</button>
          </div>
        </aside>
      </div>,
      document.body)}
    </div>
  )
}

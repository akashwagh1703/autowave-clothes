"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Search } from "lucide-react"
import ProductTrack from "@/components/ProductTrack"
import { api } from "@/lib/api"
import { Suspense } from "react"
import PageHeader from "@/components/PageHeader"
import { ProductSkeletons, ProgressButton } from "@/components/motion"

function SearchInner() {
  const searchParams = useSearchParams()
  const initial = searchParams.get("q") || ""
  const [q, setQ] = useState(initial)
  const [results, setResults] = useState<any[]>([])
  const [message, setMessage] = useState("")
  const [alertTone, setAlertTone] = useState<"error" | "ok">("error")
  const [busy, setBusy] = useState(false)

  async function run(term: string) {
    if (!term.trim()) return
    setBusy(true)
    try {
      const res = await api(`/storefront/products?q=${encodeURIComponent(term)}`)
      setResults(res.data || [])
      setAlertTone((res.data || []).length ? "ok" : "error")
      setMessage((res.data || []).length ? "" : "No nightwear products found.")
    } catch (err: any) {
      setAlertTone("error")
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { if (initial) run(initial) }, [initial])

  async function search(e: React.FormEvent) {
    e.preventDefault()
    if (q.trim().length < 2) {
      setAlertTone("error")
      setMessage("Enter at least 2 characters to search.")
      return
    }
    await run(q)
  }

  return (
    <div className="aw-page">
      <PageHeader kicker="Find a style" title="Search" subtitle="Search nightwear by name, print or fabric." />
      <form onSubmit={search} className="flex gap-2 mb-8 max-w-2xl mx-auto">
        <label className="sr-only" htmlFor="search-page">Search nightwear</label>
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--aw-muted)]" />
          <input id="search-page" className="aw-input pl-9" maxLength={80} value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} placeholder="Search nightwear" />
        </div>
        <ProgressButton className="aw-btn shrink-0" busy={busy}><Search size={16} /> {busy ? "Searching" : "Search"}</ProgressButton>
      </form>
      {busy && <ProductSkeletons />}
      {message && <p className={`aw-alert mb-4 ${alertTone === "error" ? "is-error" : "is-ok"}`} role="alert">{message}</p>}
      {!busy && (
        <div className="aw-handoff">
          <ProductTrack products={results} />
        </div>
      )}
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<ProductSkeletons />}>
      <SearchInner />
    </Suspense>
  )
}

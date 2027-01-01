import ProductTrack from "./ProductTrack"
import ListingFilters from "./ListingFilters"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight, Shirt } from "lucide-react"
import EmptyState from "./EmptyState"
import PageHeader from "./PageHeader"

export default async function Listing({
  title,
  query,
  searchParams,
}: {
  title: string
  query: string
  searchParams?: Record<string, string | undefined>
}) {
  const params = new URLSearchParams(query)
  Object.entries(searchParams || {}).forEach(([key, value]) => {
    if (value) params.set(key, value)
  })
  let json: any = { data: [], meta: {} }
  let error = ""
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/storefront/products?${params.toString()}`, { next: { revalidate: 30 } })
    json = await res.json()
    if (!res.ok) error = json.message || "Unable to load products"
  } catch {
    error = "Unable to load products"
  }

  const page = Number(searchParams?.page || 1)
  const lastPage = json.meta?.last_page || 1

  return (
    <div className="aw-page aw-listing">
      <PageHeader title={title} />
      <Suspense fallback={null}>
        <ListingFilters />
      </Suspense>
      {error && <p className="mb-6 text-center">{error}</p>}
      {!error && (json.data || []).length === 0 && (
        <EmptyState icon={Shirt} title="No matching nightwear" body="Try another size, fabric or colour, or browse the full collection." href="/women" action="Shop women" />
      )}
      <div className="aw-handoff">
        <ProductTrack products={json.data || []} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mt-8 text-sm">
        <p className="text-[var(--aw-muted)]">{json.meta?.total || 0} products</p>
        <div className="flex items-center gap-2">
          {page > 1 && (
            <Link href={`?${new URLSearchParams({ ...(searchParams as any), page: String(page - 1) }).toString()}`} className="aw-btn-ghost min-h-10 px-3">
              <ChevronLeft size={16} /> Previous
            </Link>
          )}
          <span className="px-2">Page {page} of {lastPage}</span>
          {page < lastPage && (
            <Link href={`?${new URLSearchParams({ ...(searchParams as any), page: String(page + 1) }).toString()}`} className="aw-btn-ghost min-h-10 px-3">
              Next <ChevronRight size={16} />
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

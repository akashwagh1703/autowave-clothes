"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Heart } from "lucide-react"
import ProductTrack from "@/components/ProductTrack"
import { api } from "@/lib/api"
import { isCustomerLoggedIn, redirectToLogin } from "@/lib/auth"
import EmptyState from "@/components/EmptyState"
import PageHeader from "@/components/PageHeader"
import { ProductSkeletons } from "@/components/motion"

export default function WishlistPage() {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isCustomerLoggedIn()) {
      redirectToLogin(router, "Please login to view your wishlist.")
      return
    }
    api("/wishlist")
      .then((res) => setItems(res.data || []))
      .catch(() => {
        redirectToLogin(router, "Please login to view your wishlist.")
      })
      .finally(() => setLoading(false))
  }, [router])

  if (loading || !isCustomerLoggedIn()) return <div className="aw-page"><ProductSkeletons /></div>

  return (
    <div className="aw-page">
      <PageHeader kicker="Saved styles" title="Wishlist" subtitle={items.length ? `${items.length} saved nightwear piece${items.length === 1 ? "" : "s"}` : "Save favourites to shop later"} />
      {items.length === 0 && (
        <EmptyState icon={Heart} title="No saved pieces yet" body="Tap the heart on any product to keep it here." href="/new" action="Browse new arrivals" />
      )}
      <div className="aw-handoff">
        <ProductTrack products={items.map((item) => ({ ...item.product, wished: true }))} />
      </div>
    </div>
  )
}

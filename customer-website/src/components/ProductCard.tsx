"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ShoppingBag, Zap } from "lucide-react"
import { useState } from "react"
import { api } from "@/lib/api"
import { isCustomerLoggedIn, redirectToLogin } from "@/lib/auth"
import { useCommerce } from "./CommerceProvider"
import { LiquidHeart, ProgressButton, useVelocityTilt } from "./motion"
import StoreImage from "./StoreImage"

export default function ProductCard({ product }: { product: any }) {
  const router = useRouter()
  const tilt = useVelocityTilt<HTMLElement>()
  const { celebrateCart, celebrateWish, showToast } = useCommerce()
  const [wishBusy, setWishBusy] = useState(false)
  const [wished, setWished] = useState(Boolean(product.wished))
  const [wishPop, setWishPop] = useState(false)
  const [cartState, setCartState] = useState<"idle" | "busy" | "done">("idle")
  const [buyBusy, setBuyBusy] = useState(false)
  const [showHover, setShowHover] = useState(false)
  const image = product.image || product.images?.[0]?.url
  const hover = product.hover_image || product.images?.[1]?.url

  async function toggleWishlist(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    if (wishBusy) return
    if (!isCustomerLoggedIn()) {
      redirectToLogin(router, "Please login to save items to your wishlist.")
      return
    }
    setWishBusy(true)
    try {
      const res = await api("/wishlist/toggle", { method: "POST", body: JSON.stringify({ product_id: product.id }) })
      const added = Boolean(res.data?.wishlisted)
      setWished(added)
      setWishPop(true)
      window.setTimeout(() => setWishPop(false), 560)
      celebrateWish(added)
    } catch {
      redirectToLogin(router, "Please login to save items to your wishlist.")
    } finally {
      setWishBusy(false)
    }
  }

  async function quickAdd(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    if (!product.default_variant_id) {
      window.location.href = `/product/${product.slug}`
      return
    }
    if (cartState !== "idle") return
    const button = e.currentTarget
    const origin = (button.closest(".aw-media") as HTMLElement | null) || button
    setCartState("busy")
    try {
      await api("/cart/items", { method: "POST", body: JSON.stringify({ product_variant_id: product.default_variant_id, quantity: 1 }) })
      setCartState("done")
      celebrateCart(origin, image)
      window.setTimeout(() => setCartState("idle"), 1400)
    } catch (err: any) {
      setCartState("idle")
      showToast(err.message || "Choose a size on the product page", "error")
    }
  }

  async function buyNow(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    if (!product.default_variant_id) {
      router.push(`/product/${product.slug}`)
      return
    }
    if (buyBusy) return
    setBuyBusy(true)
    try {
      await api("/cart/items", { method: "POST", body: JSON.stringify({ product_variant_id: product.default_variant_id, quantity: 1 }) })
      router.push("/checkout")
    } catch (err: any) {
      setBuyBusy(false)
      showToast(err.message || "Choose a size on the product page", "error")
    }
  }

  return (
    <article
      ref={tilt}
      className="group aw-product-card"
      onPointerEnter={() => hover && setShowHover(true)}
      onFocus={() => hover && setShowHover(true)}
    >
      <div className="aw-media relative aspect-[4/5]">
        <Link href={`/product/${product.slug}`} className="relative block h-full">
          {image ? (
            <>
              <StoreImage src={image} alt={product.name} className="aw-media-primary object-cover" sizes="(max-width: 767px) 50vw, 25vw" />
              {hover && showHover && <StoreImage src={hover} alt="" className="aw-media-hover object-cover" sizes="(max-width: 767px) 50vw, 25vw" />}
            </>
          ) : (
            <div className="h-full grid place-items-center text-sm text-[var(--aw-muted)]">AutoWave</div>
          )}
        </Link>
        <div className="aw-card-badges">
          {product.is_new_arrival && <span className="aw-card-badge is-new">New</span>}
          {product.is_best_seller && <span className="aw-card-badge is-best">Best</span>}
          {product.discount_percent ? <span className="aw-card-badge is-sale">{product.discount_percent}%</span> : null}
        </div>
        <button
          type="button"
          onClick={toggleWishlist}
          className={`aw-card-wish ${wishPop ? "aw-heart-pop" : ""} ${wished ? "is-wished" : ""}`}
          aria-label={`Wishlist ${product.name}`}
          aria-pressed={wished}
        >
          <LiquidHeart size={14} filled={wished} />
          {wishPop && wished && (
            <span className="aw-heart-burst" aria-hidden="true">
              <i style={{ ["--dx" as string]: "-14px", ["--dy" as string]: "-16px" }} />
              <i style={{ ["--dx" as string]: "14px", ["--dy" as string]: "-12px" }} />
              <i style={{ ["--dx" as string]: "-10px", ["--dy" as string]: "14px" }} />
              <i style={{ ["--dx" as string]: "12px", ["--dy" as string]: "12px" }} />
            </span>
          )}
        </button>
        <div className="aw-card-actions">
          <ProgressButton
            type="button"
            onClick={quickAdd}
            busy={cartState === "busy"}
            done={cartState === "done"}
            className={`aw-btn-secondary aw-card-action ${cartState === "busy" ? "aw-btn-busy" : ""} ${cartState === "done" ? "aw-btn-done" : ""}`}
          >
            <ShoppingBag size={12} />
            {cartState === "busy" ? "Adding" : cartState === "done" ? "Added" : "Add"}
          </ProgressButton>
          <ProgressButton type="button" onClick={buyNow} busy={buyBusy} className="aw-btn aw-card-action">
            <Zap size={12} />
            {buyBusy ? "Buying" : "Buy"}
          </ProgressButton>
        </div>
      </div>
      <Link href={`/product/${product.slug}`} className="aw-card-copy block">
        <h3 className="aw-card-name text-[var(--aw-ink)] group-hover:text-[var(--aw-navy)] transition-colors">{product.name}</h3>
        <p className="aw-card-price">
          From ₹{Number(product.selling_price).toFixed(0)}
          {String(product.mrp) !== String(product.selling_price) && (
            <span className="aw-card-mrp">₹{Number(product.mrp).toFixed(0)}</span>
          )}
        </p>
      </Link>
    </article>
  )
}

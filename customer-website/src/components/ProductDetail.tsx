"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { api } from "@/lib/api"
import ProductSlider from "./ProductSlider"
import { useCommerce } from "./CommerceProvider"
import { shippingText } from "@/lib/shipping"
import { MapPin, ShoppingBag, Zap } from "lucide-react"
import { isIndianPincode, pinInput } from "@/lib/validators"
import { isCustomerLoggedIn, redirectToLogin } from "@/lib/auth"
import { LiquidHeart, Magnetic, ProgressButton } from "./motion"
import StoreImage from "./StoreImage"

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL"]

function sizeRank(size: string) {
  const named = SIZE_ORDER.indexOf(size.toUpperCase())
  if (named >= 0) return named
  const numeric = Number.parseFloat(size)
  if (!Number.isNaN(numeric)) return 100 + numeric
  return 200
}

export default function ProductDetail({ product }: { product: any }) {
  const router = useRouter()
  const { store, celebrateCart, celebrateWish, showToast } = useCommerce()
  const [cartState, setCartState] = useState<"idle" | "busy" | "done">("idle")
  const [buyBusy, setBuyBusy] = useState(false)
  const [wished, setWished] = useState(false)
  const [wishPop, setWishPop] = useState(false)
  const colours = useMemo(() => [...new Set((product.variants || []).map((v: any) => String(v.colour)))] as string[], [product])
  const [colour, setColour] = useState<string>(String(colours[0] || ""))
  const sizes = (product.variants || [])
    .filter((v: any) => v.colour === colour)
    .sort((a: any, b: any) => {
      const rank = sizeRank(String(a.size)) - sizeRank(String(b.size))
      return rank !== 0 ? rank : String(a.size).localeCompare(String(b.size), undefined, { numeric: true })
    })
  const [variantId, setVariantId] = useState(sizes.find((v: any) => v.available > 0)?.id || sizes[0]?.id)
  const [message, setMessage] = useState("")
  const [activeImage, setActiveImage] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [pincode, setPincode] = useState("")
  const [delivery, setDelivery] = useState("")
  const [pinState, setPinState] = useState<"idle" | "busy" | "ok" | "error">("idle")
  const [pinError, setPinError] = useState("")
  const selected = (product.variants || []).find((v: any) => v.id === variantId) || sizes[0]
  const images = product.images || []
  const image = images[activeImage]?.url || images[0]?.url
  const purchasable = (selected?.available || 0) > 0

  useEffect(() => {
    const recent = JSON.parse(localStorage.getItem("aw_recent") || "[]")
    const next = [{ id: product.id, name: product.name, slug: product.slug, image: images[0]?.url, selling_price: product.selling_price, mrp: product.mrp }, ...recent.filter((item: any) => item.id !== product.id)].slice(0, 8)
    localStorage.setItem("aw_recent", JSON.stringify(next))
  }, [product, images])

  async function addToCart() {
    if (!purchasable) {
      setMessage("This size is currently unavailable.")
      return
    }
    if (cartState !== "idle") return
    setCartState("busy")
    try {
      await api("/cart/items", { method: "POST", body: JSON.stringify({ product_variant_id: selected.id, quantity: 1 }) })
      setCartState("done")
      setMessage("Added to cart")
      const origin = document.querySelector("[data-product-image]") as HTMLElement | null
      celebrateCart(origin, image)
      window.setTimeout(() => setCartState("idle"), 1400)
    } catch (err: any) {
      setCartState("idle")
      setMessage(err.message)
      showToast(err.message, "error")
    }
  }

  async function buyNow() {
    if (!purchasable) {
      setMessage("This size is currently unavailable.")
      return
    }
    if (buyBusy) return
    setBuyBusy(true)
    try {
      await api("/cart/items", { method: "POST", body: JSON.stringify({ product_variant_id: selected.id, quantity: 1 }) })
      router.push("/checkout")
    } catch (err: any) {
      setBuyBusy(false)
      setMessage(err.message)
    }
  }

  async function toggleWishlist() {
    if (!isCustomerLoggedIn()) {
      redirectToLogin(router, "Please login to save items to your wishlist.")
      return
    }
    try {
      const res = await api("/wishlist/toggle", { method: "POST", body: JSON.stringify({ product_id: product.id }) })
      const added = Boolean(res.data?.wishlisted)
      setWished(added)
      setWishPop(true)
      window.setTimeout(() => setWishPop(false), 560)
      setMessage(added ? "Saved to wishlist" : "Removed from wishlist")
      celebrateWish(added)
    } catch {
      redirectToLogin(router, "Please login to save items to your wishlist.")
    }
  }

  async function checkDelivery(e: React.FormEvent) {
    e.preventDefault()
    if (!isIndianPincode(pincode)) {
      setPinState("error")
      setPinError(pincode.length === 0 ? "Enter a 6-digit PIN code." : "Enter a valid 6-digit Indian PIN code.")
      setDelivery("")
      showToast("Enter a valid 6-digit Indian PIN code.", "error")
      return
    }
    setPinState("busy")
    setPinError("")
    setDelivery("")
    try {
      const res = await api(`/storefront/delivery-estimate?pincode=${encodeURIComponent(pincode)}`)
      if (res.data.serviceable) {
        setPinState("ok")
        setDelivery(`${res.data.estimate}. ${res.data.note}`)
      } else {
        setPinState("error")
        setPinError(res.data.note || "Delivery is not available for this PIN code.")
        showToast(res.data.note || "Delivery is not available for this PIN code.", "error")
      }
    } catch (err: any) {
      setPinState("error")
      setPinError(err.message || "Unable to check this PIN code.")
      showToast(err.message || "Unable to check this PIN code.", "error")
    }
  }

  return (
    <div className="aw-page aw-product-page">
      <div className="aw-product-layout">
        <div className="aw-fade-up aw-stage-wrap">
          <button data-product-image className="aw-media aw-stage group relative aspect-[4/5] w-full overflow-hidden rounded-[24px]" onClick={() => setZoom(!zoom)} aria-label="Toggle image zoom">
            {image && <StoreImage src={image} alt={product.name} className={`object-cover transition-transform duration-500 ${zoom ? "scale-125" : "group-hover:scale-105"}`} sizes="(max-width: 767px) 100vw, 50vw" priority />}
          </button>
          <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
            {images.map((item: any, index: number) => (
              <button key={index} onClick={() => setActiveImage(index)} className={`relative w-16 h-20 overflow-hidden rounded-xl border ${activeImage === index ? "border-[var(--aw-navy)]" : "border-[var(--aw-line)]"}`}>
                {item.url && <StoreImage src={item.url} alt={`${product.name} view ${index + 1}`} className="object-cover" sizes="64px" />}
              </button>
            ))}
          </div>
        </div>
        <div className="aw-fade-up">
        <div className="aw-panel aw-product-buy">
          <p className="aw-kicker">{product.category?.name}</p>
          <h1 className="aw-product-name">{product.name}</h1>
          <p className="aw-product-price">
            ₹{selected?.selling_price}
            {String(selected?.mrp) !== String(selected?.selling_price) && <span className="aw-mrp line-through">₹{selected?.mrp}</span>}
          </p>
          <div className="mt-6">
            <p className="text-sm font-medium mb-2">Colour</p>
            <div className="flex flex-wrap gap-2">{colours.map((c) => <button key={c} onClick={() => { setColour(c); const next = product.variants.find((v: any) => v.colour === c && v.available > 0) || product.variants.find((v: any) => v.colour === c); setVariantId(next?.id) }} className={`aw-chip ${colour === c ? "is-active" : ""}`}>{c}</button>)}</div>
          </div>
          <div className="mt-6">
            <p className="text-sm font-medium mb-2">{product.audience === "women" ? "Size" : "Age / size"}</p>
            <div className="flex flex-wrap gap-2">{sizes.map((v: any) => (
              <button key={v.id} disabled={v.available <= 0} onClick={() => setVariantId(v.id)} className={`aw-chip ${variantId === v.id ? "is-active" : ""}`}>
                {v.size}{v.age_range && v.age_range !== v.size ? ` · ${v.age_range}` : ""}
              </button>
            ))}</div>
          </div>
          <p className="mt-4 text-sm">{purchasable ? `In stock · ${selected.available} available` : "Currently unavailable"}</p>
          {selected?.measurements && (
            <div className="mt-4 text-sm">
              <p className="font-medium">Garment measurements</p>
              {Object.entries(selected.measurements).map(([key, value]) => <p key={key}>{key}: {String(value)}</p>)}
            </div>
          )}
          <div className="hidden md:flex flex-wrap gap-3 mt-6">
            <Magnetic><ProgressButton onClick={buyNow} disabled={!purchasable} busy={buyBusy} className="aw-btn"><Zap size={16} /> {buyBusy ? "Buying" : "Buy Now"}</ProgressButton></Magnetic>
            <ProgressButton onClick={addToCart} disabled={!purchasable} busy={cartState === "busy"} done={cartState === "done"} className={`aw-btn-secondary ${cartState === "busy" ? "aw-btn-busy" : ""} ${cartState === "done" ? "aw-btn-done" : ""}`}>
              <ShoppingBag size={16} />
              {cartState === "busy" ? "Adding..." : cartState === "done" ? "Added" : "Add to Cart"}
            </ProgressButton>
            <button onClick={toggleWishlist} className={`aw-btn-ghost relative ${wishPop ? "aw-heart-pop" : ""}`}>
              <LiquidHeart size={16} filled={wished} />
              {wished ? "Wishlisted" : "Wishlist"}
              {wishPop && wished && (
                <span className="aw-heart-burst" aria-hidden="true">
                  <i style={{ ["--dx" as string]: "-14px", ["--dy" as string]: "-16px" }} />
                  <i style={{ ["--dx" as string]: "14px", ["--dy" as string]: "-12px" }} />
                  <i style={{ ["--dx" as string]: "-10px", ["--dy" as string]: "14px" }} />
                  <i style={{ ["--dx" as string]: "12px", ["--dy" as string]: "12px" }} />
                </span>
              )}
            </button>
          </div>
          {message && <p className="mt-3 text-sm">{message}</p>}
          <form onSubmit={checkDelivery} className="aw-pin-check" noValidate>
            <label className="sr-only" htmlFor="pincode">PIN code</label>
            <input
              id="pincode"
              className={`aw-input ${pinError ? "is-invalid" : ""}`}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              placeholder="Enter 6-digit PIN code"
              value={pincode}
              onChange={(e) => {
                setPincode(pinInput(e.target.value))
                setPinError("")
                setDelivery("")
                setPinState("idle")
              }}
            />
            <ProgressButton className={`aw-btn-secondary shrink-0 ${pinState === "busy" ? "aw-btn-busy" : ""}`} busy={pinState === "busy"}>
              <MapPin size={16} /> {pinState === "busy" ? "Checking..." : "Check"}
            </ProgressButton>
          </form>
          {pinError && <p className="aw-alert is-error" role="alert">{pinError}</p>}
          {delivery && <p className="aw-alert is-ok aw-pin-result" role="status">{delivery}</p>}
        </div>
          <div className="aw-product-details">
            <h2>Product details</h2>
            <p>{product.description}</p>
            {product.fabric && <p><strong>Fabric:</strong> {product.fabric}</p>}
            {product.print_name && <p><strong>Print:</strong> {product.print_name}</p>}
            {product.wash_care && <p><strong>Wash care:</strong> {product.wash_care}</p>}
            {product.details && Object.entries(product.details).map(([key, value]) => <p key={key}><strong>{key.trim()}:</strong> {String(value)}</p>)}
            {product.size_chart_url ? <p><a className="underline" href={product.size_chart_url} target="_blank" rel="noreferrer">View size chart</a></p> : <p>Use the size options above. Garment measurements are shown when they have been recorded for this product.</p>}
            {product.shipping_info && <p>{product.shipping_info}</p>}
            <p>{shippingText(store)} Delivery timing is confirmed after dispatch.</p>
            <p>{product.return_eligible ? "This product is return-eligible. See the return policy." : "This product is not marked return-eligible."} {product.exchange_eligible ? "Exchange is available where the policy allows." : ""}</p>
          </div>
          {(product.reviews || []).length > 0 && (
            <div className="aw-product-details">
              <h2>Reviews</h2>
              {product.reviews.map((review: any) => <p key={review.id} className="border-t border-[var(--aw-line)] py-2">{review.rating}/5 · {review.title} {review.body}</p>)}
            </div>
          )}
        </div>
      </div>
      <div className="aw-buy-bar lg:hidden fixed inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-[var(--aw-line)] p-3 flex gap-2">
        <ProgressButton onClick={buyNow} disabled={!purchasable} busy={buyBusy} className="aw-btn flex-1"><Zap size={16} /> {buyBusy ? "Buying" : "Buy Now"}</ProgressButton>
        <ProgressButton onClick={addToCart} disabled={!purchasable} busy={cartState === "busy"} done={cartState === "done"} className={`aw-btn-secondary flex-1 ${cartState === "busy" ? "aw-btn-busy" : ""} ${cartState === "done" ? "aw-btn-done" : ""}`}>
          <ShoppingBag size={16} />
          {cartState === "busy" ? "Adding..." : cartState === "done" ? "Added" : "Add"}
        </ProgressButton>
        <button onClick={toggleWishlist} className={`aw-btn-ghost px-3 relative ${wishPop ? "aw-heart-pop" : ""}`} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}>
          <LiquidHeart size={18} filled={wished} />
        </button>
      </div>
      <ProductSlider
        title="Related products"
        href={`/${product.audience || "women"}`}
        products={product.related || []}
        embedded
      />
    </div>
  )
}

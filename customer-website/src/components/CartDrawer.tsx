"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Minus, Plus, ShoppingBag, Trash2, Truck, X } from "lucide-react"
import { api } from "@/lib/api"
import { useCommerce } from "@/components/CommerceProvider"
import { CartSkeletons, HoldConfirm, Magnetic } from "@/components/motion"
import StoreImage from "@/components/StoreImage"

export default function CartDrawer() {
  const { store, cartOpen, closeCart, refreshCart, showToast, cartTick } = useCommerce()
  const [cart, setCart] = useState<any>(null)
  const [error, setError] = useState("")
  const [busyId, setBusyId] = useState<number | null>(null)

  async function load() {
    try {
      const res = await api("/cart")
      setCart(res.data)
      setError("")
    } catch (err: any) {
      setError(err.message || "Unable to load cart")
    }
  }

  useEffect(() => {
    if (cartOpen) load()
  }, [cartOpen, cartTick])

  useEffect(() => {
    if (!cartOpen) return
    const drawer = document.querySelector(".aw-drawer") as HTMLElement | null
    const target = document.querySelector("[data-cart-target]") as HTMLElement | null
    if (!drawer || !target) return
    const from = target.getBoundingClientRect()
    const box = drawer.getBoundingClientRect()
    drawer.style.transformOrigin = `${from.left + from.width / 2 - box.left}px ${from.top + from.height / 2 - box.top}px`
  }, [cartOpen])

  useEffect(() => {
    if (!cartOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart()
    }
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = ""
      window.removeEventListener("keydown", onKey)
    }
  }, [cartOpen, closeCart])

  const subtotal = Number(cart?.subtotal || 0)
  const remaining = store.freeAbove === null ? null : Math.max(0, store.freeAbove - subtotal)
  const progress = store.freeAbove ? Math.min(100, (subtotal / store.freeAbove) * 100) : 100
  const itemCount = useMemo(
    () => (cart?.items || []).reduce((sum: number, item: any) => sum + Number(item.quantity || 0), 0),
    [cart],
  )
  const hasUnavailable = Boolean(cart?.has_unavailable_items)

  async function changeQty(item: any, quantity: number) {
    const maxQty = Math.max(1, Number(item.available || 1))
    if (quantity < 1 || quantity > maxQty || quantity === item.quantity) return
    setBusyId(item.id)
    try {
      const res = await api(`/cart/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ quantity }) })
      setCart(res.data)
      refreshCart()
    } catch (err: any) {
      showToast(err.message || "Unable to update quantity", "error")
    } finally {
      setBusyId(null)
    }
  }

  async function removeItem(item: any) {
    setBusyId(item.id)
    try {
      const res = await api(`/cart/items/${item.id}`, { method: "DELETE" })
      setCart(res.data)
      refreshCart()
      showToast("Removed from cart")
    } catch (err: any) {
      showToast(err.message || "Unable to remove item", "error")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={`aw-drawer-root ${cartOpen ? "is-open" : ""}`} aria-hidden={!cartOpen}>
      <button type="button" className="aw-drawer-backdrop" aria-label="Close cart" onClick={closeCart} />
      <aside className="aw-drawer" role="dialog" aria-modal="true" aria-label="Cart">
        <div className="aw-drawer-head">
          <div>
            <p className="aw-kicker">Your bag</p>
            <h2>Cart</h2>
            <p className="text-sm text-[var(--aw-muted)]">
              {itemCount ? (hasUnavailable ? "Remove unavailable items to checkout" : `${itemCount} item${itemCount === 1 ? "" : "s"}`) : "Add nightwear to begin"}
            </p>
          </div>
          <button type="button" className="aw-drawer-close" aria-label="Close cart" onClick={closeCart}>
            <X size={18} />
          </button>
        </div>

        <div className="aw-drawer-body">
          {error && <p className="text-sm text-[var(--aw-danger)]">{error}</p>}
          {!cart && !error && <CartSkeletons />}
          {cart && cart.items.length === 0 && (
            <div className="aw-empty py-10">
              <span className="aw-empty-icon"><ShoppingBag size={26} /></span>
              <h2>Your cart is empty</h2>
              <p>Browse comfortable nightwear for women, girls and kids.</p>
              <Link href="/women" className="aw-btn mt-5" onClick={closeCart}>Shop nightwear</Link>
            </div>
          )}
          {cart?.items?.map((item: any) => (
            <article key={item.id} className={`aw-drawer-item aw-handoff-item ${busyId === item.id ? "opacity-60" : ""}`}>
              <Link href={`/product/${item.product.slug}`} className="aw-media relative w-20 aspect-[4/5] shrink-0 rounded-2xl overflow-hidden" onClick={closeCart}>
                {item.product.image && <StoreImage src={item.product.image} alt={item.product.name} className="object-cover" sizes="80px" />}
              </Link>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-3">
                  <div>
                    <Link href={`/product/${item.product.slug}`} className="font-semibold hover:text-[var(--aw-navy)]" onClick={closeCart}>{item.product.name}</Link>
                    <p className="text-sm text-[var(--aw-muted)] mt-1">{item.size} · {item.colour}</p>
                    {item.purchasable === false && <p className="text-sm text-[var(--aw-danger)] mt-1">This item is no longer available. Remove it to checkout.</p>}
                  </div>
                  <p className="font-semibold whitespace-nowrap">₹{item.line_total}</p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="aw-qty">
                    <button type="button" aria-label="Decrease quantity" onClick={() => changeQty(item, item.quantity - 1)} disabled={item.purchasable === false || item.quantity <= 1}><Minus size={14} /></button>
                    <span>{item.quantity}</span>
                    <button type="button" aria-label="Increase quantity" onClick={() => changeQty(item, item.quantity + 1)} disabled={item.purchasable === false || item.quantity >= Number(item.available || 0)}><Plus size={14} /></button>
                  </div>
                  <HoldConfirm
                    className="aw-hold-inline inline-flex items-center gap-1 text-sm text-[var(--aw-muted)] hover:text-[var(--aw-navy)]"
                    holdLabel="Hold to remove"
                    onConfirm={() => removeItem(item)}
                  >
                    <Trash2 size={15} /> Remove
                  </HoldConfirm>
                </div>
              </div>
            </article>
          ))}
        </div>

        {cart && cart.items.length > 0 && (
          <div className="aw-drawer-foot">
            {remaining !== null && <div className="mb-3">
              <div className="flex items-center gap-2 text-sm mb-2">
                <Truck size={16} className="text-[var(--aw-teal)]" />
                {remaining > 0 ? `Add ₹${Math.ceil(remaining)} more for complimentary shipping` : "Complimentary shipping unlocked"}
              </div>
              <div className="h-1.5 rounded-full bg-[var(--aw-well)] overflow-hidden">
                <div className="h-full bg-[var(--aw-teal)] transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>}
            <div className="flex justify-between text-sm py-1">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            {hasUnavailable && <p className="text-sm text-[var(--aw-danger)] mb-3">Remove unavailable items before checkout.</p>}
            {hasUnavailable ? (
              <button type="button" className="aw-btn w-full mt-3" disabled>Proceed to checkout</button>
            ) : (
              <Magnetic className="mt-3 block w-full"><Link href="/checkout" className="aw-btn w-full" onClick={closeCart}>Proceed to checkout</Link></Magnetic>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { api } from "@/lib/api"
import type { StoreInfo } from "@/lib/store"
import CartDrawer from "@/components/CartDrawer"

type Toast = { id: number; text: string; tone: "ok" | "error" }
type Fly = { id: number; src?: string; x: number; y: number; tx: number; ty: number }

type CommerceContextValue = {
  store: StoreInfo
  cartCount: number
  wishCount: number
  cartTick: number
  cartOpen: boolean
  wishPulse: boolean
  cartPulse: boolean
  refreshCart: () => Promise<void>
  openCart: () => void
  closeCart: () => void
  celebrateCart: (origin?: HTMLElement | null, image?: string) => void
  celebrateWish: (added: boolean) => void
  showToast: (text: string, tone?: "ok" | "error") => void
}

const CommerceContext = createContext<CommerceContextValue | null>(null)

export function useCommerce() {
  const value = useContext(CommerceContext)
  if (!value) throw new Error("CommerceProvider missing")
  return value
}

export default function CommerceProvider({ store, children }: { store: StoreInfo; children: React.ReactNode }) {
  const [cartCount, setCartCount] = useState(0)
  const [wishCount, setWishCount] = useState(0)
  const [cartTick, setCartTick] = useState(0)
  const [cartOpen, setCartOpen] = useState(false)
  const [wishPulse, setWishPulse] = useState(false)
  const [cartPulse, setCartPulse] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [flies, setFlies] = useState<Fly[]>([])

  const showToast = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current, { id, text, tone }])
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 2400)
  }, [])

  const refreshCart = useCallback(async () => {
    try {
      const res = await api("/cart")
      const count = (res.data?.items || []).reduce((sum: number, item: any) => sum + Number(item.quantity || 0), 0)
      setCartCount(count)
      setCartTick((value) => value + 1)
    } catch {
      setCartCount(0)
    }
  }, [])

  const refreshWish = useCallback(async () => {
    if (!localStorage.getItem("aw_customer_token")) {
      setWishCount(0)
      return
    }
    try {
      const res = await api("/wishlist")
      setWishCount((res.data || []).length)
    } catch {
      setWishCount(0)
    }
  }, [])

  const openCart = useCallback(() => setCartOpen(true), [])
  const closeCart = useCallback(() => setCartOpen(false), [])

  useEffect(() => {
    refreshCart()
    refreshWish()
    const refresh = () => refreshWish()
    window.addEventListener("aw-auth", refresh)
    return () => window.removeEventListener("aw-auth", refresh)
  }, [refreshCart, refreshWish])

  const celebrateCart = useCallback((origin?: HTMLElement | null, image?: string) => {
    const target = document.querySelector("[data-cart-target]") as HTMLElement | null
    if (origin && target) {
      const from = origin.getBoundingClientRect()
      const to = target.getBoundingClientRect()
      const id = Date.now()
      setFlies((current) => [...current, {
        id,
        src: image,
        x: from.left + from.width / 2,
        y: from.top + from.height / 2,
        tx: to.left + to.width / 2,
        ty: to.top + to.height / 2,
      }])
      window.setTimeout(() => setFlies((current) => current.filter((item) => item.id !== id)), 800)
    }
    setCartPulse(true)
    window.setTimeout(() => setCartPulse(false), 700)
    refreshCart()
    showToast("Added to cart")
    window.setTimeout(() => setCartOpen(true), 120)
  }, [refreshCart, showToast])

  const celebrateWish = useCallback((added: boolean) => {
    setWishPulse(true)
    window.setTimeout(() => setWishPulse(false), 700)
    showToast(added ? "Saved to wishlist" : "Removed from wishlist")
    refreshWish()
  }, [refreshWish, showToast])

  const value = useMemo(() => ({
    store, cartCount, wishCount, cartTick, cartOpen, wishPulse, cartPulse, refreshCart, openCart, closeCart, celebrateCart, celebrateWish, showToast,
  }), [store, cartCount, wishCount, cartTick, cartOpen, wishPulse, cartPulse, refreshCart, openCart, closeCart, celebrateCart, celebrateWish, showToast])

  return (
    <CommerceContext.Provider value={value}>
      {children}
      <CartDrawer />
      <div className="aw-toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`aw-toast ${toast.tone === "error" ? "aw-toast-error" : ""}`}>{toast.text}</div>
        ))}
      </div>
      {flies.map((fly) => (
        <span
          key={fly.id}
          className="aw-fly"
          style={{
            left: fly.x,
            top: fly.y,
            ["--aw-fly-x" as string]: `${fly.tx - fly.x}px`,
            ["--aw-fly-y" as string]: `${fly.ty - fly.y}px`,
          }}
        >
          {fly.src ? <img src={fly.src} alt="" /> : null}
        </span>
      ))}
    </CommerceContext.Provider>
  )
}

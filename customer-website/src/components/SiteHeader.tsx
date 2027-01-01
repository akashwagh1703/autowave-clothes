"use client"

import Link from "next/link"
import { ChevronDown, Menu, Search, ShoppingBag, X } from "lucide-react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import AccountMenu from "./AccountMenu"
import CustomerNotifications from "./CustomerNotifications"
import HeaderLocation from "./HeaderLocation"
import SearchBox from "./SearchBox"
import { LiquidHeart } from "./motion"
import { useCommerce } from "./CommerceProvider"
import { redirectToLogin } from "@/lib/auth"
import { shippingText } from "@/lib/shipping"

const NAV = [
  { href: "/women", label: "Women", audience: "women" },
  { href: "/girls", label: "Girls", audience: "girls" },
  { href: "/kids", label: "Kids", audience: "kids" },
  { href: "/new", label: "New" },
  { href: "/bestsellers", label: "Best Sellers" },
  { href: "/collections/cotton", label: "Cotton" },
]

export default function SiteHeader({ categories = [] }: { categories?: any[] }) {
  const [open, setOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const router = useRouter()
  const { store, cartCount, wishCount, cartPulse, wishPulse, openCart } = useCommerce()
  const messages = [...new Set([store.announcement, "Nightwear for women, girls and kids.", shippingText(store), "Comfort Starts at Home."].filter(Boolean))]

  useEffect(() => {
    const timer = setInterval(() => setIndex((value) => (value + 1) % messages.length), 4200)
    return () => clearInterval(timer)
  }, [messages.length])

  const childrenFor = (audience?: string) =>
    categories.find((category) => category.audience === audience)?.children || []

  return (
    <header className="aw-header">
      <div className="aw-announce">
        <p>{messages[index]}</p>
      </div>
      <div className="aw-header-bar">
        <div className="aw-header-left">
          <button className="aw-header-icon lg:hidden" aria-label="Open menu" onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
          <button className="aw-header-icon lg:hidden" aria-label="Search" onClick={() => setSearchOpen(!searchOpen)}><Search size={20} /></button>
          <Link href="/" className="aw-header-logo" aria-label="AutoWave Clothes">
            <img className="aw-logo-full" src="/logo.png" alt="AutoWave Clothes" width={156} height={78} />
            <img className="aw-logo-mark" src="/mark.png" alt="" width={112} height={34} />
          </Link>
        </div>
        <nav className="aw-header-nav">
          {NAV.map((item) => (
            <div
              key={item.href}
              className="relative"
              onMouseEnter={() => setMenu(item.audience || null)}
              onMouseLeave={() => setMenu(null)}
            >
              <Link href={item.href} className="aw-header-link">
                {item.label}
                {item.audience && <ChevronDown size={13} />}
              </Link>
              {item.audience && menu === item.audience && (
                <div className="aw-header-drop">
                  <Link href={item.href}>Shop all {item.label}</Link>
                  {childrenFor(item.audience).map((child: any) => (
                    <Link key={child.id} href={`${item.href}?category=${child.slug}`}>{child.name}</Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="aw-header-right" suppressHydrationWarning>
          <div className="hidden lg:block"><SearchBox compact expand /></div>
          <div className="hidden md:contents"><HeaderLocation /></div>
          <Link
            href="/wishlist"
            aria-label="Wishlist"
            data-wish-target
            className={`aw-header-icon relative ${wishPulse ? "aw-icon-pulse text-[var(--aw-navy)]" : ""}`}
            onClick={(event) => {
              if (!localStorage.getItem("aw_customer_token")) {
                event.preventDefault()
                redirectToLogin(router, "Please login to view your wishlist.")
              }
            }}
          >
            <LiquidHeart size={21} filled={wishPulse} />
            {wishCount > 0 && <span className="aw-badge">{wishCount}</span>}
          </Link>
          <button type="button" aria-label="Cart" data-cart-target className={`aw-header-icon relative ${cartPulse ? "aw-icon-pulse text-[var(--aw-navy)]" : ""}`} onClick={openCart}>
            <ShoppingBag size={21} />
            {cartCount > 0 && <span className={`aw-badge ${cartPulse ? "aw-badge-pop" : ""}`}>{cartCount}</span>}
          </button>
          <CustomerNotifications />
          <AccountMenu />
        </div>
      </div>
      <div className="aw-header-location-row md:hidden"><HeaderLocation /></div>
      {searchOpen && (
        <div className="aw-origin-panel lg:hidden px-3 py-2 border-b border-[var(--aw-line)]"><SearchBox compact /></div>
      )}
      {open && (
        <nav className="aw-origin-panel lg:hidden border-b border-[var(--aw-line)] px-4 py-2 space-y-1 text-sm bg-white">
          {NAV.map((item) => <Link key={item.href} href={item.href} className="block py-1.5" onClick={() => setOpen(false)}>{item.label === "New" ? "New Arrivals" : item.label}</Link>)}
        </nav>
      )}
    </header>
  )
}

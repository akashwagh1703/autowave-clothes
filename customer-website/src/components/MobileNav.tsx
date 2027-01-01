"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { Heart, Home, LayoutGrid, ShoppingBag, User } from "lucide-react"
import { useCommerce } from "./CommerceProvider"
import { redirectToLogin } from "@/lib/auth"

export default function MobileNav() {
  const pathname = usePathname()
  const router = useRouter()
  const { cartCount, wishCount, cartOpen, openCart } = useCommerce()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setReady(true)
  }, [])
  const items = [
    ["/", "Home", Home],
    ["/categories", "Categories", LayoutGrid],
    ["cart", "Cart", ShoppingBag],
    ["/wishlist", "Wishlist", Heart],
    ["/account", "Account", User],
  ] as const

  return (
    <nav className="aw-mobile-nav lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--aw-line)] bg-white/95 backdrop-blur" aria-label="Mobile">
      <ul className="grid grid-cols-5">
        {items.map(([href, label, Icon]) => {
          const active = href === "cart" ? cartOpen : pathname === href
          if (href === "cart") {
            return (
              <li key={label}>
                <button type="button" onClick={openCart} className={`relative flex w-full flex-col items-center justify-center gap-1 py-2 text-xs ${active ? "text-[var(--aw-navy)]" : "text-[var(--aw-ink)]"}`}>
                  <Icon size={20} aria-hidden="true" />
                  {label}
                  {ready && cartCount > 0 && <span className="aw-badge">{cartCount}</span>}
                </button>
              </li>
            )
          }
          return (
            <li key={href}>
              <Link
                href={href}
                className={`relative flex flex-col items-center justify-center gap-1 py-2 text-xs ${active ? "text-[var(--aw-navy)]" : "text-[var(--aw-ink)]"}`}
                onClick={(event) => {
                  if (href === "/wishlist" && !localStorage.getItem("aw_customer_token")) {
                    event.preventDefault()
                    redirectToLogin(router, "Please login to view your wishlist.")
                  }
                }}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
                {ready && href === "/wishlist" && wishCount > 0 && <span className="aw-badge">{wishCount}</span>}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

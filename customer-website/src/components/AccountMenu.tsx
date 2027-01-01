"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Package, User } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { api, getToken } from "@/lib/api"
import { signOutCustomer } from "@/lib/firebase"
import { formatIndianMobile } from "@/lib/phone"

type Customer = { name: string; mobile: string | null }

export default function AccountMenu() {
  const router = useRouter()
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [customer, setCustomer] = useState<Customer | null>(null)

  async function load() {
    if (!getToken()) {
      setCustomer(null)
      return
    }
    try {
      const res = await api("/auth/me")
      setCustomer(res.data?.user || null)
    } catch {
      setCustomer(null)
    }
  }

  useEffect(() => {
    setReady(true)
    load()
    const refresh = () => load()
    window.addEventListener("aw-auth", refresh)
    return () => window.removeEventListener("aw-auth", refresh)
  }, [])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener("mousedown", close)
    return () => window.removeEventListener("mousedown", close)
  }, [open])

  if (!ready || !customer) {
    return (
      <Link href="/account" aria-label="Account" className="aw-header-icon">
        <User size={21} />
      </Link>
    )
  }

  return (
    <div className="relative" ref={box}>
      <button type="button" aria-label="Account" aria-expanded={open} className="aw-header-icon" onClick={() => { setOpen(!open); load() }}>
        <User size={21} />
      </button>
      {open && (
        <div className="aw-account-drop aw-origin-menu is-end">
          <p className="aw-account-drop-name">{customer.name}</p>
          <p className="aw-account-drop-mobile">{customer.mobile ? formatIndianMobile(customer.mobile) : "Mobile not verified"}</p>
          <Link href="/account" onClick={() => setOpen(false)}><User size={15} /> My account</Link>
          <Link href="/account/orders" onClick={() => setOpen(false)}><Package size={15} /> My orders</Link>
          <button
            type="button"
            onClick={async () => {
              try { await api("/auth/logout", { method: "POST" }) } catch {}
              await signOutCustomer()
              localStorage.removeItem("aw_customer_token")
              window.dispatchEvent(new Event("aw-auth"))
              setOpen(false)
              router.push("/account")
            }}
          >
            Logout
          </button>
        </div>
      )}
    </div>
  )
}

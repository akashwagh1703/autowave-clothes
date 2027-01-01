"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { LogOut, MapPin, Pencil, Star, User, X } from "lucide-react"
import { api } from "@/lib/api"
import { signOutCustomer } from "@/lib/firebase"
import PageHeader from "@/components/PageHeader"
import CustomerLogin from "@/components/CustomerLogin"
import AddressForm, { emptyAddress, type AddressFormValue } from "@/components/AddressForm"
import { OrderSkeletons, ProgressButton } from "@/components/motion"
import { isPersonName, personNameInput } from "@/lib/validators"
import { formatIndianMobile } from "@/lib/phone"

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="aw-page"><OrderSkeletons /></div>}>
      <AccountInner />
    </Suspense>
  )
}

function AccountInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [message, setMessage] = useState("")
  const [loggedIn, setLoggedIn] = useState(false)
  const [needsMobile, setNeedsMobile] = useState(false)
  const [booting, setBooting] = useState(true)
  const [flash, setFlash] = useState("")
  const [name, setName] = useState("")
  const [draftName, setDraftName] = useState("")
  const [editingName, setEditingName] = useState(false)
  const [profileMobile, setProfileMobile] = useState("")
  const [addresses, setAddresses] = useState<any[]>([])
  const [editing, setEditing] = useState<AddressFormValue | null>(null)
  const [adding, setAdding] = useState(false)

  async function loadAccount() {
    const [me, addressRes] = await Promise.all([api("/auth/me"), api("/addresses")])
    const nextName = me.data?.user?.name || ""
    const nextMobile = me.data?.user?.mobile || ""
    setName(nextName)
    setDraftName(nextName)
    setProfileMobile(nextMobile)
    setAddresses(addressRes.data || [])
    setLoggedIn(true)
    setNeedsMobile(Boolean(me.data?.user?.needs_mobile))
    window.dispatchEvent(new Event("aw-auth"))
  }

  useEffect(() => {
    const stored = sessionStorage.getItem("aw_flash")
    const reason = searchParams.get("reason")
    if (stored) {
      setFlash(stored)
    } else if (reason === "wishlist") {
      setFlash((current) => current || "Please login to use your wishlist.")
    }
  }, [searchParams])

  useEffect(() => {
    if (localStorage.getItem("aw_customer_token")) {
      loadAccount().catch(() => setLoggedIn(false)).finally(() => setBooting(false))
    } else {
      setBooting(false)
    }
  }, [])

  async function afterLogin() {
    sessionStorage.removeItem("aw_flash")
    const next = sessionStorage.getItem("aw_after_login")
    sessionStorage.removeItem("aw_after_login")
    await loadAccount()
    const me = await api("/auth/me")
    setMessage("Logged in")
    setFlash("")
    if (next && !me.data?.user?.needs_mobile) router.push(next)
  }

  async function logout() {
    try { await api("/auth/logout", { method: "POST" }) } catch {}
    await signOutCustomer()
    localStorage.removeItem("aw_customer_token")
    window.dispatchEvent(new Event("aw-auth"))
    setLoggedIn(false)
    setNeedsMobile(false)
    setAddresses([])
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault()
    if (!isPersonName(draftName)) {
      setMessage("Enter your name using letters only.")
      return
    }
    try {
      const res = await api("/account/profile", { method: "PUT", body: JSON.stringify({ name: draftName.trim() }) })
      setName(res.data.user.name)
      setDraftName(res.data.user.name)
      setEditingName(false)
      setMessage("Profile saved")
      window.dispatchEvent(new Event("aw-auth"))
    } catch (err: any) {
      setMessage(err.message || "Unable to save profile")
    }
  }

  async function saveAddress(value: AddressFormValue) {
    const body = JSON.stringify({
      ...value,
      alternate_mobile: value.alternate_mobile || null,
    })
    try {
      if (value.id) {
        await api(`/addresses/${value.id}`, { method: "PUT", body })
      } else {
        await api("/addresses", { method: "POST", body })
      }
      setAdding(false)
      setEditing(null)
      await loadAccount()
      window.dispatchEvent(new Event("aw-address"))
      setMessage("Address saved")
    } catch (err: any) {
      setMessage(err.message || "Unable to save address")
    }
  }

  if (booting) return <div className="aw-page"><OrderSkeletons /></div>

  const defaultAddress = addresses.find((row) => row.is_default) || addresses[0]

  return (
    <div className="aw-page max-w-3xl">
      <PageHeader kicker="Your account" title={loggedIn ? "My account" : "Login"} subtitle={loggedIn ? "Your name, mobile number and saved delivery addresses." : "Login with Google, email or mobile OTP to manage your profile and addresses."} />

      {flash && !loggedIn && (
        <p className="aw-flash aw-fade-up" role="status">{flash}</p>
      )}

      {!loggedIn && (
        <section className="aw-panel p-5 sm:p-6 max-w-md mx-auto aw-fade-up">
          <img src="/logo.png" alt="AutoWave Clothes" width={148} height={74} className="mx-auto mb-4 h-16 w-auto" />
          <h2 className="text-lg text-[var(--aw-ink)] mb-4">Login or register</h2>
          <CustomerLogin onLoggedIn={afterLogin} />
        </section>
      )}

      {loggedIn && needsMobile && (
        <section className="aw-panel p-5 sm:p-6 max-w-md mx-auto mb-5 aw-fade-up">
          <h2 className="text-lg text-[var(--aw-ink)] mb-3">Verify your mobile number</h2>
          <CustomerLogin mode="mobile" onLoggedIn={async () => { await loadAccount(); setMessage("Mobile number verified") }} />
        </section>
      )}

      {loggedIn && (
        <div className="flex justify-end gap-2 mb-5">
          <a className="aw-btn-ghost" href="/account/orders">My orders</a>
          <button className="aw-btn-ghost" onClick={logout}><LogOut size={16} /> Logout</button>
        </div>
      )}
      {message && <p className={`aw-alert mb-4 ${/unable|invalid|letters|valid/i.test(message) ? "is-error" : "is-ok"}`} role="status">{message}</p>}

      {loggedIn && (
        <section className="aw-panel aw-profile-card p-5 mb-5 aw-fade-up">
          <h2 className="text-lg flex items-center gap-2 mb-4"><User size={18} /> Profile</h2>
          <div className="aw-profile-identity">
            <span className="aw-profile-avatar" aria-hidden="true">{(name || "A").slice(0, 1).toUpperCase()}</span>
            <div className="aw-profile-copy">
              {editingName ? (
                <form onSubmit={saveName} className="aw-profile-edit">
                  <input className="aw-input" value={draftName} onChange={(e) => setDraftName(personNameInput(e.target.value))} placeholder="Your name" autoFocus />
                  <ProgressButton className="aw-btn">Save</ProgressButton>
                  <button type="button" className="aw-icon-btn" aria-label="Cancel name edit" onClick={() => { setDraftName(name); setEditingName(false) }}><X size={15} /></button>
                </form>
              ) : (
                <p className="aw-profile-value">
                  <span>{name || "Add your name"}</span>
                  <button type="button" className="aw-icon-btn" aria-label="Edit name" onClick={() => { setDraftName(name); setEditingName(true) }}><Pencil size={14} /></button>
                </p>
              )}
              <p className="aw-profile-mobile">{profileMobile ? formatIndianMobile(profileMobile) : "Mobile number not verified yet"}</p>
              <p className="aw-profile-note">{profileMobile ? "Verified mobile number. This cannot be changed." : "Verify a mobile number before checkout."}</p>
            </div>
          </div>
        </section>
      )}

      {loggedIn && (
        <section className="aw-panel p-5 aw-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-lg flex items-center gap-2"><MapPin size={18} /> Addresses</h2>
            <button type="button" className="aw-btn-secondary" onClick={() => { setAdding(true); setEditing(null) }}>Add address</button>
          </div>
          {defaultAddress && (
            <p className="text-sm text-[var(--aw-muted)] mb-3">Default delivery location: {defaultAddress.city} {defaultAddress.pincode}</p>
          )}
          {addresses.length === 0 && !adding && <p className="text-sm text-[var(--aw-muted)]">No saved address yet. Add a home, office or other address.</p>}
          <div className="space-y-3">
            {addresses.map((address) => (
              <article key={address.id} className={`aw-address-saved ${address.is_default ? "is-default" : ""}`}>
                <button
                  type="button"
                  className="aw-address-remove"
                  aria-label={`Remove ${address.label} address`}
                  onClick={async () => {
                    try {
                      await api(`/addresses/${address.id}`, { method: "DELETE" })
                      await loadAccount()
                      window.dispatchEvent(new Event("aw-address"))
                      setMessage("Address removed")
                    } catch (err: any) {
                      setMessage(err.message || "Unable to save address")
                    }
                  }}
                >
                  <X size={14} />
                </button>
                <div>
                  <p className="font-semibold text-sm">{address.label}{address.is_default ? " · Default" : ""}</p>
                  <p className="text-sm">{address.recipient_name} · {formatIndianMobile(address.mobile)}</p>
                  {address.alternate_mobile && <p className="text-sm text-[var(--aw-muted)]">Alternate {formatIndianMobile(address.alternate_mobile)}</p>}
                  <p className="text-sm text-[var(--aw-muted)]">{[address.line1, address.line2, address.landmark, `${address.city}, ${address.state} ${address.pincode}`, address.country].filter(Boolean).join(", ")}</p>
                </div>
                <div className="aw-address-actions">
                  {!address.is_default && (
                    <button type="button" className="aw-icon-btn" aria-label={`Set ${address.label} as default`} onClick={async () => {
                      try {
                        await api(`/addresses/${address.id}/default`, { method: "POST" })
                        await loadAccount()
                        window.dispatchEvent(new Event("aw-address"))
                      } catch (err: any) {
                        setMessage(err.message || "Unable to save address")
                      }
                    }}><Star size={15} /></button>
                  )}
                  <button type="button" className="aw-icon-btn" aria-label={`Edit ${address.label} address`} onClick={() => { setEditing({ ...emptyAddress(), ...address, line2: address.line2 || "", landmark: address.landmark || "", country: address.country || "India", alternate_mobile: address.alternate_mobile || "" }); setAdding(false) }}><Pencil size={15} /></button>
                </div>
              </article>
            ))}
          </div>
          {(adding || editing) && (
            <div className="mt-4">
              <AddressForm
                key={editing?.id ?? "new"}
                value={editing || { ...emptyAddress(profileMobile, name), is_default: addresses.length === 0 }}
                onSubmit={saveAddress}
                onCancel={() => { setAdding(false); setEditing(null) }}
              />
            </div>
          )}
        </section>
      )}
    </div>
  )
}

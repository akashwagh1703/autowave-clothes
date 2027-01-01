"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Banknote, CheckCircle2, CreditCard, MapPin, ShoppingBag, Smartphone, Ticket } from "lucide-react"
import { api } from "@/lib/api"
import EmptyState from "@/components/EmptyState"
import PageHeader from "@/components/PageHeader"
import ProcessSteps from "@/components/ProcessSteps"
import { addressInput, couponInput, isIndianMobile, isIndianPincode, isPersonName, isPlaceName, normalizeIndianMobile, personNameInput, pinInput, placeNameInput, requiredText } from "@/lib/validators"
import { lookupPincode } from "@/lib/pincode"
import { useCommerce } from "@/components/CommerceProvider"
import CustomerLogin from "@/components/CustomerLogin"
import MobileField from "@/components/MobileField"
import { CheckoutSkeleton, Magnetic, ProgressButton } from "@/components/motion"

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if ((window as any).Razorpay) {
      resolve()
      return
    }
    const script = document.createElement("script")
    script.src = "https://checkout.razorpay.com/v1/checkout.js"
    script.onload = () => resolve()
    script.onerror = () => reject(new Error("Unable to load Razorpay."))
    document.body.appendChild(script)
  })
}

const FIELDS = [
  ["recipient_name", "Recipient name"],
  ["mobile", "Mobile"],
  ["pincode", "PIN code"],
  ["line1", "Address"],
  ["city", "City"],
  ["state", "State"],
] as const

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutSkeleton />}>
      <CheckoutForm />
    </Suspense>
  )
}

function CheckoutForm() {
  const params = useSearchParams()
  const resumeId = params.get("order")
  const [form, setForm] = useState({
    recipient_name: "", mobile: "", line1: "", city: "", state: "", pincode: "",
  })
  const [coupon, setCoupon] = useState("")
  const [appliedCoupon, setAppliedCoupon] = useState("")
  const [quote, setQuote] = useState<any>(null)
  const [message, setMessage] = useState("")
  const [couponError, setCouponError] = useState("")
  const [loading, setLoading] = useState(false)
  const [quoting, setQuoting] = useState(true)
  const [orderNumber, setOrderNumber] = useState("")
  const [loggedIn, setLoggedIn] = useState(false)
  const [needsMobile, setNeedsMobile] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [couponBusy, setCouponBusy] = useState(false)
  const [savedAddressId, setSavedAddressId] = useState<number | null>(null)
  const [savedAddress, setSavedAddress] = useState<any>(null)
  const [pinNote, setPinNote] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [pendingOrder, setPendingOrder] = useState<any>(null)
  const [resuming, setResuming] = useState(Boolean(resumeId))
  const { cartTick, showToast } = useCommerce()

  async function loadQuote(code = appliedCoupon) {
    setQuoting(true)
    try {
      const res = await api("/checkout/quote", { method: "POST", body: JSON.stringify({ coupon_code: code || null }) })
      setQuote(res.data)
      setPaymentMethod((current) => {
        const methods = res.data.payment_methods || []
        return methods.some((method: any) => method.id === current) ? current : (methods[0]?.id || "")
      })
      setMessage("")
      setCouponError("")
    } catch (err: any) {
      if (code) {
        setCouponError(err.message)
        setAppliedCoupon("")
      } else {
        setMessage(err.message)
      }
    } finally {
      setQuoting(false)
    }
  }

  useEffect(() => {
    const signedIn = Boolean(localStorage.getItem("aw_customer_token"))
    setLoggedIn(signedIn)
    if (!signedIn) return
    Promise.all([api("/addresses"), api("/auth/me")]).then(([addressRes, me]) => {
      const rows = addressRes.data || []
      const current = rows.find((row: any) => row.is_default) || rows[0]
      const profileName = me.data?.user?.name || ""
      const profileMobile = me.data?.user?.mobile || ""
      setNeedsMobile(Boolean(me.data?.user?.needs_mobile))
      if (!current) {
        setForm((form) => ({
          ...form,
          recipient_name: form.recipient_name || profileName,
          mobile: form.mobile || profileMobile,
        }))
        return
      }
      setSavedAddressId(current.id)
      setSavedAddress(current)
      setForm({
        recipient_name: current.recipient_name || profileName,
        mobile: current.mobile || profileMobile,
        line1: current.line1 || "",
        city: current.city || "",
        state: current.state || "",
        pincode: current.pincode || "",
      })
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    loadQuote(appliedCoupon)
  }, [cartTick, appliedCoupon])

  useEffect(() => {
    if (!resumeId || !localStorage.getItem("aw_customer_token")) {
      setResuming(false)
      return
    }
    api(`/orders/${resumeId}`).then((res) => {
      if (res.data?.can_pay) setPendingOrder(res.data)
    }).catch((err: any) => setMessage(err.message || "Unable to open this payment.")).finally(() => setResuming(false))
  }, [resumeId])

  function addressFieldError(key: string, value: string) {
    if (key === "recipient_name" && !isPersonName(value)) return "Enter the recipient name using letters only."
    if (key === "mobile" && !isIndianMobile(value)) return "Enter a valid 10-digit Indian mobile number."
    if (key === "line1" && !requiredText(value, 5)) return "Enter a complete delivery address of at least 5 characters."
    if (key === "line1" && value.trim().length > 180) return "Keep the address within 180 characters."
    if (key === "city" && !isPlaceName(value)) return "Enter the city using letters only."
    if (key === "state" && !isPlaceName(value)) return "Enter the state using letters only."
    if (key === "pincode" && !isIndianPincode(value)) return "Enter a valid 6-digit Indian PIN code."
    return ""
  }

  function validateAddress() {
    const next: Record<string, string> = {}
    FIELDS.forEach(([key]) => {
      const error = addressFieldError(key, form[key])
      if (error) next[key] = error
    })
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  async function afterLogin() {
    setLoggedIn(true)
    window.dispatchEvent(new Event("aw-auth"))
    try {
      const [addressRes, me] = await Promise.all([api("/addresses"), api("/auth/me")])
      const current = (addressRes.data || []).find((row: any) => row.is_default) || addressRes.data?.[0]
      const profileName = me.data?.user?.name || ""
      const profileMobile = me.data?.user?.mobile || ""
      setNeedsMobile(Boolean(me.data?.user?.needs_mobile))
      if (current) {
        setSavedAddressId(current.id)
        setSavedAddress(current)
        setForm({
          recipient_name: current.recipient_name || profileName,
          mobile: current.mobile || profileMobile,
          line1: current.line1 || "",
          city: current.city || "",
          state: current.state || "",
          pincode: current.pincode || "",
        })
      } else {
        setForm((form) => ({
          ...form,
          recipient_name: form.recipient_name || profileName,
          mobile: form.mobile || profileMobile,
        }))
      }
    } catch {
      setNeedsMobile(true)
    }
    await loadQuote()
  }

  async function applyCoupon() {
    if (!coupon.trim()) {
      setCouponError("Enter a coupon code.")
      return
    }
    setAppliedCoupon(coupon.trim())
    setCouponBusy(true)
    try {
      await loadQuote(coupon.trim())
    } finally {
      setCouponBusy(false)
    }
  }

  async function place(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      if (!localStorage.getItem("aw_customer_token")) {
        setMessage("Please login from Account before checkout.")
        setLoading(false)
        return
      }
      if (needsMobile) {
        setMessage("Verify your Indian mobile number before placing the order.")
        setLoading(false)
        return
      }
      if (!validateAddress()) {
        setMessage("Please correct the highlighted address fields.")
        showToast("Please correct the highlighted address fields.", "error")
        setLoading(false)
        return
      }
      const payload = {
        ...form,
        mobile: normalizeIndianMobile(form.mobile),
        country: savedAddress?.country || "India",
        label: savedAddress?.label || "Home",
        line2: savedAddress?.line2 || "",
        landmark: savedAddress?.landmark || "",
        alternate_mobile: savedAddress?.alternate_mobile || null,
        is_default: savedAddress?.is_default ?? true,
      }
      const address = savedAddressId
        ? await api(`/addresses/${savedAddressId}`, { method: "PUT", body: JSON.stringify(payload) })
        : await api("/addresses", { method: "POST", body: JSON.stringify(payload) })
      window.dispatchEvent(new Event("aw-address"))
      if (!paymentMethod) {
        setMessage("Choose a payment method.")
        showToast("Choose a payment method.", "error")
        setLoading(false)
        return
      }
      const order = await api("/checkout/place", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ address_id: address.data.id, coupon_code: appliedCoupon, payment_method: paymentMethod }),
      })
      if (!order.data.payment) {
        setPendingOrder(order.data.order)
        setMessage(order.data.payment_error || "Payment could not be started. You can try again.")
        return
      }
      try {
        await completePayment(order.data.order, order.data.payment)
      } catch (err: any) {
        if (order.data.order?.status === "pending_payment") setPendingOrder(order.data.order)
        setMessage(err.message || "Payment could not be completed. You can try again.")
      }
    } catch (err: any) {
      setMessage(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function completePayment(order: any, payment: any) {
    if (payment.provider === "cod" || payment.method === "cod") {
      setOrderNumber(order.order_number)
      setPendingOrder(null)
      return
    }
    if (payment.provider === "sandbox") {
      const paid = await api(`/orders/${order.id}/pay/verify`, {
        method: "POST",
        body: JSON.stringify({ sandbox_order_id: payment.sandbox_order_id }),
      })
      setOrderNumber(paid.data.order_number)
      return
    }
    if (payment.provider === "phonepe" && payment.redirect_url) {
      window.location.href = payment.redirect_url
      return
    }
    if (payment.provider === "razorpay") {
      await openRazorpay(order, payment)
      return
    }
    throw new Error("This payment method could not be started.")
  }

  async function openRazorpay(order: any, payment: any) {
    await loadRazorpay()
    const RazorpayCheckout = (window as any).Razorpay
    if (!RazorpayCheckout) throw new Error("Unable to open Razorpay checkout.")
    await new Promise<void>((resolve, reject) => {
      const checkout = new RazorpayCheckout({
        key: payment.key_id,
        amount: payment.amount_paise,
        currency: payment.currency || "INR",
        name: payment.name || "AutoWave Clothes",
        description: `Order ${payment.order_number}`,
        order_id: payment.razorpay_order_id,
        handler: async (response: any) => {
          try {
            const paid = await api(`/orders/${order.id}/pay/verify`, { method: "POST", body: JSON.stringify(response) })
            setOrderNumber(paid.data.order_number)
            resolve()
          } catch (err) {
            reject(err)
          }
        },
        modal: {
          ondismiss: () => {
            setPendingOrder(order)
            setMessage("Payment was not completed. You can try again.")
            resolve()
          },
        },
      })
      checkout.open()
    })
  }

  async function retryPayment() {
    if (!pendingOrder) return
    setLoading(true)
    try {
      const restarted = await api(`/orders/${pendingOrder.id}/pay/retry`, { method: "POST" })
      await completePayment(pendingOrder, restarted.data)
    } catch (err: any) {
      setMessage(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (orderNumber) {
    return (
      <div className="aw-page">
        <ProcessSteps current={3} />
        <div className="aw-empty aw-fade-up">
          <span className="aw-empty-icon"><CheckCircle2 size={26} /></span>
          <h2>Order confirmed</h2>
          <p>Order {orderNumber} is confirmed. You can track it from Account and open the invoice there.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/account/orders" className="aw-btn">View orders</Link>
          </div>
        </div>
      </div>
    )
  }

  if (pendingOrder) {
    return (
      <div className="aw-page">
        <ProcessSteps current={2} />
        <div className="aw-empty aw-fade-up">
          <span className="aw-empty-icon"><CreditCard size={26} /></span>
          <h2>Payment pending</h2>
          <p>Order {pendingOrder.order_number} is saved. Complete payment to confirm it.</p>
          {message && <p className="aw-alert is-error mt-3" role="alert">{message}</p>}
          <ProgressButton className="aw-btn mt-5" busy={loading} onClick={retryPayment}>{loading ? "Opening payment..." : "Pay now"}</ProgressButton>
          <Link href="/account/orders" className="aw-btn-secondary mt-3">View orders</Link>
        </div>
      </div>
    )
  }

  if (resuming || (quoting && !quote)) return <CheckoutSkeleton />

  if (!quote) {
    return (
      <div className="aw-page">
        <ProcessSteps current={2} />
        <EmptyState icon={ShoppingBag} title={message || "Checkout is unavailable"} body="Add nightwear to your cart, then return here to place the order." href="/cart" action="View cart" />
      </div>
    )
  }

  return (
    <div className="aw-page">
      <ProcessSteps current={2} />
      <img src="/logo.png" alt="AutoWave Clothes" width={148} height={74} className="mx-auto mb-3 h-16 w-auto" />
      <PageHeader kicker="Secure checkout" title="Checkout" subtitle="The full payable amount, including shipping and tax, is shown before you confirm the order." />

      {!loggedIn && (
        <section className="aw-panel p-4 mb-5">
          <h2 className="text-base mb-2">Login to checkout</h2>
          <CustomerLogin onLoggedIn={afterLogin} />
        </section>
      )}

      {loggedIn && needsMobile && (
        <section className="aw-panel p-4 mb-5">
          <h2 className="text-base mb-2">Verify your mobile number</h2>
          <CustomerLogin mode="mobile" onLoggedIn={afterLogin} />
        </section>
      )}

      <form onSubmit={place} className="grid lg:grid-cols-[1.15fr_0.85fr] gap-6 items-start">
        <section className="aw-panel aw-address-card p-5 aw-fade-up">
          <div className="aw-address-head">
            <h2 className="text-lg flex items-center gap-2"><MapPin size={18} /> Delivery address</h2>
            <p>Enter the PIN code first. City and state are filled from the PIN code when they are found. Invalid characters are removed as you type.</p>
            {pinNote && <p className="text-sm text-[var(--aw-muted)] mt-2">{pinNote}</p>}
          </div>
          <div className="aw-address-grid">
            {FIELDS.map(([key, label]) => (
              <label key={key} className={`aw-address-field ${key === "line1" || key === "recipient_name" ? "is-wide" : ""}`}>
                <span>{label}</span>
                {key === "mobile" ? (
                  <MobileField
                    value={form.mobile}
                    invalid={Boolean(fieldErrors.mobile)}
                    onChange={(mobile) => {
                      setForm({ ...form, mobile })
                      setFieldErrors((current) => ({ ...current, mobile: "" }))
                    }}
                  />
                ) : (
                <input
                  className={`aw-input ${fieldErrors[key] ? "is-invalid" : ""}`}
                  inputMode={key === "pincode" ? "numeric" : "text"}
                  autoComplete={key === "recipient_name" ? "name" : key === "line1" ? "street-address" : key === "city" ? "address-level2" : key === "state" ? "address-level1" : "postal-code"}
                  maxLength={key === "pincode" ? 6 : key === "line1" ? 180 : 80}
                  placeholder={key === "pincode" ? "6-digit PIN" : label}
                  value={form[key]}
                  onChange={(e) => {
                    const raw = e.target.value
                    const next = key === "pincode" ? pinInput(raw)
                      : key === "recipient_name" ? personNameInput(raw)
                      : key === "city" || key === "state" ? placeNameInput(raw)
                      : addressInput(raw)
                    setForm({ ...form, [key]: next })
                    setFieldErrors((current) => ({ ...current, [key]: "" }))
                    if (key === "pincode" && next.length === 6) {
                      lookupPincode(next).then((place) => {
                        setForm((current) => current.pincode === next ? { ...current, city: place.city || current.city, state: place.state || current.state } : current)
                        setPinNote(`PIN ${next} is ${place.city}, ${place.state}, ${place.country}.`)
                      }).catch((err: any) => setPinNote(err.message || "Unable to look up this PIN code. Enter city and state yourself."))
                    } else if (key === "pincode") {
                      setPinNote("")
                    }
                  }}
                  onBlur={() => setFieldErrors((current) => ({ ...current, [key]: addressFieldError(key, form[key]) }))}
                />
                )}
                {fieldErrors[key] && <span className="aw-field-error" role="alert">{fieldErrors[key]}</span>}
              </label>
            ))}
          </div>
        </section>

        <aside className="space-y-4 aw-fade-up">
          <section className="aw-panel p-5">
            <h2 className="text-lg mb-3">Order summary</h2>
            {(quote?.cart?.items || []).map((item: any) => (
              <div key={item.id} className="flex items-center gap-3 text-sm py-2 border-b border-[var(--aw-line)]">
                <span className="aw-media w-12 h-14 rounded-xl overflow-hidden shrink-0">
                  {item.product.image && <img src={item.product.image} alt={item.product.name} className="h-full w-full object-cover" />}
                </span>
                <span className="flex-1 min-w-0">{item.product.name}<span className="block text-[var(--aw-muted)]">{item.size} · {item.colour} × {item.quantity}</span></span>
                <span className="font-semibold whitespace-nowrap">₹{item.line_total}</span>
              </div>
            ))}
            {quote && (
              <div className="text-sm space-y-2 mt-3">
                <p className="flex justify-between"><span>Subtotal</span><span>₹{quote.subtotal}</span></p>
                <p className="flex justify-between"><span>Discount</span><span>₹{quote.discount_amount}</span></p>
                <p className="flex justify-between"><span>Shipping</span><span>₹{quote.shipping_amount}</span></p>
                <p className="flex justify-between"><span>Tax</span><span>₹{quote.tax_amount}</span></p>
                <p className="flex justify-between font-semibold text-base pt-2"><span>Total payable</span><span>₹{quote.grand_total}</span></p>
              </div>
            )}
          </section>

          <section className="aw-panel p-5">
            <h2 className="text-lg mb-3">Payment method</h2>
            {(quote?.payment_methods || []).length === 0 && <p className="text-sm text-[var(--aw-muted)]">No payment method is available right now. Please try again later.</p>}
            <div className="grid gap-2">
              {(quote?.payment_methods || []).map((method: any) => (
                <label key={method.id} className={`aw-pay-option ${paymentMethod === method.id ? "is-active" : ""}`}>
                  <input type="radio" name="payment_method" value={method.id} checked={paymentMethod === method.id} onChange={() => setPaymentMethod(method.id)} />
                  <span className="aw-pay-icon">{method.id === "cod" ? <Banknote size={18} /> : method.id === "phonepe" ? <Smartphone size={18} /> : <CreditCard size={18} />}</span>
                  <span>
                    <b>{method.label}</b>
                    <small>{method.hint}{method.mode === "sandbox" && method.id !== "sandbox" ? " · Test mode" : ""}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="aw-panel p-5">
            <h2 className="text-lg flex items-center gap-2 mb-3"><Ticket size={18} /> Coupon</h2>
            <div className="flex gap-2">
              <input className="aw-input" maxLength={40} value={coupon} onChange={(e) => { setCoupon(couponInput(e.target.value)); setCouponError("") }} placeholder="Coupon code" />
              <ProgressButton type="button" className="aw-btn-secondary shrink-0" busy={couponBusy} onClick={applyCoupon}>{couponBusy ? "Applying" : "Apply"}</ProgressButton>
            </div>
            {couponError && <p className="aw-alert is-error mt-2" role="alert">{couponError}</p>}
          </section>

          <Magnetic className="block w-full">
            <ProgressButton disabled={loading || !quote || !loggedIn || !paymentMethod} busy={loading} className="aw-btn w-full">
              <ShoppingBag size={16} />
              {loading ? "Please wait..." : paymentMethod === "cod" ? "Place COD order" : "Pay and place order"}
            </ProgressButton>
          </Magnetic>
          {message && <p className="aw-alert is-error" role="alert">{message}</p>}
        </aside>
      </form>
    </div>
  )
}

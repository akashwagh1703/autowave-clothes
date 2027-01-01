"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { CheckCircle2, CreditCard } from "lucide-react"
import { api } from "@/lib/api"
import PageHeader from "@/components/PageHeader"
import ProcessSteps from "@/components/ProcessSteps"
import { ProgressButton } from "@/components/motion"

function CheckoutReturn() {
  const params = useSearchParams()
  const orderId = params.get("order")
  const [message, setMessage] = useState("Confirming your PhonePe payment...")
  const [orderNumber, setOrderNumber] = useState("")
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function check() {
    if (!orderId) {
      setFailed(true)
      setMessage("This payment return is missing the order.")
      return
    }
    setBusy(true)
    try {
      const status = await api(`/orders/${orderId}/payment-status`)
      if (status.data.payment_status === "paid") {
        setOrderNumber(status.data.order_number)
        setFailed(false)
        setMessage("")
        return
      }
      setFailed(true)
      setMessage("Payment is not complete yet. If money was deducted, wait a moment and check again.")
    } catch (err: any) {
      setFailed(true)
      setMessage(err.message || "Unable to confirm this payment yet.")
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    check()
  }, [orderId])

  if (orderNumber) {
    return (
      <div className="aw-page">
        <ProcessSteps current={3} />
        <div className="aw-empty aw-fade-up">
          <span className="aw-empty-icon"><CheckCircle2 size={26} /></span>
          <h2>Order confirmed</h2>
          <p>Order {orderNumber} is paid and confirmed.</p>
          <Link href="/account/orders" className="aw-btn mt-5">View orders</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="aw-page">
      <ProcessSteps current={2} />
      <PageHeader kicker="PhonePe" title="Payment status" subtitle="We check PhonePe directly before confirming the order." />
      <div className="aw-panel p-5 aw-fade-up">
        <p className="flex items-center gap-2"><CreditCard size={18} /> {message}</p>
        {failed && (
          <div className="mt-4 flex flex-wrap gap-3">
            <ProgressButton className="aw-btn" busy={busy} onClick={check}>{busy ? "Checking..." : "Check again"}</ProgressButton>
            <Link href="/account/orders" className="aw-btn-secondary">View orders</Link>
          </div>
        )}
      </div>
    </div>
  )
}

export default function CheckoutReturnPage() {
  return (
    <Suspense fallback={<div className="aw-page"><p>Confirming payment...</p></div>}>
      <CheckoutReturn />
    </Suspense>
  )
}

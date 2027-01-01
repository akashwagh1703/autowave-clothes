"use client"

import { useState } from "react"
import Link from "next/link"
import { MessageCircle, RotateCcw, Truck, X } from "lucide-react"
import { api } from "@/lib/api"
import { HoldConfirm, ProgressButton } from "@/components/motion"
import OrderTracking from "@/components/OrderTracking"

const STATUS: Record<string, string> = {
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed",
  processing: "Being prepared",
  partially_shipped: "Partly shipped",
  shipped: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
}
const RETURN_STATUS: Record<string, string> = { requested: "requested", approved: "approved", received: "received", refunded: "refunded", rejected: "not accepted" }
const money = (value: string | number) => `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: Number(value) % 1 ? 2 : 0 })}`

type Mode = "" | "help" | "cancel" | "return"

export default function OrderCard({ order, onChanged, compact = false }: { order: any; onChanged: (message: string) => void; compact?: boolean }) {
  const [mode, setMode] = useState<Mode>("")
  const [text, setText] = useState("")
  const [picked, setPicked] = useState<Record<number, number>>({})
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const returnable = order.items.filter((item: any) => item.returnable > 0)

  function open(next: Mode) {
    setMode(mode === next ? "" : next)
    setText("")
    setError("")
    setPicked({})
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault()
    const message = text.trim()
    const items = Object.entries(picked).filter(([, quantity]) => quantity > 0).map(([id, quantity]) => ({ order_item_id: Number(id), quantity }))
    if (mode === "return" && items.length === 0) return setError("Choose what you want to return.")
    if (message.length < 3) return setError(mode === "help" ? "Write your question." : "Tell us the reason.")
    setBusy(true)
    setError("")
    try {
      if (mode === "return") {
        await api(`/orders/${order.id}/returns`, { method: "POST", body: JSON.stringify({ reason: message.slice(0, 180), items }) })
      } else {
        await api("/support", { method: "POST", body: JSON.stringify({ topic: mode === "cancel" ? "cancellation" : "order_help", order_id: order.id, message }) })
      }
      setMode("")
      onChanged(mode === "return" ? "Return requested. We will update you here." : mode === "cancel" ? "Cancellation requested. We will confirm it here." : "Message sent. We will reply here.")
    } catch (err: any) {
      setError(err.message || "Unable to send. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={compact ? "mt-1" : "aw-panel p-4 sm:p-5 aw-fade-up"}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">{order.order_number}</p>
            <p className="text-sm text-[var(--aw-muted)]">{money(order.grand_total)} · {order.payment_status_label || (order.payment_status === "paid" ? "Paid" : "Not paid")}{order.payment_method_label ? ` · ${order.payment_method_label}` : ""}</p>
            {order.invoice_available && <Link href={`/account/orders/${order.id}/invoice`} className="text-sm font-semibold text-[var(--aw-navy)]">View invoice</Link>}
            {order.can_pay && <Link href={`/checkout?order=${order.id}`} className="ml-3 text-sm font-semibold text-[var(--aw-navy)]">Pay now</Link>}
          </div>
          <span className="aw-status">{STATUS[order.status] || "In progress"}</span>
        </div>
      )}

      {compact && (
        <div className="mb-3 flex flex-wrap gap-3">
          {order.invoice_available && <Link href={`/account/orders/${order.id}/invoice`} className="text-sm font-semibold text-[var(--aw-navy)]">View invoice</Link>}
          {order.can_pay && <Link href={`/checkout?order=${order.id}`} className="text-sm font-semibold text-[var(--aw-navy)]">Pay now</Link>}
        </div>
      )}

      {!compact && <OrderTracking progress={order.progress} />}

      {!compact && (
        <ul className="text-sm space-y-1">
          {order.items.map((item: any) => (
            <li key={item.id} className="flex justify-between gap-3">
              <span>
                {item.slug ? <Link href={`/product/${item.slug}`}>{item.product_name}</Link> : item.product_name}
                {" "}
                <span className="text-[var(--aw-muted)]">{item.variant_label} × {item.quantity}</span>
              </span>
              <span>{money(item.line_total)}</span>
            </li>
          ))}
        </ul>
      )}

      {order.shipments.map((shipment: any) => (
        <p key={shipment.tracking_number} className="mt-3 flex items-start gap-2 rounded-2xl bg-[var(--aw-ivory)] p-3 text-sm">
          <Truck size={17} className="mt-0.5 flex-none text-[var(--aw-navy)]" />
          <span>{shipment.status === "delivered" ? "Delivered by" : "Shipped with"} <b>{shipment.courier_name}</b><br />Tracking number: <b className="break-all">{shipment.tracking_number}</b></span>
        </p>
      ))}
      {order.returns.map((row: any) => (
        <p key={row.id} className="mt-2 text-sm text-[var(--aw-muted)]">Return {row.return_number}: {RETURN_STATUS[row.status] || row.status}</p>
      ))}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="aw-btn-ghost aw-btn-small" aria-expanded={mode === "help"} onClick={() => open("help")}><MessageCircle size={15} /> Get help</button>
        {returnable.length > 0 && <button type="button" className="aw-btn-ghost aw-btn-small" aria-expanded={mode === "return"} onClick={() => open("return")}><RotateCcw size={15} /> Return items</button>}
        {order.can_request_cancellation && <button type="button" className="aw-btn-ghost aw-btn-small" aria-expanded={mode === "cancel"} onClick={() => open("cancel")}><X size={15} /> Cancel order</button>}
      </div>

      {mode && (
        <form onSubmit={(event) => { if (mode === "help") send(event); else event.preventDefault() }} noValidate className="mt-3 space-y-3 border-t border-[var(--aw-line)] pt-3 aw-fade-up">
          {mode === "return" && returnable.map((item: any) => (
            <label key={item.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{item.product_name} <span className="text-[var(--aw-muted)]">{item.variant_label}</span></span>
              <select className="aw-input aw-input-qty" value={picked[item.id] || 0} onChange={(e) => { setPicked({ ...picked, [item.id]: Number(e.target.value) }); setError("") }}>
                {Array.from({ length: item.returnable + 1 }, (_, count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
          ))}
          <label className="block text-sm font-semibold">
            {mode === "help" ? "How can we help?" : mode === "cancel" ? "Why do you want to cancel?" : "Why are you returning this?"}
            <textarea className={`aw-input mt-1 font-normal ${error ? "is-invalid" : ""}`} rows={3} maxLength={mode === "return" ? 180 : 1000} value={text} onChange={(e) => { setText(e.target.value); setError("") }} />
          </label>
          {error && <p className="aw-field-error" role="alert">{error}</p>}
          {mode === "help" ? (
            <ProgressButton className="aw-btn" busy={busy}>{busy ? "Sending..." : "Send message"}</ProgressButton>
          ) : (
            <HoldConfirm className="aw-btn" disabled={busy} holdLabel={busy ? "Sending..." : "Keep holding"} onConfirm={() => send()}>
              {mode === "cancel" ? "Hold to cancel" : "Hold to return"}
            </HoldConfirm>
          )}
        </form>
      )}
    </article>
  )
}

"use client"

import { useState } from "react"
import { MessageCircle } from "lucide-react"
import { api } from "@/lib/api"

const TOPIC: Record<string, string> = { order_help: "Order question", complaint: "Complaint", cancellation: "Cancellation request", payment: "Payment", other: "Other" }
const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

/** The customer's conversations with AutoWave Clothes, the only contact for every order. */
export default function SupportMessages({ threads, orders, onChanged, unreadOnly = false }: { threads: any[]; orders: any[]; onChanged: () => Promise<void>; unreadOnly?: boolean }) {
  const [open, setOpen] = useState<any>(null)
  const [writing, setWriting] = useState(false)
  const [topic, setTopic] = useState("complaint")
  const [orderId, setOrderId] = useState("")
  const [text, setText] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function show(id: number) {
    setWriting(false)
    setText("")
    setError("")
    if (open?.id === id) return setOpen(null)
    try {
      setOpen((await api(`/support/${id}`)).data)
    } catch (err: any) {
      setError(err.message || "Unable to open this conversation.")
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (text.trim().length < 2) return setError("Write a message of at least 2 characters.")
    if (text.trim().length > 2000) return setError("Keep the message within 2000 characters.")
    setBusy(true)
    setError("")
    try {
      const res = open
        ? await api(`/support/${open.id}/messages`, { method: "POST", body: JSON.stringify({ message: text.trim() }) })
        : await api("/support", { method: "POST", body: JSON.stringify({ topic, order_id: orderId ? Number(orderId) : null, message: text.trim() }) })
      setOpen(res.data)
      setWriting(false)
      setText("")
      await onChanged()
    } catch (err: any) {
      setError(err.message || "Unable to send. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form onSubmit={send} noValidate className="mt-3 space-y-3">
      {!open && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">About
            <select className="aw-input mt-1 font-normal" value={topic} onChange={(e) => setTopic(e.target.value)}>
              {["complaint", "order_help", "payment", "other"].map((key) => <option key={key} value={key}>{TOPIC[key]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Order
            <select className="aw-input mt-1 font-normal" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
              <option value="">Not about an order</option>
              {orders.map((order) => <option key={order.id} value={order.id}>{order.order_number}</option>)}
            </select>
          </label>
        </div>
      )}
      <label className="block text-sm font-semibold">{open ? "Reply" : "Message"}
        <textarea className={`aw-input mt-1 font-normal ${error ? "is-invalid" : ""}`} rows={3} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setError("") }} />
      </label>
      {error && <p className="aw-field-error" role="alert">{error}</p>}
      <button className="aw-btn" disabled={busy}>{busy ? "Sending..." : "Send"}</button>
    </form>
  )

  const listed = unreadOnly ? threads.filter((thread) => thread.needs_reply || open?.id === thread.id) : threads

  return (
    <section className="aw-panel p-5 aw-fade-up mt-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-lg flex items-center gap-2"><MessageCircle size={18} /> Messages</h2>
        <button type="button" className="text-sm text-[var(--aw-navy)] font-semibold" onClick={() => { setOpen(null); setText(""); setError(""); setWriting(!writing) }}>{writing ? "Close" : "Contact us"}</button>
      </div>
      {writing && form}
      {listed.length === 0 && !writing && <p className="text-sm text-[var(--aw-muted)]">{unreadOnly ? "No unread messages. We are here if you need help with an order." : "No messages yet. We are here if you need help with an order."}</p>}
      {error && !writing && !open && <p className="aw-field-error" role="alert">{error}</p>}
      <div className="space-y-2">
        {listed.map((thread) => (
          <div key={thread.id} className="rounded-2xl bg-[var(--aw-ivory)] p-3">
            <button type="button" className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open?.id === thread.id} onClick={() => show(thread.id)}>
              <span className="min-w-0"><b className="text-sm">{TOPIC[thread.topic]}{thread.order_number && ` · ${thread.order_number}`}</b><span className="block truncate text-sm text-[var(--aw-muted)]">{thread.preview}</span></span>
              <span className="aw-status flex-none">{thread.status === "closed" ? "Closed" : thread.needs_reply ? "New reply" : "Sent"}</span>
            </button>
            {open?.id === thread.id && (
              <div className="mt-3 border-t border-[var(--aw-line)] pt-3">
                <ol className="space-y-2">
                  {open.messages.map((row: any) => (
                    <li key={row.id} className={`rounded-2xl border border-[var(--aw-line)] bg-white p-3 text-sm ${row.mine ? "ml-8" : "mr-8"}`}>
                      <b>{row.from}</b> <span className="text-[var(--aw-muted)]">{time.format(new Date(row.created_at))}</span>
                      <p className="mt-1 whitespace-pre-line break-words">{row.body}</p>
                    </li>
                  ))}
                </ol>
                {form}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

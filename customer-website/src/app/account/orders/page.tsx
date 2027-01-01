"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCircle2, ChevronLeft, ChevronRight, Package, Truck } from "lucide-react"
import { api } from "@/lib/api"
import OrderCard from "@/components/OrderCard"
import OrderTracking from "@/components/OrderTracking"
import SupportMessages from "@/components/SupportMessages"
import PageHeader from "@/components/PageHeader"
import { OrderSkeletons } from "@/components/motion"

const STATUS: Record<string, string> = {
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed",
  processing: "Being prepared",
  partially_shipped: "Partly shipped",
  shipped: "On its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
}
const DONE = new Set(["delivered", "cancelled"])
const money = (value: string | number) => `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: Number(value) % 1 ? 2 : 0 })}`
const inProgress = (item: any) => !DONE.has(item.status)

function ProductRail({
  items,
  selectedId,
  label,
  onSelect,
}: {
  items: any[]
  selectedId?: number
  label: string
  onSelect: (item: any) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)

  useEffect(() => {
    const node = track.current
    if (!node) return
    const check = () => setOverflow(node.scrollWidth > node.clientWidth + 6)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(node)
    window.addEventListener("resize", check)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", check)
    }
  }, [items.length])

  useEffect(() => {
    if (!selectedId || !track.current) return
    track.current.querySelector<HTMLElement>(`[data-item="${selectedId}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })
  }, [selectedId, items.length])

  function move(direction: number) {
    const node = track.current
    if (!node) return
    node.scrollBy({ left: direction * Math.max(node.clientWidth * 0.7, 180), behavior: "smooth" })
  }

  if (!items.length) return null

  return (
    <div className={`aw-order-slider ${overflow ? "has-overflow" : ""}`}>
      {overflow && (
        <button type="button" className="aw-order-slide-btn prev" aria-label={`Previous ${label}`} onClick={() => move(-1)}>
          <ChevronLeft size={16} />
        </button>
      )}
      <div ref={track} className="aw-order-products">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-item={item.id}
            className={`aw-order-product ${selectedId === item.id ? "is-active" : ""}`}
            onClick={() => onSelect(item)}
          >
            {item.image ? <img src={item.image} alt="" /> : <span className="aw-order-product-photo" />}
            <span>
              <b>{item.product_name}</b>
              <small>{item.variant_label} × {item.quantity}</small>
              <small>{item.order_number} · {STATUS[item.status] || "In progress"}</small>
            </span>
            <em>{money(item.line_total)}</em>
          </button>
        ))}
      </div>
      {overflow && (
        <button type="button" className="aw-order-slide-btn next" aria-label={`Next ${label}`} onClick={() => move(1)}>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}

export default function OrdersPage() {
  const router = useRouter()
  const [items, setItems] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [threads, setThreads] = useState<any[]>([])
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState<any>(null)
  const [message, setMessage] = useState("")
  const [booting, setBooting] = useState(true)
  const [trackPlay, setTrackPlay] = useState(0)
  const trackingRef = useRef<HTMLElement>(null)

  async function load(nextPage = page) {
    const [itemRes, orderRes, threadRes] = await Promise.all([
      api(`/order-items?page=${nextPage}`),
      api("/orders"),
      api("/support"),
    ])
    const rows = itemRes.data || []
    setItems(rows)
    setOrders(orderRes.data || [])
    setThreads(threadRes.data || [])
    setPage(itemRes.meta?.current_page || nextPage)
    setLastPage(itemRes.meta?.last_page || 1)
    setTotal(itemRes.meta?.total || 0)
    setSelected((current: any) => {
      if (current) return rows.find((row: any) => row.id === current.id) || current
      return rows.find(inProgress) || null
    })
  }

  useEffect(() => {
    if (!localStorage.getItem("aw_customer_token")) {
      sessionStorage.setItem("aw_flash", "Please login to view your orders.")
      sessionStorage.setItem("aw_after_login", "/account/orders")
      router.replace("/account")
      return
    }
    load(1).catch(() => {
      sessionStorage.setItem("aw_flash", "Please login to view your orders.")
      router.replace("/account")
    }).finally(() => setBooting(false))
  }, [router])

  function openItem(item: any) {
    setSelected(item)
    setTrackPlay((count) => count + 1)
    window.setTimeout(() => {
      trackingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      trackingRef.current?.focus({ preventScroll: true })
    }, 40)
  }

  if (booting) return <div className="aw-page"><OrderSkeletons /></div>

  const activeItems = items.filter(inProgress)
  const completedItems = items.filter((item) => !inProgress(item))
  const trackingOrder = selected ? {
    id: selected.order_id,
    order_number: selected.order_number,
    status: selected.status,
    payment_status: selected.payment_status,
    payment_status_label: selected.payment_status_label,
    payment_method_label: selected.payment_method_label,
    invoice_available: selected.invoice_available,
    can_pay: selected.can_pay,
    grand_total: selected.grand_total,
    progress: selected.progress || [],
    shipments: selected.shipments || [],
    returns: selected.returns || [],
    can_request_cancellation: selected.can_request_cancellation,
    items: selected.order_items || [],
  } : null

  return (
    <div className="aw-page aw-orders-page">
      <PageHeader kicker="Your account" title="My orders" subtitle="Follow products that are still moving, then review completed pieces or write to us." />
      {message && <p className="aw-alert mb-4 is-ok" role="status">{message}</p>}

      {items.length === 0 && <p className="text-sm text-[var(--aw-muted)] mb-5">No orders yet.</p>}

      {selected && trackingOrder && (
        <section
          ref={trackingRef}
          tabIndex={-1}
          className="aw-panel aw-order-live p-4 sm:p-5 mb-5 aw-fade-up"
          aria-label={`${selected.product_name} tracking`}
        >
          <div className="aw-order-live-head">
            <p className="aw-order-kicker">{inProgress(selected) ? <><Truck size={15} /> In progress</> : <><CheckCircle2 size={15} /> Completed</>}</p>
            <span className="aw-status">{STATUS[selected.status] || "In progress"}</span>
          </div>
          {activeItems.length > 1 && (
            <ProductRail items={activeItems} selectedId={selected.id} label="in-progress products" onSelect={openItem} />
          )}
          <div className="aw-order-track-head">
            {selected.image ? <img src={selected.image} alt="" /> : <span className="aw-order-product-photo" />}
            <div>
              {selected.slug ? (
                <Link href={`/product/${selected.slug}`} className="aw-order-pdp-name">{selected.product_name}</Link>
              ) : (
                <p className="font-semibold">{selected.product_name}</p>
              )}
              <p className="text-sm text-[var(--aw-muted)]">{selected.variant_label} × {selected.quantity} · {selected.order_number}</p>
            </div>
          </div>
          <OrderTracking key={`${selected.id}-${trackPlay}`} progress={selected.progress || []} play />
          <OrderCard
            order={trackingOrder}
            compact
            onChanged={async (text) => { setMessage(text); await load(page) }}
          />
        </section>
      )}

      {activeItems.length > 0 && !selected && (
        <section className="mb-5">
          <h2 className="text-lg flex items-center gap-2 mb-3"><Truck size={18} /> In progress</h2>
          <ProductRail items={activeItems} label="in-progress products" onSelect={openItem} />
        </section>
      )}

      {activeItems.length > 0 && selected && !inProgress(selected) && (
        <section className="mb-5">
          <h2 className="text-lg flex items-center gap-2 mb-3"><Truck size={18} /> In progress</h2>
          <ProductRail items={activeItems} selectedId={selected.id} label="in-progress products" onSelect={openItem} />
        </section>
      )}

      {completedItems.length > 0 && (
        <section className="mb-5">
          <h2 className="text-lg flex items-center gap-2 mb-3"><Package size={18} /> Completed</h2>
          <ProductRail items={completedItems} selectedId={selected?.id} label="completed products" onSelect={openItem} />
        </section>
      )}

      {lastPage > 1 && (
        <div className="aw-order-pages mb-5">
          <button type="button" className="aw-icon-btn" aria-label="Previous products" disabled={page <= 1} onClick={() => load(page - 1)}><ChevronLeft size={16} /></button>
          <span>Page {page} of {lastPage} · {total} products</span>
          <button type="button" className="aw-icon-btn" aria-label="Next products" disabled={page >= lastPage} onClick={() => load(page + 1)}><ChevronRight size={16} /></button>
        </div>
      )}

      <SupportMessages threads={threads} orders={orders} unreadOnly onChanged={() => load(page)} />
    </div>
  )
}

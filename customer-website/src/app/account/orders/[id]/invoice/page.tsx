"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { Printer } from "lucide-react"
import { api } from "@/lib/api"
import PageHeader from "@/components/PageHeader"

const money = (value: string | number) => `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function addressLines(address: any) {
  if (!address) return []
  return [
    address.name,
    address.line1,
    address.line2,
    address.landmark,
    [address.city, address.state, address.pincode].filter(Boolean).join(", "),
    address.country,
    address.mobile ? `Mobile: ${address.mobile}` : "",
    address.alternate_mobile ? `Alternate mobile: ${address.alternate_mobile}` : "",
    address.email ? `Email: ${address.email}` : "",
  ].filter(Boolean)
}

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [invoice, setInvoice] = useState<any>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!localStorage.getItem("aw_customer_token")) {
      router.replace("/account")
      return
    }
    api(`/orders/${id}/invoice`).then((res) => setInvoice(res.data)).catch((err) => setError(err.message))
  }, [id, router])

  if (error) {
    return (
      <div className="aw-page">
        <PageHeader title="Invoice" subtitle={error} />
        <Link href="/account/orders" className="aw-btn">Back to orders</Link>
      </div>
    )
  }
  if (!invoice) return <div className="aw-page"><p>Loading invoice...</p></div>

  const store = invoice.store || {}
  const billing = invoice.billing_address || invoice.customer || {}
  const shipping = invoice.shipping_address || billing

  return (
    <div className="aw-page">
      <div className="aw-no-print mb-4 flex flex-wrap gap-3">
        <Link href="/account/orders" className="aw-btn-secondary">Back to orders</Link>
        <button type="button" className="aw-btn" onClick={() => window.print()}><Printer size={16} /> Print invoice</button>
      </div>
      <article className="aw-invoice">
        <header className="aw-invoice-head">
          <div className="aw-invoice-brand">
            <img src="/logo.png" alt="AutoWave Clothes" width={168} height={84} />
            <div>
              <p className="aw-invoice-kicker">Invoice</p>
              <h1>{store.name || "AutoWave Clothes"}</h1>
              {store.email && <p>{store.email}</p>}
              {store.phone && <p>{store.phone}</p>}
              {store.hours && <p>{store.hours}</p>}
            </div>
          </div>
          <table className="aw-invoice-meta">
            <tbody>
              <tr><th>Invoice no.</th><td>{invoice.invoice_number}</td></tr>
              <tr><th>Invoice date</th><td>{invoice.issued_at}</td></tr>
              <tr><th>Order no.</th><td>{invoice.order_number}</td></tr>
              <tr><th>Order date</th><td>{invoice.placed_at}</td></tr>
              <tr><th>Payment</th><td>{invoice.payment_method_label}</td></tr>
              <tr><th>Status</th><td>{invoice.payment_status_label}</td></tr>
              {invoice.payment_reference && <tr><th>Reference</th><td>{invoice.payment_reference}</td></tr>}
            </tbody>
          </table>
        </header>

        <div className="aw-invoice-parties">
          <section>
            <h2>Sold by</h2>
            <p><b>{store.name || "AutoWave Clothes"}</b></p>
            {store.email && <p>{store.email}</p>}
            {store.phone && <p>{store.phone}</p>}
          </section>
          <section>
            <h2>Bill to</h2>
            {addressLines(billing).map((line) => <p key={line}>{line}</p>)}
          </section>
          <section>
            <h2>Ship to</h2>
            {addressLines(shipping).map((line) => <p key={line}>{line}</p>)}
          </section>
        </div>

        <div className="aw-invoice-table-wrap">
          <table className="aw-invoice-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Description</th>
                <th>SKU</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.items || []).map((item: any) => (
                <tr key={`${item.sku}-${item.variant}`}>
                  <td>{item.sr}</td>
                  <td>
                    <b>{item.name}</b>
                    <span>{item.variant}</span>
                    <span className="aw-invoice-sku">{item.sku}</span>
                  </td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{money(item.unit_price)}</td>
                  <td>{money(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="aw-invoice-bottom">
          <div>
            <p><b>Amount in words</b></p>
            <p>{invoice.amount_in_words}</p>
            {invoice.coupon_code && <p>Coupon: {invoice.coupon_code}</p>}
            {invoice.customer_note && <p>Note: {invoice.customer_note}</p>}
            <p className="aw-invoice-note">This is a computer-generated invoice. For help, contact {store.email || "customer care"}{store.phone ? ` or ${store.phone}` : ""}.</p>
          </div>
          <table className="aw-invoice-totals">
            <tbody>
              <tr><th>Subtotal</th><td>{money(invoice.subtotal)}</td></tr>
              <tr><th>Discount{invoice.coupon_code ? ` (${invoice.coupon_code})` : ""}</th><td>{money(invoice.discount_amount)}</td></tr>
              <tr><th>Shipping</th><td>{money(invoice.shipping_amount)}</td></tr>
              <tr><th>Tax{invoice.tax_rate_percent ? ` (${invoice.tax_rate_percent}%)` : ""}</th><td>{money(invoice.tax_amount)}</td></tr>
              <tr className="is-total"><th>Grand total</th><td>{money(invoice.grand_total)}</td></tr>
              <tr><th>Amount paid</th><td>{money(invoice.amount_paid)}</td></tr>
              <tr><th>Amount due</th><td>{money(invoice.amount_due)}</td></tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>
  )
}

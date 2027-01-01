import { Ticket, Truck } from "lucide-react"
import PageHeader from "@/components/PageHeader"
import { rupees, shippingText } from "@/lib/shipping"
import { getOffers, getStoreInfo, pageMeta } from "@/lib/store"

export const generateMetadata = () => pageMeta("/offers", { title: "Offers", description: "See current AutoWave Clothes nightwear offers. Any discount is shown at checkout before you confirm the order." })

function terms(offer: any) {
  const minimum = Number(offer.min_order_amount)
  const cap = Number(offer.max_discount_amount)
  return [
    `${offer.discount_type === "percent" ? `${Number(offer.discount_value)}%` : rupees(Number(offer.discount_value))} off${minimum > 0 ? ` orders from ${rupees(minimum)}` : ""}${cap > 0 ? `, up to ${rupees(cap)}` : ""}.`,
    offer.ends_at ? `Valid until ${new Date(offer.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}.` : "",
    "The final discount is shown at checkout before you confirm the order.",
  ].filter(Boolean).join(" ")
}

export default async function OffersPage() {
  const [offers, store] = await Promise.all([getOffers(), getStoreInfo()])
  return (
    <div className="aw-page max-w-3xl">
      <PageHeader kicker="Current offers" title="Offers" subtitle="Apply a coupon at checkout. The payable total is shown before you confirm the order." />
      <div className="grid gap-4">
        {offers.map((offer) => (
          <article key={offer.code} className="aw-panel p-5 flex gap-4 aw-fade-up">
            <span className="aw-empty-icon shrink-0"><Ticket size={22} /></span>
            <div>
              <h2 className="text-lg">{offer.code}</h2>
              <p className="mt-1 text-sm text-[var(--aw-muted)]">{terms(offer)}</p>
            </div>
          </article>
        ))}
        <article className="aw-panel p-5 flex gap-4 aw-fade-up">
          <span className="aw-empty-icon shrink-0"><Truck size={22} /></span>
          <div>
            <h2 className="text-lg">Shipping</h2>
            <p className="mt-1 text-sm text-[var(--aw-muted)]">{shippingText(store)}</p>
          </div>
        </article>
      </div>
    </div>
  )
}

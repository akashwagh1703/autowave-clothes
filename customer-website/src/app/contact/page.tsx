import Link from "next/link"
import { Clock3, Mail, Package, Phone } from "lucide-react"
import PageHeader from "@/components/PageHeader"
import { getStoreInfo, pageMeta } from "@/lib/store"

export const generateMetadata = () => pageMeta("/contact", { title: "Contact Us", description: "Contact AutoWave Clothes for order, delivery, return or product questions." })

export default async function Page() {
  const { email, phone, hours } = await getStoreInfo()
  return (
    <div className="aw-page max-w-3xl">
      <PageHeader kicker="Customer care" title="Contact Us" subtitle="For order, delivery, return or product questions, contact AutoWave Clothes." />
      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        {email && <a href={`mailto:${email}`} className="aw-panel p-5 flex gap-4 aw-fade-up hover:-translate-y-0.5 transition-transform">
          <span className="aw-empty-icon shrink-0"><Mail size={20} /></span>
          <div>
            <h2 className="text-lg">Email</h2>
            <p className="mt-1 text-sm text-[var(--aw-muted)]">{email}</p>
          </div>
        </a>}
        {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="aw-panel p-5 flex gap-4 aw-fade-up hover:-translate-y-0.5 transition-transform">
          <span className="aw-empty-icon shrink-0"><Phone size={20} /></span>
          <div>
            <h2 className="text-lg">Phone</h2>
            <p className="mt-1 text-sm text-[var(--aw-muted)]">{phone}</p>
          </div>
        </a>}
      </div>
      <div className="aw-panel p-5 flex gap-4 aw-fade-up mb-5">
        <span className="aw-empty-icon shrink-0"><Clock3 size={20} /></span>
        <div>
          <h2 className="text-lg">Timing</h2>
          {hours && <p className="mt-1 text-sm">Customer care: {hours}</p>}
          <p className="mt-1 text-sm text-[var(--aw-muted)]">Delivery usually takes 3-7 days after dispatch. Timing depends on the destination and courier availability.</p>
        </div>
      </div>
      <div className="aw-panel p-5 flex gap-4 aw-fade-up">
        <span className="aw-empty-icon shrink-0"><Package size={20} /></span>
        <div>
          <h2 className="text-lg">Existing orders</h2>
          <p className="mt-1 text-sm text-[var(--aw-muted)]">Please include your order number when you write about an existing purchase. You can also track orders from Account.</p>
          <Link href="/account/orders" className="aw-btn mt-4">Track an order</Link>
        </div>
      </div>
    </div>
  )
}

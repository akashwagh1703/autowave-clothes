import { pageMeta } from "@/lib/store"
import { Moon, Shirt, ShieldCheck } from "lucide-react"
import PageHeader from "@/components/PageHeader"

export const generateMetadata = () => pageMeta("/about", { title: "About Us", description: "AutoWave Clothes is a nightwear brand for women, girls and kids. Published pieces are priced from ₹399 to ₹1,599." })

const POINTS = [
  [Shirt, "Nightwear only", "The range is nightwear for women, girls and kids."],
  [Moon, "Comfort Starts at Home.", "Everyday comfort is the reason for the collection."],
  [ShieldCheck, "Direct brand support", "Orders, delivery questions and returns are handled by AutoWave Clothes."],
] as const

export default function Page() {
  return (
    <div className="aw-page">
      <PageHeader kicker="AutoWave Clothes" title="About Us" subtitle="Nightwear priced between ₹399 and ₹1,599 per piece." />
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        {POINTS.map(([Icon, title, body]) => (
          <article key={title} className="aw-panel p-5 aw-fade-up">
            <span className="aw-empty-icon mb-3"><Icon size={20} /></span>
            <h2 className="text-lg">{title}</h2>
            <p className="mt-2 text-sm text-[var(--aw-muted)]">{body}</p>
          </article>
        ))}
      </div>
      <div className="aw-panel p-6 sm:p-8 space-y-4 text-sm leading-6 aw-fade-up">
        <p>AutoWave Clothes is a nightwear brand for women, girls and kids.</p>
        <p>Comfort Starts at Home. The range is chosen for everyday comfort, with products priced between ₹399 and ₹1,599 per piece.</p>
        <p>Customers buy directly from AutoWave Clothes. Orders are packed and dispatched for the brand, and customer support is handled by AutoWave Clothes.</p>
      </div>
    </div>
  )
}

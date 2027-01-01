import Link from "next/link"
import { pageMeta } from "@/lib/store"
import { Headphones, Moon, RotateCcw, ShieldCheck, Shirt, Truck } from "lucide-react"
import HeroCarousel from "@/components/HeroCarousel"
import NewsletterForm from "@/components/NewsletterForm"
import ProductSlider from "@/components/ProductSlider"
import StoreImage from "@/components/StoreImage"

export const generateMetadata = () => pageMeta("/", {
  title: "Nightwear for Women, Girls and Kids",
  description: "Comfort Starts at Home. Shop comfortable nightwear for women, girls and kids from AutoWave Clothes.",
})

async function getHome() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/storefront/home`, { next: { revalidate: 30 } })
    const json = await res.json()
    return json.data || {}
  } catch {
    return {}
  }
}

async function getSettings() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/storefront/settings`, { next: { revalidate: 30 } })
    const json = await res.json()
    return json.data || {}
  } catch {
    return {}
  }
}

const REASONS = [
  [Shirt, "Nightwear-only range", "The collection is limited to nightwear for women, girls and kids."],
  [Moon, "Clear product information", "Fabric, size and care details are shown only when they are recorded for the product."],
  [ShieldCheck, "Clear checkout", "The full payable amount, including shipping and tax, is shown before you confirm the order."],
  [Truck, "Tracked fulfilment", "Orders are packed for AutoWave Clothes and tracking is shared after dispatch."],
  [RotateCcw, "Returns and exchanges", "Eligible products can be returned or exchanged according to the published policies."],
  [Headphones, "Customer support", "AutoWave Clothes handles order questions, refunds and after-sales support."],
] as const

export default async function HomePage() {
  const [home, settings] = await Promise.all([getHome(), getSettings()])
  const slides = settings?.hero?.slides?.value || []
  const categories = home.categories || []
  const collections = home.collections || {}

  return (
    <div>
      <HeroCarousel slides={slides} />

      <section className="aw-section aw-fade-up">
        <h2 className="aw-section-title">Shop by Category</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {categories.map((category: any) => (
            <Link key={category.id} href={`/${category.slug}`} className="group block text-center aw-panel aw-lift overflow-hidden">
              <div className="aw-media relative aspect-[4/5]">
                {category.image && <StoreImage src={category.image} alt={`${category.name} nightwear`} className="aw-media-primary object-cover" sizes="(max-width: 767px) 100vw, 33vw" />}
              </div>
              <div className="p-4">
                <h3 className="text-lg group-hover:text-[var(--aw-navy)]">{category.name}</h3>
                <p className="mt-2 text-sm text-[var(--aw-muted)]">{category.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <ProductSlider title="Best Sellers" href="/bestsellers" products={home.best_sellers} />
      <ProductSlider title="New Arrivals" href="/new" products={home.new_arrivals} defer />
      <ProductSlider title="Women Collection" href="/women" products={home.women} defer />
      <ProductSlider title="Girls Collection" href="/girls" products={home.girls} defer />
      <ProductSlider title="Kids Collection" href="/kids" products={home.kids} defer />
      <ProductSlider title="Cotton Comfort" href="/collections/cotton" products={collections.cotton} defer />
      <ProductSlider title="Matching Mother & Daughter" href="/collections/matching" products={collections.matching} defer />

      {(home.reviews || []).length > 0 && (
        <section className="aw-section">
          <h2 className="aw-section-title">Customer Reviews</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {home.reviews.map((review: any) => (
              <article key={review.id} className="aw-panel p-4">
                <p className="text-sm mb-2 font-semibold text-[var(--aw-navy)]"><span className="text-[var(--aw-lavender)]" aria-hidden="true">★ </span>{review.rating} / 5</p>
                <h3 className="font-semibold">{review.title}</h3>
                <p className="text-sm mt-2 text-[var(--aw-muted)]">{review.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="bg-[var(--aw-ivory)]">
        <div className="aw-section">
          <h2 className="aw-section-title">Why Choose AutoWave Clothes</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {REASONS.map(([Icon, title, body]) => (
              <article key={title} className="aw-panel aw-lift p-4">
                <span className="aw-empty-icon mb-3"><Icon size={20} /></span>
                <h3 className="text-lg">{title}</h3>
                <p className="mt-2 text-sm text-[var(--aw-muted)]">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="aw-section grid md:grid-cols-2 gap-8 items-center">
        <div>
          <h2 className="aw-section-title text-left mb-4">Stay close to new nightwear</h2>
          <p className="text-sm text-[var(--aw-muted)]">Subscribe for collection updates. We send only relevant AutoWave Clothes notes.</p>
        </div>
        <NewsletterForm />
      </section>
    </div>
  )
}

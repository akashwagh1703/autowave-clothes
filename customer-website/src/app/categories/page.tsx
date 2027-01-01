import { pageMeta } from "@/lib/store"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import PageHeader from "@/components/PageHeader"
import StoreImage from "@/components/StoreImage"

export const generateMetadata = () => pageMeta("/categories", { title: "Categories", description: "Browse AutoWave Clothes nightwear by Women, Girls and Kids. Each published piece is priced from ₹399 to ₹1,599." })

async function getCategories() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/storefront/categories`, { next: { revalidate: 30 } })
    const json = await res.json()
    return json.data || []
  } catch {
    return []
  }
}

export default async function CategoriesPage() {
  const categories = await getCategories()
  return (
    <div className="aw-page">
      <PageHeader kicker="Shop by" title="Categories" subtitle="Nightwear for women, girls and kids." />
      <div className="grid md:grid-cols-3 gap-6">
        {categories.map((category: any) => (
          <article key={category.id} className="aw-panel aw-lift overflow-hidden aw-fade-up">
            <Link href={`/${category.slug}`} className="group block">
              <div className="aw-media relative aspect-[4/5]">
                {category.image && <StoreImage src={category.image} alt={`${category.name} nightwear`} className="aw-media-primary object-cover" sizes="(max-width: 767px) 100vw, 33vw" />}
              </div>
              <div className="p-4">
                <h2 className="text-lg group-hover:text-[var(--aw-navy)]">{category.name}</h2>
                <p className="mt-2 text-sm text-[var(--aw-muted)]">{category.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--aw-navy)]">Shop {category.name} <ArrowRight size={15} /></span>
              </div>
            </Link>
            <ul className="px-5 pb-5 space-y-1 text-sm">
              {(category.children || []).map((child: any) => (
                <li key={child.id}><Link href={`/${category.slug}?category=${child.slug}`} className="hover:text-[var(--aw-navy)]">{child.name}</Link></li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  )
}

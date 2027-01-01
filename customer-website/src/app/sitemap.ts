import type { MetadataRoute } from "next"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"

async function publishedProducts() {
  const products: { slug: string }[] = []
  let page = 1
  let lastPage = 1
  do {
    const res = await fetch(`${API}/storefront/products?per_page=50&page=${page}`, { next: { revalidate: 30 } })
    if (!res.ok) break
    const json = await res.json()
    products.push(...(json.data || []))
    lastPage = Number(json.meta?.last_page || 1)
    page += 1
  } while (page <= lastPage && page <= 20)
  return products
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await publishedProducts()).map((product) => ({
    url: `${SITE}/product/${product.slug}`,
    lastModified: new Date(),
  }))
  const pages = [
    "",
    "/women",
    "/girls",
    "/kids",
    "/new",
    "/bestsellers",
    "/offers",
    "/categories",
    "/about",
    "/contact",
    "/shipping-policy",
    "/return-policy",
    "/exchange-policy",
    "/cancellation-policy",
    "/privacy-policy",
    "/terms",
    "/faqs",
    "/collections/cotton",
    "/collections/everyday",
    "/collections/premium",
    "/collections/matching",
    "/collections/girls",
    "/collections/kids",
  ]
  return [
    ...pages.map((path) => ({ url: `${SITE}${path || "/"}`, lastModified: new Date() })),
    ...products,
  ]
}

import type { Metadata } from "next"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"

export type StoreInfo = {
  announcement: string
  email: string
  phone: string
  hours: string
  shippingFee: number | null
  freeAbove: number | null
}

/** Server-side read of public store data. Admin changes appear within 30 seconds. */
async function read(path: string) {
  try {
    const res = await fetch(`${API}${path}`, { next: { revalidate: 30 }, headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) })
    return res.ok ? (await res.json()).data : null
  } catch {
    return null
  }
}

export async function getStoreInfo(): Promise<StoreInfo> {
  const data = (await read("/storefront/settings")) || {}
  const text = (group: string, key: string) => String(data[group]?.[key]?.value ?? "")
  const amount = (key: string) => (text("shipping", key) === "" ? null : Number(text("shipping", key)))
  return {
    announcement: text("general", "announcement"),
    email: text("contact", "support_email"),
    phone: text("contact", "support_phone"),
    hours: text("contact", "support_hours"),
    shippingFee: amount("flat_rate"),
    freeAbove: amount("free_shipping_threshold"),
  }
}

export async function getOffers(): Promise<any[]> {
  return (await read("/storefront/offers")) || []
}

export async function getCategories(): Promise<any[]> {
  return (await read("/storefront/categories")) || []
}

/** Page metadata, with the admin's search listing for the path taking priority. */
export async function pageMeta(path: string, fallback: { title?: string; description?: string } = {}): Promise<Metadata> {
  const seo = await read(`/storefront/seo?path=${encodeURIComponent(path)}`)
  const description = seo?.meta_description || fallback.description
  const title = seo?.meta_title || fallback.title
  const branded = title && !title.includes("AutoWave Clothes") ? `${title} | AutoWave Clothes` : title
  return {
    ...(branded ? { title: { absolute: branded } } : {}),
    ...(description ? { description } : {}),
    alternates: { canonical: seo?.canonical_url || path },
    ...(branded ? { openGraph: { title: branded, description, type: "website", url: path, ...(seo?.og_image ? { images: [seo.og_image] } : {}) } } : {}),
    ...(seo && !seo.robots_index ? { robots: { index: false, follow: true } } : {}),
  }
}

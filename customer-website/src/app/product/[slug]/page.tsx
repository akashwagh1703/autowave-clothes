import type { Metadata } from "next"
import { notFound } from "next/navigation"
import ProductDetail from "@/components/ProductDetail"
import { cache } from "react"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"

const getProduct = cache(async (slug: string) => {
  const res = await fetch(`${API}/storefront/products/${slug}`, { next: { revalidate: 30 } })
  if (!res.ok) return null
  const json = await res.json()
  return json.data
})

function productDescription(product: any) {
  const seo = String(product?.seo_description || "").trim()
  const genericSeo = !seo
    || seo.length < 80
    || /^(Shop )?.+?( nightwear)? from AutoWave Clothes\.?$/i.test(seo)
  if (!genericSeo) return seo
  const audience = product?.audience === "women" ? "women's" : product?.audience === "girls" ? "girls'" : product?.audience === "kids" ? "kids'" : ""
  const fabric = product?.fabric ? `${product.fabric} ` : ""
  const print = String(product?.print_name || "").trim()
  const printBit = print && !/^solid$/i.test(print) && !String(product?.name || "").toLowerCase().includes(print.toLowerCase()) ? ` with ${print}` : ""
  const price = product?.selling_price ? ` Priced at ₹${Number(product.selling_price).toFixed(0)}.` : ""
  const short = String(product?.short_description || "").trim()
  const usefulShort = short && short !== product?.name && !/from AutoWave Clothes\.?$/i.test(short)
  return `${product?.name || "Nightwear"} is ${fabric}${audience} nightwear${printBit} from AutoWave Clothes.${price}${usefulShort ? ` ${short}` : ""}`.replace(/\s+/g, " ").trim()
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const product = await getProduct(slug)
  if (!product) {
    return { title: "Product unavailable", robots: { index: false, follow: true } }
  }
  const title = product.seo_title || product.name
  const description = productDescription(product)
  const image = product.images?.[0]?.url
  return {
    title,
    description,
    alternates: { canonical: `/product/${slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      url: `/product/${slug}`,
      images: image ? [image] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: image ? [image] : [],
    },
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProduct(slug)
  if (!product) notFound()

  const inStock = (product.variants || []).some((variant: any) => Number(variant.available) > 0)
  const images = (product.images || []).map((item: any) => item.url).filter(Boolean)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: productDescription(product),
    sku: product.sku,
    image: images,
    brand: { "@type": "Brand", name: "AutoWave Clothes" },
    offers: {
      "@type": "Offer",
      url: `${SITE}/product/${slug}`,
      priceCurrency: "INR",
      price: product.selling_price,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  }
  const audiencePath = `/${product.audience || "women"}`
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: product.category?.name || "Nightwear", item: `${SITE}${audiencePath}` },
      { "@type": "ListItem", position: 3, name: product.name, item: `${SITE}/product/${slug}` },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
      <ProductDetail product={product} />
    </>
  )
}

import Listing from "@/components/Listing"
import { pageMeta } from "@/lib/store"

const titles: Record<string, string> = {
  cotton: "Cotton Comfort",
  everyday: "Everyday Nightwear",
  premium: "Premium Nightwear",
  matching: "Matching Mother & Daughter",
  girls: "Girls' Nightwear",
  kids: "Kids' Nightwear",
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const title = titles[slug] || "Collection"
  return pageMeta(`/collections/${slug}`, { title, description: `Shop the ${title} collection from AutoWave Clothes. Nightwear for women, girls and kids, priced from ₹399 to ₹1,599 per piece.` })
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params
  const query = await searchParams
  return <Listing title={titles[slug] || "Collection"} query={`collection=${slug}`} searchParams={query} />
}

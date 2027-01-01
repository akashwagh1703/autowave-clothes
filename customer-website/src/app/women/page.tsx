import { pageMeta } from "@/lib/store"
import Listing from "@/components/Listing"
export const generateMetadata = () => pageMeta("/women", { title: "Women's Nightwear", description: "Shop AutoWave Clothes women's nightwear, including night suits, nighties and pajama sets. Each piece is priced from ₹399 to ₹1,599." })
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  return <Listing title="Women's Nightwear" query="audience=women" searchParams={params} />
}

import { pageMeta } from "@/lib/store"
import Listing from "@/components/Listing"
export const generateMetadata = () => pageMeta("/bestsellers", { title: "Best Sellers", description: "Shop best-selling AutoWave Clothes nightwear for women, girls and kids. Each piece is priced from ₹399 to ₹1,599." })
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  return <Listing title="Best Sellers" query="best_seller=1" searchParams={params} />
}

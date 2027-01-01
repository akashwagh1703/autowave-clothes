import { pageMeta } from "@/lib/store"
import Listing from "@/components/Listing"
export const generateMetadata = () => pageMeta("/new", { title: "New Arrivals", description: "See new AutoWave Clothes nightwear arrivals for women, girls and kids. Each piece is priced from ₹399 to ₹1,599." })
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  return <Listing title="New Arrivals" query="new=1" searchParams={params} />
}

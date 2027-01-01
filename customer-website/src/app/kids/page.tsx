import { pageMeta } from "@/lib/store"
import Listing from "@/components/Listing"
export const generateMetadata = () => pageMeta("/kids", { title: "Kids' Nightwear", description: "Shop AutoWave Clothes kids' nightwear and baby sleepwear. Each piece is priced from ₹399 to ₹1,599." })
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  return <Listing title="Kids' Nightwear" query="audience=kids" searchParams={params} />
}

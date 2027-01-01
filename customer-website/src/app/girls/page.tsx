import { pageMeta } from "@/lib/store"
import Listing from "@/components/Listing"
export const generateMetadata = () => pageMeta("/girls", { title: "Girls' Nightwear", description: "Shop AutoWave Clothes girls' nightwear, including night suits, night dresses and pajama sets. Each piece is priced from ₹399 to ₹1,599." })
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams
  return <Listing title="Girls' Nightwear" query="audience=girls" searchParams={params} />
}

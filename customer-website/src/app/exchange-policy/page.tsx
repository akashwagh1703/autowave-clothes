import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/exchange-policy", { title: "Exchange Policy", description: "How to request a size or colour exchange for eligible AutoWave Clothes nightwear, and what happens if stock is unavailable." })
export default function Page() { return <PolicyPage slug="exchange-policy" /> }

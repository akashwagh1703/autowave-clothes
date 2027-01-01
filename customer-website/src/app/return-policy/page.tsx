import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/return-policy", { title: "Return Policy", description: "When AutoWave Clothes nightwear can be returned, how a request is reviewed, and how refunds are calculated." })
export default function Page() { return <PolicyPage slug="return-policy" /> }

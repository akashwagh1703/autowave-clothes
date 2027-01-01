import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/shipping-policy", { title: "Shipping Policy", description: "How AutoWave Clothes packs, ships and delivers nightwear orders across India, including PIN checks, shipping charges, dispatch and tracking." })
export default function Page() { return <PolicyPage slug="shipping-policy" /> }

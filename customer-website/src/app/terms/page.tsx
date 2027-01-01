import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/terms", { title: "Terms and Conditions", description: "Terms for browsing, ordering, paying, delivery, cancellation, returns and support on AutoWave Clothes." })
export default function Page() { return <PolicyPage slug="terms" /> }

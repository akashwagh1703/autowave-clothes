import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/privacy-policy", { title: "Privacy Policy", description: "How AutoWave Clothes collects, uses and shares customer details for login, orders, delivery, returns and support." })
export default function Page() { return <PolicyPage slug="privacy-policy" /> }

import { pageMeta } from "@/lib/store"
import PolicyPage from "@/components/PolicyPage"
export const generateMetadata = () => pageMeta("/cancellation-policy", { title: "Cancellation Policy", description: "When an AutoWave Clothes order can be cancelled, how a request is confirmed, and how a paid amount is refunded." })
export default function Page() { return <PolicyPage slug="cancellation-policy" /> }

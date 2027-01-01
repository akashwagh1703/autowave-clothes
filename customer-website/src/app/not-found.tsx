import EmptyState from "@/components/EmptyState"
import { Shirt } from "lucide-react"

export const metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
}

export default function NotFound() {
  return (
    <div className="aw-page">
      <EmptyState icon={Shirt} title="This page is unavailable" body="The nightwear or page may have been moved. Browse the current collection instead." href="/women" action="Shop nightwear" />
    </div>
  )
}

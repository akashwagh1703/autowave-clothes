import Link from "next/link"
import type { LucideIcon } from "lucide-react"

export default function EmptyState({
  icon: Icon,
  title,
  body,
  href,
  action,
}: {
  icon: LucideIcon
  title: string
  body: string
  href: string
  action: string
}) {
  return (
    <div className="aw-empty aw-fade-up">
      <span className="aw-empty-icon"><Icon size={26} /></span>
      <h2>{title}</h2>
      <p>{body}</p>
      <Link href={href} className="aw-btn mt-5">{action}</Link>
    </div>
  )
}

import Link from "next/link"
import { policies } from "@/lib/policies"
import { shippingText } from "@/lib/shipping"
import { getStoreInfo } from "@/lib/store"
import PageHeader from "./PageHeader"

const RELATED = [
  ["/shipping-policy", "Shipping Policy"],
  ["/return-policy", "Return Policy"],
  ["/exchange-policy", "Exchange Policy"],
  ["/cancellation-policy", "Cancellation Policy"],
  ["/privacy-policy", "Privacy Policy"],
  ["/terms", "Terms and Conditions"],
] as const

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "")
}

function contactText(email: string, phone: string, start = false) {
  const emailWord = start ? "Email" : "email"
  const callWord = start ? "Call" : "call"
  if (email && phone) return `${emailWord} ${email} or call ${phone}`
  if (email) return `${emailWord} ${email}`
  if (phone) return `${callWord} ${phone}`
  return start ? "Use the Contact page to reach customer care" : "use the Contact page to reach customer care"
}

export default async function PolicyPage({ slug }: { slug: string }) {
  const page = policies[slug]
  if (!page) return <p className="aw-page">Page not found.</p>
  const store = await getStoreInfo()
  const values = {
    shipping: shippingText(store),
    email: store.email,
    phone: store.phone,
    hours: store.hours ? `Customer care hours: ${store.hours}.` : "Customer care hours are shown on the Contact page when they are published.",
    contact: contactText(store.email, store.phone),
    Contact: contactText(store.email, store.phone, true),
  }
  return (
    <article className="aw-page aw-policy-page max-w-3xl">
      <PageHeader kicker="AutoWave Clothes" title={page.title} subtitle={page.description} />
      <div className="aw-panel aw-policy aw-fade-up">
        <p className="aw-policy-meta">Last updated 31 December 2026.</p>
        <nav className="aw-policy-toc" aria-label="On this page">
          <p>On this page</p>
          <ol>
            {page.sections.map((section) => (
              <li key={section.heading}><a href={`#${section.heading.replace(/[^\w]+/g, "-").toLowerCase()}`}>{section.heading}</a></li>
            ))}
          </ol>
        </nav>
        {page.sections.map((section) => (
          <section key={section.heading} id={section.heading.replace(/[^\w]+/g, "-").toLowerCase()}>
            <h2>{section.heading}</h2>
            <div className="aw-policy-copy">
              {section.body.map((paragraph, index) => <p key={`${section.heading}-${index}`}>{fill(paragraph, values)}</p>)}
            </div>
          </section>
        ))}
        <nav className="aw-policy-related" aria-label="Related policies">
          <p>Related policies</p>
          <ul>
            {RELATED.filter(([href]) => href !== `/${slug}`).map(([href, label]) => (
              <li key={href}><Link href={href}>{label}</Link></li>
            ))}
            <li><Link href="/contact">Contact Us</Link></li>
          </ul>
        </nav>
      </div>
    </article>
  )
}

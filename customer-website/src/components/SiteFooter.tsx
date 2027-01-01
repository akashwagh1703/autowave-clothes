"use client"

import Link from "next/link"
import { Clock3, Mail, Phone } from "lucide-react"
import { useCommerce } from "./CommerceProvider"
import { shippingText } from "@/lib/shipping"

const SHOP = [
  ["/women", "Women"],
  ["/girls", "Girls"],
  ["/kids", "Kids"],
  ["/new", "New Arrivals"],
  ["/bestsellers", "Best Sellers"],
  ["/collections/cotton", "Cotton"],
] as const

const POLICIES = [
  ["/about", "About Us"],
  ["/shipping-policy", "Shipping Policy"],
  ["/return-policy", "Return Policy"],
  ["/exchange-policy", "Exchange Policy"],
  ["/cancellation-policy", "Cancellation Policy"],
  ["/privacy-policy", "Privacy Policy"],
  ["/terms", "Terms and Conditions"],
] as const

const CARE = [
  ["/contact", "Contact Us"],
  ["/faqs", "FAQs"],
  ["/account/orders", "Track an order"],
  ["/wishlist", "Wishlist"],
] as const

export default function SiteFooter() {
  const { store } = useCommerce()
  const { email, phone, hours } = store
  const tel = phone.replace(/[^\d+]/g, "")

  return (
    <footer className="aw-footer">
      <div className="aw-footer-grid">
        <div>
          <img src="/logo.png" alt="AutoWave Clothes" className="aw-footer-logo" width={148} height={74} />
          <p>Comfort Starts at Home. Nightwear for women, girls and kids.</p>
          <div className="aw-footer-contact">
            {email && <a href={`mailto:${email}`}><Mail size={14} /> {email}</a>}
            {phone && <a href={`tel:${tel}`}><Phone size={14} /> {phone}</a>}
            <p><Clock3 size={14} /> Delivery usually takes 3-7 days after dispatch.</p>
            {hours && <p><Clock3 size={14} /> {hours}</p>}
          </div>
          <Link href="/contact" className="aw-btn aw-footer-cta">Contact Us</Link>
        </div>
        <div>
          <p className="aw-footer-title">Shop</p>
          {SHOP.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </div>
        <div>
          <p className="aw-footer-title">Policies</p>
          {POLICIES.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </div>
        <div>
          <p className="aw-footer-title">Care</p>
          {CARE.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          <p className="aw-footer-note">{shippingText(store)}</p>
        </div>
      </div>
      <div className="aw-footer-base">
        <p>© {new Date().getFullYear()} AutoWave Clothes</p>
        <div>
          <Link href="/contact">Contact Us</Link>
          <Link href="/faqs">FAQs</Link>
          <Link href="/account/orders">Track order</Link>
        </div>
      </div>
    </footer>
  )
}

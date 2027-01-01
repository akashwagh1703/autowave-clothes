import type { Metadata } from "next"
import { Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"
import SiteHeader from "@/components/SiteHeader"
import SiteFooter from "@/components/SiteFooter"
import MobileNav from "@/components/MobileNav"
import CommerceProvider from "@/components/CommerceProvider"
import NavigationLoader from "@/components/NavigationLoader"
import { getCategories, getStoreInfo } from "@/lib/store"

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
})

export const metadata: Metadata = {
  title: {
    default: "AutoWave Clothes | Nightwear for Women, Girls and Kids",
    template: "%s | AutoWave Clothes",
  },
  description: "Comfort Starts at Home. Shop comfortable nightwear for women, girls and kids from AutoWave Clothes.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  openGraph: {
    title: "AutoWave Clothes",
    description: "Comfort Starts at Home. Nightwear for women, girls and kids.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "AutoWave Clothes",
    description: "Comfort Starts at Home. Nightwear for women, girls and kids.",
  },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: "/icon.png",
  },
}

export const viewport = {
  themeColor: "#F6226A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [store, categories] = await Promise.all([getStoreInfo(), getCategories()])
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "AutoWave Clothes",
    url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
    description: "Nightwear brand for women, girls and kids.",
  }

  return (
    <html lang="en" className={jakarta.variable} data-scroll-behavior="smooth">
      <body className="min-h-screen flex flex-col" suppressHydrationWarning>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
        <CommerceProvider store={store}>
          <NavigationLoader />
          <SiteHeader categories={categories} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <MobileNav />
        </CommerceProvider>
      </body>
    </html>
  )
}

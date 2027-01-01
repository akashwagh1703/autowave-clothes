"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react"
import ProductCard from "./ProductCard"

export default function ProductSlider({
  title,
  href,
  products,
  embedded = false,
  defer = false,
}: {
  title: string
  href: string
  products: any[]
  embedded?: boolean
  defer?: boolean
}) {
  const track = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(!defer)

  useEffect(() => {
    if (!defer || ready) return
    const node = section.current
    if (!node) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReady(true)
        observer.disconnect()
      }
    }, { rootMargin: "280px 0px" })
    observer.observe(node)
    return () => observer.disconnect()
  }, [defer, ready])

  if (!products || products.length === 0) return null

  function move(direction: number) {
    const node = track.current
    if (!node) return
    node.scrollBy({ left: direction * Math.max(node.clientWidth * 0.8, 240), behavior: "smooth" })
  }

  return (
    <section ref={section} className={embedded ? "aw-related" : "aw-section"}>
      <div className="flex items-end justify-center relative mb-8">
        <h2 className="aw-section-title mb-0">{title}</h2>
        <Link href={href} className="absolute right-0 hidden sm:inline-flex items-center gap-1 text-sm font-semibold hover:text-[var(--aw-navy)]">View all <ArrowRight size={16} /></Link>
      </div>
      {ready ? (
        <div className="aw-slider">
          <button type="button" className="aw-slider-btn prev" aria-label={`Previous ${title}`} onClick={() => move(-1)}>
            <ChevronLeft size={18} />
          </button>
          <div ref={track} className="aw-slider-track">
            {products.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
          <button type="button" className="aw-slider-btn next" aria-label={`Next ${title}`} onClick={() => move(1)}>
            <ChevronRight size={18} />
          </button>
        </div>
      ) : (
        <div className="aw-slider-hold" aria-hidden="true" />
      )}
      <div className="sm:hidden text-center mt-6">
        <Link href={href} className="aw-btn-ghost">View all</Link>
      </div>
    </section>
  )
}

"use client"

import { useRef } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import ProductCard from "./ProductCard"

export default function ProductTrack({ products }: { products: any[] }) {
  const track = useRef<HTMLDivElement>(null)

  if (!products.length) return null

  function move(direction: number) {
    const node = track.current
    if (!node) return
    node.scrollBy({ left: direction * Math.max(node.clientWidth * 0.8, 240), behavior: "smooth" })
  }

  return (
    <div className="aw-slider">
      {products.length > 1 && (
        <button type="button" className="aw-slider-btn prev" aria-label="Previous products" onClick={() => move(-1)}>
          <ChevronLeft size={18} />
        </button>
      )}
      <div ref={track} className="aw-slider-track">
        {products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
      {products.length > 1 && (
        <button type="button" className="aw-slider-btn next" aria-label="Next products" onClick={() => move(1)}>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  )
}

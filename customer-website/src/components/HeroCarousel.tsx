"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import WaveRibbon from "./WaveRibbon"
import { Magnetic } from "./motion"
import StoreImage from "./StoreImage"

type Slide = {
  title?: string
  subtitle?: string
  cta?: string
  href?: string
  desktop_image?: string
  mobile_image?: string
}

function text(value?: string) {
  return (value || "").trim()
}

function hasCopy(slide: Slide) {
  return Boolean(text(slide.title) || text(slide.subtitle) || text(slide.cta))
}

function slideImage(slide: Slide) {
  return text(slide.desktop_image) || text(slide.mobile_image)
}

export default function HeroCarousel({ slides }: { slides: Slide[] }) {
  const configured = slides.filter((slide) => slideImage(slide) || hasCopy(slide))
  const items = configured.length ? configured : [{
    title: "Comfort Starts at Home.",
    subtitle: "Discover comfortable and beautiful nightwear for women, girls and kids.",
    cta: "Explore Collection",
    href: "/women",
  }]
  const loop = items.length > 1
  const trackItems = loop ? [items[items.length - 1], ...items, items[0]] : items
  const [position, setPosition] = useState(loop ? 1 : 0)
  const [animate, setAnimate] = useState(true)
  const [paused, setPaused] = useState(false)
  const heroRef = useRef<HTMLElement>(null)
  const index = loop ? (position - 1 + items.length) % items.length : 0
  const slide = items[index]
  const showCopy = hasCopy(slide)

  function go(next: number) {
    if (!loop) return
    setAnimate(true)
    setPosition(next)
  }

  useEffect(() => {
    if (!loop || paused) return
    const timer = window.setInterval(() => {
      setAnimate(true)
      setPosition((value) => value + 1)
    }, 5200)
    return () => window.clearInterval(timer)
  }, [loop, paused, items.length])

  useEffect(() => {
    if (animate) return
    const frame = requestAnimationFrame(() => setAnimate(true))
    return () => cancelAnimationFrame(frame)
  }, [animate, position])

  useEffect(() => {
    const node = heroRef.current
    if (!node) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    if (reduce.matches) return

    let frame = 0
    const update = () => {
      const rect = node.getBoundingClientRect()
      const progress = Math.min(1, Math.max(0, -rect.top / Math.max(rect.height, 1)))
      node.style.setProperty("--aw-parallax", `${progress * 22}px`)
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  function onTrackEnd() {
    if (!loop) return
    if (position === 0) {
      setAnimate(false)
      setPosition(items.length)
    } else if (position === items.length + 1) {
      setAnimate(false)
      setPosition(1)
    }
  }

  return (
    <section
      ref={heroRef}
      className={`aw-hero ${showCopy ? "" : "is-plain"}`}
      aria-label="Homepage hero"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="aw-hero-stage">
        <div
          className={`aw-hero-track ${animate ? "" : "is-jump"}`}
          style={{
            width: `${trackItems.length * 100}%`,
            transform: `translate3d(-${(position / trackItems.length) * 100}%, 0, 0)`,
            ["--aw-hero-count" as string]: String(trackItems.length),
          }}
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget) onTrackEnd()
          }}
        >
          {trackItems.map((item, slideIndex) => (
            <div key={`${slideIndex}-${slideImage(item) || item.title || "slide"}`} className="aw-hero-slide">
              {item.desktop_image && (
                <StoreImage src={item.desktop_image} alt={text(item.title) || "AutoWave Clothes nightwear"} className="aw-hero-photo hidden md:block" sizes="100vw" priority={slideIndex <= 1} />
              )}
              {(item.mobile_image || item.desktop_image) && (
                <StoreImage src={String(item.mobile_image || item.desktop_image)} alt={text(item.title) || "AutoWave Clothes nightwear"} className="aw-hero-photo md:hidden" sizes="100vw" priority={slideIndex <= 1} />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="aw-hero-light" />
      <div className="aw-hero-inner">
        {showCopy && (
          <div className="aw-hero-copy" key={index}>
            <p className="aw-kicker">AutoWave Clothes</p>
            {text(slide.title) && <h1>{text(slide.title)}</h1>}
            {text(slide.subtitle) && <p>{text(slide.subtitle)}</p>}
            {text(slide.cta) && <Magnetic className="mt-6 inline-flex"><Link href={text(slide.href) || "/women"} className="aw-btn">{text(slide.cta)}</Link></Magnetic>}
          </div>
        )}
      </div>
      {loop && (
        <>
          <button type="button" className="aw-hero-nav is-prev" aria-label="Previous slide" onClick={() => go(position - 1)}><ChevronLeft size={18} /></button>
          <button type="button" className="aw-hero-nav is-next" aria-label="Next slide" onClick={() => go(position + 1)}><ChevronRight size={18} /></button>
          <div className="aw-hero-dots">
            {items.map((_, slideIndex) => (
              <button
                key={slideIndex}
                type="button"
                aria-label={`Load slide ${slideIndex + 1} of ${items.length}`}
                className={slideIndex === index ? "is-active" : ""}
                onClick={() => go(slideIndex + 1)}
              />
            ))}
          </div>
        </>
      )}
      <WaveRibbon className="aw-hero-waves" />
    </section>
  )
}

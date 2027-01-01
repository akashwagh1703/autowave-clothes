import Image from "next/image"

function canOptimize(src: string) {
  return src.startsWith("/") || /^https?:\/\/(localhost|127\.0\.0\.1):9000\//.test(src)
}

export default function StoreImage({
  src,
  alt,
  className,
  sizes,
  priority = false,
  fill = true,
  width,
  height,
}: {
  src: string
  alt: string
  className?: string
  sizes?: string
  priority?: boolean
  fill?: boolean
  width?: number
  height?: number
}) {
  if (!src) return null

  if (!canOptimize(src)) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "low"}
      />
    )
  }

  if (fill) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes || "100vw"}
        priority={priority}
        className={className}
      />
    )
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={width || 800}
      height={height || 1000}
      sizes={sizes}
      priority={priority}
      className={className}
    />
  )
}

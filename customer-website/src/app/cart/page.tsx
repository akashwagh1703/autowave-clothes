"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import BrandLoader from "@/components/BrandLoader"
import { useCommerce } from "@/components/CommerceProvider"

export default function CartPage() {
  const router = useRouter()
  const { openCart } = useCommerce()

  useEffect(() => {
    openCart()
    router.replace("/")
  }, [openCart, router])

  return <BrandLoader />
}

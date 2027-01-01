"use client"

import Link from "next/link"
import { MapPin } from "lucide-react"
import { useEffect, useState } from "react"
import { api, getToken } from "@/lib/api"

type Place = { city: string; pincode: string; label?: string }

export default function HeaderLocation() {
  const [place, setPlace] = useState<Place | null>(null)

  async function load() {
    if (!getToken()) {
      setPlace(null)
      return
    }
    try {
      const res = await api("/addresses")
      const rows = res.data || []
      const current = rows.find((row: any) => row.is_default) || rows[0]
      setPlace(current ? { city: current.city, pincode: current.pincode, label: current.label } : null)
    } catch {
      setPlace(null)
    }
  }

  useEffect(() => {
    load()
    const refresh = () => load()
    window.addEventListener("aw-auth", refresh)
    window.addEventListener("aw-address", refresh)
    return () => {
      window.removeEventListener("aw-auth", refresh)
      window.removeEventListener("aw-address", refresh)
    }
  }, [])

  if (!place) return null

  return (
    <Link href="/account" className="aw-header-location" title={`${place.label || "Default"} · ${place.city} ${place.pincode}`}>
      <MapPin size={14} />
      <span>{place.city} {place.pincode}</span>
    </Link>
  )
}

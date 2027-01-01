import { api } from "@/lib/api"
import { isIndianPincode } from "@/lib/validators"

export type PincodePlace = {
  pincode: string
  city: string
  state: string
  country: string
  area?: string
  areas?: string[]
}

export async function lookupPincode(pincode: string): Promise<PincodePlace> {
  if (!isIndianPincode(pincode)) {
    throw new Error("Enter a valid 6-digit Indian PIN code.")
  }
  const res = await api(`/storefront/pincode/${pincode}`)
  return res.data
}

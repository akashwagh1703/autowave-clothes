import type { StoreInfo } from "./store"

export const rupees = (value: number) => `\u20b9${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

export function shippingText({ shippingFee, freeAbove }: StoreInfo) {
  if (shippingFee === null || freeAbove === null) return "Shipping is shown at checkout."
  if (shippingFee === 0 || freeAbove === 0) return "Complimentary shipping on every order."
  return `Shipping ${rupees(shippingFee)}, complimentary from ${rupees(freeAbove)}.`
}

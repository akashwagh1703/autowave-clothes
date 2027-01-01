export function digitsOnly(value: string) {
  return value.replace(/\D/g, "")
}

export function normalizeIndianMobile(value: string) {
  let digits = digitsOnly(value)
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2)
  return digits
}

export function mobileInput(value: string) {
  return digitsOnly(value).slice(0, 10)
}

export function otpInput(value: string) {
  return digitsOnly(value).slice(0, 6)
}

export function pinInput(value: string) {
  const digits = digitsOnly(value).slice(0, 6)
  return digits.startsWith("0") ? digits.slice(1) : digits
}

export function personNameInput(value: string) {
  return value.replace(/[^A-Za-z .'-]/g, "").replace(/\s{2,}/g, " ").slice(0, 80)
}

export function placeNameInput(value: string) {
  return value.replace(/[^A-Za-z .'-]/g, "").replace(/\s{2,}/g, " ").slice(0, 80)
}

export function addressInput(value: string) {
  return value.replace(/[^A-Za-z0-9\s,./#()-]/g, "").slice(0, 180)
}

export function couponInput(value: string) {
  return value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 40).toUpperCase()
}

export function priceInput(value: string) {
  return digitsOnly(value).slice(0, 4)
}

export function isIndianMobile(value: string) {
  return /^[6-9]\d{9}$/.test(normalizeIndianMobile(value))
}

export function isIndianPincode(value: string) {
  return /^[1-9]\d{5}$/.test(value.trim())
}

export function isOtp(value: string) {
  return /^\d{6}$/.test(value.trim())
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function requiredText(value: string, min = 2) {
  return value.trim().length >= min
}

export function isPersonName(value: string) {
  const clean = value.trim()
  return clean.length >= 2 && clean.length <= 80 && /^[A-Za-z][A-Za-z .'-]*$/.test(clean)
}

export function isPlaceName(value: string) {
  const clean = value.trim()
  return clean.length >= 2 && clean.length <= 80 && /^[A-Za-z][A-Za-z .'-]*$/.test(clean)
}

export function isCataloguePrice(value: string, min = 399, max = 1599) {
  if (!value) return true
  if (!/^\d+$/.test(value)) return false
  const amount = Number(value)
  return amount >= min && amount <= max
}

export const INDIA_DIAL_CODE = "+91"

export function formatIndianMobile(value?: string | null) {
  const digits = String(value || "").replace(/\D/g, "")
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits
  return local ? `${INDIA_DIAL_CODE} ${local}` : ""
}

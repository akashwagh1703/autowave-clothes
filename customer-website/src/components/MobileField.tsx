"use client"

import { mobileInput } from "@/lib/validators"
import { INDIA_DIAL_CODE } from "@/lib/phone"

export default function MobileField({
  value,
  onChange,
  invalid = false,
  placeholder = "10-digit mobile number",
  readOnly = false,
  autoFocus = false,
  id,
}: {
  value: string
  onChange?: (value: string) => void
  invalid?: boolean
  placeholder?: string
  readOnly?: boolean
  autoFocus?: boolean
  id?: string
}) {
  return (
    <div className={`aw-mobile-field ${invalid ? "is-invalid" : ""} ${readOnly ? "is-readonly" : ""}`}>
      <span>{INDIA_DIAL_CODE}</span>
      <input
        id={id}
        className="aw-input"
        inputMode="numeric"
        autoComplete="tel"
        maxLength={10}
        placeholder={placeholder}
        value={value}
        readOnly={readOnly}
        autoFocus={autoFocus}
        onChange={(event) => onChange?.(mobileInput(event.target.value))}
      />
    </div>
  )
}

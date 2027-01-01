"use client"

import { useEffect, useRef, useState } from "react"
import { lookupPincode } from "@/lib/pincode"
import { addressInput, isIndianMobile, isIndianPincode, isPersonName, isPlaceName, normalizeIndianMobile, personNameInput, pinInput, placeNameInput, requiredText } from "@/lib/validators"
import { ProgressButton } from "@/components/motion"
import MobileField from "@/components/MobileField"

export type AddressFormValue = {
  id?: number
  label: string
  recipient_name: string
  mobile: string
  alternate_mobile: string
  line1: string
  line2: string
  landmark: string
  city: string
  state: string
  pincode: string
  country: string
  is_default: boolean
}

export const emptyAddress = (mobile = "", recipient = ""): AddressFormValue => ({
  label: "Home",
  recipient_name: recipient,
  mobile,
  alternate_mobile: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  country: "India",
  is_default: false,
})

const LABELS = ["Home", "Office", "Other"] as const

export default function AddressForm({
  value,
  submitLabel = "Save address",
  onSubmit,
  onCancel,
}: {
  value: AddressFormValue
  submitLabel?: string
  onSubmit: (value: AddressFormValue) => Promise<void>
  onCancel?: () => void
}) {
  const [form, setForm] = useState({ ...emptyAddress(), ...value, alternate_mobile: value.alternate_mobile || "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pinNote, setPinNote] = useState("")
  const [looking, setLooking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [areas, setAreas] = useState<string[]>([])
  const lookupId = useRef(0)
  const formRef = useRef<HTMLFormElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setForm({ ...emptyAddress(), ...value, alternate_mobile: value.alternate_mobile || "" })
    setAreas([])
    setPinNote("")
    setErrors({})
  }, [value.id, value.label, value.pincode, value.line1, value.recipient_name, value.mobile, value.alternate_mobile])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      nameRef.current?.focus()
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }, 40)
    return () => window.clearTimeout(timer)
  }, [value.id])

  function fieldError(key: keyof AddressFormValue, current = form) {
    const text = String(current[key] ?? "")
    if (key === "recipient_name" && !isPersonName(text)) return "Enter the recipient name using letters only."
    if (key === "mobile" && !isIndianMobile(text)) return "Enter a valid 10-digit Indian mobile number."
    if (key === "alternate_mobile" && text && !isIndianMobile(text)) return "Enter a valid 10-digit Indian mobile number."
    if (key === "alternate_mobile" && text && normalizeIndianMobile(text) === normalizeIndianMobile(current.mobile)) return "Use a different number from the delivery mobile."
    if (key === "line1" && !requiredText(text, 5)) return "Enter the house, street or office address."
    if (key === "city" && !isPlaceName(text)) return "Enter the city using letters only."
    if (key === "state" && !isPlaceName(text)) return "Enter the state using letters only."
    if (key === "country" && !isPlaceName(text)) return "Enter the country using letters only."
    if (key === "pincode" && !isIndianPincode(text)) return "Enter a valid 6-digit Indian PIN code."
    return ""
  }

  async function fillFromPin(pincode: string) {
    if (!isIndianPincode(pincode)) return
    const requestId = lookupId.current + 1
    lookupId.current = requestId
    setLooking(true)
    setPinNote("")
    try {
      const place = await lookupPincode(pincode)
      if (lookupId.current !== requestId) return
      const nextAreas = (place.areas || []).filter(Boolean)
      setAreas(nextAreas)
      setForm((current) => ({
        ...current,
        pincode,
        city: place.city || current.city,
        state: place.state || current.state,
        country: place.country || "India",
      }))
      setPinNote(`PIN ${pincode} is ${place.city}, ${place.state}, ${place.country}. Choose the locality, then enter the house or office details.`)
    } catch (err: any) {
      if (lookupId.current !== requestId) return
      setAreas([])
      setPinNote(err.message || "Unable to look up this PIN code. Enter city, state and country yourself.")
    } finally {
      if (lookupId.current === requestId) setLooking(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    ;(["recipient_name", "mobile", "alternate_mobile", "line1", "pincode", "city", "state", "country"] as const).forEach((key) => {
      const error = fieldError(key)
      if (error) next[key] = error
    })
    setErrors(next)
    if (Object.keys(next).length) {
      const first = Object.keys(next)[0]
      formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"]`)?.focus()
      return
    }
    setBusy(true)
    try {
      await onSubmit({
        ...form,
        mobile: normalizeIndianMobile(form.mobile),
        alternate_mobile: form.alternate_mobile ? normalizeIndianMobile(form.alternate_mobile) : "",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={save} className="aw-address-card aw-address-form">
      <div className="aw-address-form-head">
        <h3>{value.id ? "Edit address" : "Add a new address"}</h3>
        <p>Recipient name starts with your profile name. Add an alternate mobile if someone else may receive the parcel.</p>
      </div>
      <div className="aw-address-labels">
        {LABELS.map((label) => (
          <button key={label} type="button" className={`aw-chip ${form.label === label ? "is-active" : ""}`} onClick={() => setForm({ ...form, label })}>
            {label}
          </button>
        ))}
      </div>
      <div className="aw-address-grid">
        <label className="aw-address-field is-wide" data-field="recipient_name">
          <span>Recipient name</span>
          <input
            ref={nameRef}
            className={`aw-input ${errors.recipient_name ? "is-invalid" : ""}`}
            value={form.recipient_name}
            autoComplete="name"
            autoFocus
            onChange={(e) => setForm({ ...form, recipient_name: personNameInput(e.target.value) })}
          />
          {errors.recipient_name && <span className="aw-field-error" role="alert">{errors.recipient_name}</span>}
        </label>
        <label className="aw-address-field" data-field="mobile">
          <span>Mobile</span>
          <MobileField id="address-mobile" value={form.mobile} invalid={Boolean(errors.mobile)} onChange={(mobile) => setForm({ ...form, mobile })} />
          {errors.mobile && <span className="aw-field-error" role="alert">{errors.mobile}</span>}
        </label>
        <label className="aw-address-field" data-field="alternate_mobile">
          <span>Alternate mobile</span>
          <MobileField id="address-alternate-mobile" value={form.alternate_mobile} invalid={Boolean(errors.alternate_mobile)} placeholder="Optional number" onChange={(alternate_mobile) => setForm({ ...form, alternate_mobile })} />
          {errors.alternate_mobile && <span className="aw-field-error" role="alert">{errors.alternate_mobile}</span>}
        </label>
        <label className="aw-address-field" data-field="pincode">
          <span>PIN code</span>
          <input
            className={`aw-input ${errors.pincode ? "is-invalid" : ""}`}
            value={form.pincode}
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            placeholder="6-digit PIN"
            onChange={(e) => {
              const pincode = pinInput(e.target.value)
              setForm({ ...form, pincode })
              setPinNote("")
              if (pincode.length !== 6) setAreas([])
              if (pincode.length === 6) fillFromPin(pincode)
            }}
          />
          {looking && <span className="text-xs text-[var(--aw-muted)]">Looking up city and state...</span>}
          {pinNote && <span className="text-xs text-[var(--aw-muted)]">{pinNote}</span>}
          {errors.pincode && <span className="aw-field-error" role="alert">{errors.pincode}</span>}
        </label>
        {areas.length > 0 && (
          <label className="aw-address-field is-wide">
            <span>Locality from PIN</span>
            <select
              className="aw-input"
              value={areas.includes(form.line2) ? form.line2 : ""}
              onChange={(e) => setForm({ ...form, line2: e.target.value || form.line2 })}
            >
              <option value="">Select locality</option>
              {areas.map((area) => <option key={area} value={area}>{area}</option>)}
            </select>
          </label>
        )}
        <label className="aw-address-field is-wide" data-field="line1">
          <span>Address</span>
          <input className={`aw-input ${errors.line1 ? "is-invalid" : ""}`} value={form.line1} autoComplete="street-address" maxLength={180} placeholder="House or office number, street" onChange={(e) => setForm({ ...form, line1: addressInput(e.target.value) })} />
          {errors.line1 && <span className="aw-field-error" role="alert">{errors.line1}</span>}
        </label>
        <label className="aw-address-field">
          <span>Address line 2</span>
          <input className="aw-input" value={form.line2} maxLength={180} onChange={(e) => setForm({ ...form, line2: addressInput(e.target.value) })} />
        </label>
        <label className="aw-address-field">
          <span>Landmark</span>
          <input className="aw-input" value={form.landmark} maxLength={120} onChange={(e) => setForm({ ...form, landmark: addressInput(e.target.value) })} />
        </label>
        <label className="aw-address-field" data-field="city">
          <span>City</span>
          <input className={`aw-input ${errors.city ? "is-invalid" : ""}`} value={form.city} autoComplete="address-level2" onChange={(e) => setForm({ ...form, city: placeNameInput(e.target.value) })} />
          {errors.city && <span className="aw-field-error" role="alert">{errors.city}</span>}
        </label>
        <label className="aw-address-field" data-field="state">
          <span>State</span>
          <input className={`aw-input ${errors.state ? "is-invalid" : ""}`} value={form.state} autoComplete="address-level1" onChange={(e) => setForm({ ...form, state: placeNameInput(e.target.value) })} />
          {errors.state && <span className="aw-field-error" role="alert">{errors.state}</span>}
        </label>
        <label className="aw-address-field" data-field="country">
          <span>Country</span>
          <input className={`aw-input ${errors.country ? "is-invalid" : ""}`} value={form.country} autoComplete="country-name" onChange={(e) => setForm({ ...form, country: placeNameInput(e.target.value) })} />
          {errors.country && <span className="aw-field-error" role="alert">{errors.country}</span>}
        </label>
      </div>
      <label className="aw-check-row">
        <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
        Use as default delivery address
      </label>
      <div className="aw-address-form-actions">
        <ProgressButton className="aw-btn" busy={busy}>{busy ? "Saving..." : submitLabel}</ProgressButton>
        {onCancel && <button type="button" className="aw-btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

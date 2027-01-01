"use client"

import { useState } from "react"
import { Send } from "lucide-react"
import { api } from "@/lib/api"
import { isEmail } from "@/lib/validators"

export default function NewsletterForm() {
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [invalid, setInvalid] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!isEmail(email)) {
      setInvalid(true)
      setMessage("Enter a valid email address.")
      return
    }
    setInvalid(false)
    try {
      await api("/storefront/newsletter", { method: "POST", body: JSON.stringify({ email }) })
      setMessage("Thank you. We will share nightwear updates.")
      setEmail("")
    } catch (err: any) {
      setMessage(err.message || "Unable to subscribe")
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <div className="flex flex-col sm:flex-row gap-2">
        <label className="sr-only" htmlFor="newsletter-email">Email</label>
        <input id="newsletter-email" type="email" maxLength={120} className={`aw-input ${invalid ? "is-invalid" : ""}`} placeholder="Email address" value={email} onChange={(e) => { setEmail(e.target.value); setInvalid(false) }} />
        <button className="aw-btn"><Send size={16} /> Subscribe</button>
      </div>
      {message && <p className={`aw-alert ${invalid || message.toLowerCase().includes("unable") || message.toLowerCase().includes("valid") ? "is-error" : "is-ok"}`} role={invalid ? "alert" : "status"}>{message}</p>}
    </form>
  )
}

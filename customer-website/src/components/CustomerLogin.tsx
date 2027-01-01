"use client"

import { useEffect, useRef, useState } from "react"
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  linkWithPhoneNumber,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
} from "firebase/auth"
import { api } from "@/lib/api"
import MobileField from "@/components/MobileField"
import { ProgressButton } from "@/components/motion"
import { firebaseAuth, firebaseError, loadAuthSettings, type PublicAuthSettings } from "@/lib/firebase"
import { isIndianMobile, isOtp, isPersonName, normalizeIndianMobile, otpInput, personNameInput } from "@/lib/validators"

type Mode = "login" | "mobile"

export default function CustomerLogin({
  mode = "login",
  onLoggedIn,
}: {
  mode?: Mode
  onLoggedIn: (user: any) => Promise<void> | void
}) {
  const recaptchaRef = useRef<HTMLDivElement>(null)
  const verifierRef = useRef<RecaptchaVerifier | null>(null)
  const confirmRef = useRef<ConfirmationResult | null>(null)
  const [settings, setSettings] = useState<PublicAuthSettings | null>(null)
  const [view, setView] = useState<"choose" | "email" | "register" | "reset" | "phone" | "otp">(mode === "mobile" ? "phone" : "choose")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [mobile, setMobile] = useState("")
  const [otp, setOtp] = useState("")

  useEffect(() => {
    loadAuthSettings().then(setSettings).catch((err) => setError(err.message || "Unable to load login."))
  }, [])

  useEffect(() => () => {
    verifierRef.current?.clear()
    verifierRef.current = null
  }, [])

  async function finish(idToken: string, displayName?: string) {
    const path = mode === "mobile" ? "/auth/customer/firebase/mobile" : "/auth/customer/firebase"
    const res = await api(path, { method: "POST", body: JSON.stringify({ id_token: idToken, name: displayName || undefined }) })
    if (mode !== "mobile") localStorage.setItem("aw_customer_token", res.data.token)
    window.dispatchEvent(new Event("aw-auth"))
    await onLoggedIn(res.data.user)
  }

  async function withBusy(work: () => Promise<void>) {
    setBusy(true)
    setError("")
    setMessage("")
    try {
      await work()
    } catch (err) {
      setError(firebaseError(err))
    } finally {
      setBusy(false)
    }
  }

  function recaptcha() {
    if (!settings) throw new Error("Customer login is not available yet.")
    const auth = firebaseAuth(settings)
    if (!recaptchaRef.current) throw new Error("Unable to start mobile verification.")
    verifierRef.current?.clear()
    verifierRef.current = new RecaptchaVerifier(auth, recaptchaRef.current, { size: "invisible" })
    return { auth, verifier: verifierRef.current }
  }

  if (!settings) {
    return <p className="text-sm text-[var(--aw-muted)]">{error || "Loading login..."}</p>
  }

  if (!settings.enabled) {
    return <p className="aw-alert is-error" role="alert">Customer login is not available yet.</p>
  }

  const methods = settings.methods

  return (
    <div className="space-y-3">
      {mode === "login" && view === "choose" && (
        <>
          <p className="text-sm text-[var(--aw-muted)]">If you already have orders, login with the same mobile number.</p>
          {methods.google && (
            <ProgressButton className="aw-btn w-full" busy={busy} onClick={() => withBusy(async () => {
              const auth = firebaseAuth(settings)
              const result = await signInWithPopup(auth, new GoogleAuthProvider())
              await finish(await result.user.getIdToken(), result.user.displayName || undefined)
            })}>Continue with Google</ProgressButton>
          )}
          {methods.phone && <button type="button" className="aw-btn-secondary w-full" onClick={() => { setView("phone"); setError("") }}>Login with mobile OTP</button>}
          {methods.email && <button type="button" className="aw-btn-ghost w-full" onClick={() => { setView("email"); setError("") }}>Login with email</button>}
        </>
      )}

      {(view === "email" || view === "register") && methods.email && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          withBusy(async () => {
            const auth = firebaseAuth(settings)
            if (view === "register") {
              if (name && !isPersonName(name)) throw new Error("Enter your name using letters only.")
              const created = await createUserWithEmailAndPassword(auth, email.trim(), password)
              if (methods.email_verification) {
                await sendEmailVerification(created.user)
                await signOut(auth)
                setView("email")
                setMessage("Check your email and verify the address, then login.")
                return
              }
              await finish(await created.user.getIdToken(), name.trim() || undefined)
              return
            }
            const signed = await signInWithEmailAndPassword(auth, email.trim(), password)
            if (methods.email_verification && !signed.user.emailVerified) {
              await sendEmailVerification(signed.user)
              await signOut(auth)
              setMessage("Verify your email address, then login. A new verification email has been sent.")
              return
            }
            await finish(await signed.user.getIdToken())
          })
        }}>
          {view === "register" && <input className="aw-input" placeholder="Your name" value={name} onChange={(e) => setName(personNameInput(e.target.value))} />}
          <input className="aw-input" type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="aw-input" type="password" autoComplete={view === "register" ? "new-password" : "current-password"} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <ProgressButton className="aw-btn w-full" busy={busy}>{view === "register" ? "Create account" : "Login"}</ProgressButton>
          {view === "email" && <button type="button" className="aw-btn-ghost w-full" onClick={() => setView("register")}>Create an account</button>}
          {view === "email" && methods.password_reset && <button type="button" className="aw-btn-ghost w-full" onClick={() => setView("reset")}>Forgot password</button>}
          {mode === "login" && <button type="button" className="aw-btn-ghost w-full" onClick={() => setView("choose")}>Back</button>}
        </form>
      )}

      {view === "reset" && methods.password_reset && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          withBusy(async () => {
            await sendPasswordResetEmail(firebaseAuth(settings), email.trim())
            setMessage("If that email is registered, a password reset link has been sent.")
            setView("email")
          })
        }}>
          <input className="aw-input" type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          <ProgressButton className="aw-btn w-full" busy={busy}>Send reset link</ProgressButton>
          <button type="button" className="aw-btn-ghost w-full" onClick={() => setView("email")}>Back to login</button>
        </form>
      )}

      {(view === "phone" || mode === "mobile") && methods.phone && view !== "otp" && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          if (!isIndianMobile(mobile)) {
            setError("Enter a valid 10-digit Indian mobile number.")
            return
          }
          withBusy(async () => {
            const { auth, verifier } = recaptcha()
            const phone = "+91" + normalizeIndianMobile(mobile)
            await auth.authStateReady()
            if (mode === "mobile") {
              if (!auth.currentUser) throw new Error("Login again, then verify your mobile number.")
              confirmRef.current = await linkWithPhoneNumber(auth.currentUser, phone, verifier)
            } else {
              confirmRef.current = await signInWithPhoneNumber(auth, phone, verifier)
            }
            setOtp("")
            setView("otp")
            setMessage("Enter the OTP sent to your mobile number.")
          })
        }}>
          {mode === "mobile" && <p className="text-sm text-[var(--aw-muted)]">Verify an Indian mobile number before checkout. Delivery and order updates use this number.</p>}
          <MobileField value={mobile} invalid={Boolean(error)} onChange={(value) => { setMobile(value); setError("") }} />
          <ProgressButton className="aw-btn w-full" busy={busy}>{busy ? "Sending..." : "Send OTP"}</ProgressButton>
          {mode === "login" && <button type="button" className="aw-btn-ghost w-full" onClick={() => setView("choose")}>Back</button>}
        </form>
      )}

      {view === "otp" && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault()
          if (!isOtp(otp) || !confirmRef.current) {
            setError("Enter the 6-digit OTP.")
            return
          }
          withBusy(async () => {
            const result = await confirmRef.current!.confirm(otp.trim())
            await result.user.reload()
            await finish(await result.user.getIdToken(true))
          })
        }}>
          <input className="aw-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit OTP" value={otp} onChange={(e) => { setOtp(otpInput(e.target.value)); setError("") }} />
          <ProgressButton className="aw-btn w-full" busy={busy}>{busy ? "Checking..." : "Verify OTP"}</ProgressButton>
          <button type="button" className="aw-btn-ghost w-full" onClick={() => { setView("phone"); setOtp("") }}>Change number</button>
        </form>
      )}

      {mode === "mobile" && !methods.phone && <p className="aw-alert is-error" role="alert">Mobile verification is switched off. Please contact customer care.</p>}
      {message && <p className="text-sm text-[var(--aw-muted)]">{message}</p>}
      {error && <p className="aw-alert is-error" role="alert">{error}</p>}
      <div ref={recaptchaRef} id="aw-login-recaptcha" />
    </div>
  )
}

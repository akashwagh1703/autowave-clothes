import { initializeApp, getApps, type FirebaseApp } from "firebase/app"
import { getAuth, signOut, type Auth } from "firebase/auth"
import { api } from "@/lib/api"

export type AuthMethods = {
  google: boolean
  phone: boolean
  email: boolean
  email_verification: boolean
  password_reset: boolean
}

export type PublicAuthSettings = {
  enabled: boolean
  firebase: { apiKey: string; authDomain: string; projectId: string; appId: string } | null
  methods: AuthMethods
}

let cached: PublicAuthSettings | null = null

export async function loadAuthSettings(force = false): Promise<PublicAuthSettings> {
  if (cached && !force) return cached
  const res = await api("/storefront/auth")
  cached = res.data as PublicAuthSettings
  return cached
}

export function firebaseApp(settings: PublicAuthSettings): FirebaseApp {
  if (!settings.firebase) throw new Error("Customer login is not available yet.")
  return getApps()[0] || initializeApp(settings.firebase)
}

export function firebaseAuth(settings: PublicAuthSettings): Auth {
  return getAuth(firebaseApp(settings))
}

export async function signOutCustomer() {
  try {
    const settings = await loadAuthSettings()
    if (!settings.firebase) return
    await signOut(firebaseAuth(settings))
  } catch {
    // Laravel logout still continues if Firebase is already signed out.
  }
}

export function firebaseError(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : ""
  const map: Record<string, string> = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-not-found": "No account was found for that email.",
    "auth/wrong-password": "The email or password is not correct.",
    "auth/invalid-credential": "The email or password is not correct.",
    "auth/email-already-in-use": "That email is already registered. Login instead.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/popup-closed-by-user": "Google login was closed before it finished.",
    "auth/popup-blocked": "Allow the Google login popup, then try again.",
    "auth/invalid-verification-code": "Enter the 6-digit OTP.",
    "auth/code-expired": "That OTP has expired. Request a new one.",
    "auth/missing-phone-number": "Enter a valid 10-digit Indian mobile number.",
    "auth/invalid-phone-number": "Enter a valid 10-digit Indian mobile number.",
    "auth/captcha-check-failed": "Mobile verification could not start. Please try again.",
    "auth/invalid-app-credential": "Firebase blocked this phone login from the current website address. For a real SMS on this computer, open http://127.0.0.1:3000. On localhost, use a Firebase test phone number.",
    "auth/operation-not-allowed": "Phone SMS is not allowed yet. In Firebase, enable Phone login and allow India in the SMS region policy.",
    "auth/credential-already-in-use": "This mobile number is already used by another login.",
    "auth/provider-already-linked": "This mobile number is already verified on this login.",
    "auth/account-exists-with-different-credential": "That email is already used with another login method.",
  }
  if (code && map[code]) return map[code]
  if (error instanceof Error && error.message) return error.message
  return "Unable to login. Please try again."
}

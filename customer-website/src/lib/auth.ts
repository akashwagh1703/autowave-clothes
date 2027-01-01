export const WISHLIST_LOGIN_FLASH = "Please login to use your wishlist."

export function isCustomerLoggedIn() {
  if (typeof window === "undefined") return false
  return Boolean(localStorage.getItem("aw_customer_token"))
}

export function redirectToLogin(
  router: { push: (href: string) => void },
  message = WISHLIST_LOGIN_FLASH,
  next = "/wishlist",
) {
  sessionStorage.setItem("aw_flash", message)
  sessionStorage.setItem("aw_after_login", next)
  router.push("/account?reason=wishlist")
}

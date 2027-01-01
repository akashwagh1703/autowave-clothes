# Authentication Flow

## Customers

1. Admin saves Firebase keys and login methods in Admin → Login settings.
2. The customer website signs in with Google, email and password, or Firebase mobile OTP.
3. The website sends the Firebase ID token to `POST /api/v1/auth/customer/firebase`.
4. The API verifies the token, creates or links the local customer, and issues a Sanctum token.
5. Google or email login must verify an Indian mobile number before checkout.

Account matching uses Firebase UID, then a verified mobile number, then a verified email. A customer login is never attached to an admin or vendor account. Existing customers keep their orders when they login with the same verified mobile number.

Customer login stays closed until Admin saves the Firebase web keys and switches Firebase on. In the Firebase console, enable Google, Email/Password and Phone, and add the store domains to Authorized domains.

## Admin and vendor

Admin and vendor users sign in with email and password. Tokens are issued with the matching ability. Vendor login also requires an active vendor record.

## Authorization

- Customer routes require `user.type:customer`
- Admin routes require `user.type:admin`
- Vendor routes require `user.type:vendor`
- Vendor queries always scope by the authenticated vendor identity

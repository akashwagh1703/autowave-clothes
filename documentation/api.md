# API Overview

Base URL: `/api/v1`

Success envelope:

```json
{ "success": true, "message": "Data fetched successfully", "data": {}, "meta": {} }
```

## Public

- `GET /health`
- `GET /storefront/auth`
- `POST /auth/customer/firebase`
- `POST /auth/admin/login`
- `POST /auth/vendor/login`
- `GET /storefront/*`
- Cart endpoints with `X-Guest-Token`

## Customer

Bearer token required.

- `POST /auth/customer/firebase/mobile` to verify a mobile number after Google or email login
- Addresses, checkout, payment verification, orders, invoices, returns, wishlist
- `GET|POST /support`, `GET /support/{id}`, `POST /support/{id}/messages`: the customer's conversations with AutoWave
- Notifications for the authenticated user

Public store data includes `GET /storefront/settings` (always with the live shipping rates), `GET /storefront/offers` (live coupons chosen in Store settings) and `GET /storefront/seo?path=`.

## Portal lists

Lists accept `q`, `from`, `to`, `sort`, `dir=asc|desc`, `page` and `per_page` (5 to 100), plus their own filters. `meta` returns `current_page`, `last_page`, `per_page` and `total`. Admin routes are grouped by permission in `routes/api.php`.

## Admin

- Dashboard, catalogue, vendors, settings, media, orders, reports, logs
- `GET|PUT /admin/login-settings`: Firebase customer login keys and methods
- `GET /admin/orders?stage=`: filter by review stage
- `POST /admin/orders/{id}/assign` with `{ items: [{ order_item_id, vendor_id }], instructions }`
- `POST /admin/supplier-orders/{id}/approve|withdraw|reassign|confirm-dispatch|deliver`
- `GET|POST /admin/messages`, `POST /admin/messages/{id}/messages`, `POST /admin/messages/{id}/close`
- Product CSV import/template, SEO CRUD, review moderation

## Vendor

- `GET /vendor/agreement`, `POST /vendor/agreement/accept`: read and accept the current vendor terms. Orders, stock, messages and settlements stay closed until then.
- Dashboard, assigned orders, accept/reject, packing (only after Admin approval), dispatch, settlements, profile
- `GET|POST /vendor/messages`, `POST /vendor/messages/{id}/messages`: conversations with AutoWave
- `PUT /vendor/stock` with `{ items: [{ id, quantity }] }`: saves all rows or none


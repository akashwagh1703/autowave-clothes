# Testing

Backend:

```
cd backend-api
php artisan test
```

Covered checks include health, Firebase customer login, customer/admin isolation, vendor order isolation, storefront supplier leakage, webhook idempotency, and authenticated notification listing. `PortalOperationsTest` covers the Customer, Admin and vendor order flow, conversations, what customers and vendors may see, refunds, returns, settlements, stock, imports, list filters, settings and permissions.

Tests use in-memory SQLite and never touch the real database.

Frontend production builds:

```
cd customer-website && npm run build
cd admin-portal && npm run build
cd vendor-portal && npm run build
```

Run `npx oxlint` in `admin-portal` and `vendor-portal` to check the portal code.

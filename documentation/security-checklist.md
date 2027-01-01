# Security Checklist

- Secrets stay in environment files, not source control
- Customer APIs never return supplier names, IDs, or costs
- Vendor APIs scope every record by authenticated vendor ID
- Customer login is verified with a Firebase ID token before a Sanctum token is issued
- Payment success is verified on the backend
- Webhook events are stored uniquely for idempotency
- Uploads validate MIME type and size
- Admin and vendor portals send `noindex,nofollow`
- Production responses hide stack traces

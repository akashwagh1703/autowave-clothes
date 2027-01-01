# AutoWave Clothes

Single-brand nightwear ecommerce platform for women, girls and kids. Selling prices are ₹399 to ₹1,599.

## Applications

- `customer-website` — Next.js storefront
- `admin-portal` — React + Vite administration
- `vendor-portal` — React + Vite supplier fulfilment
- `portal-ui` — design system and shared screens for both portals. It has no build of its own, but must sit next to `admin-portal` and `vendor-portal` when either is built
- `backend-api` — Laravel 13 REST API
- `deployment` — Docker / Nginx
- `documentation` — architecture and operating guides

## Git branches

- `development` — day-to-day work
- `release` — candidate production build
- `v1.0` — frozen shipped snapshot
- `master` — production

See `documentation/live-deployment.md` for the live DigitalOcean plan and `deployment/` for the server files.

## Local development

1. Copy environment files and keep secrets out of git.
2. Start MinIO on `127.0.0.1:9000`.
3. Windows: `powershell -ExecutionPolicy Bypass -File start-local.ps1` starts everything, with PHP OPcache on.

To start services by hand, run `php artisan serve` in `backend-api` and `npm run dev` in each application. Use `http://127.0.0.1:8000` for the API address in the `.env` files. On Windows, `localhost` can add up to two seconds to each request.

Default local URLs:

- Storefront: http://localhost:3000
- Admin: http://localhost:5173
- Vendor: http://localhost:5174
- API: http://localhost:8000/api/v1/health

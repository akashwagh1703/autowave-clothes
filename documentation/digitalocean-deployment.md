# DigitalOcean deployment plan

The live plan and server files are in `documentation/live-deployment.md` and `deployment/`.

This plan deploys AutoWave Clothes from `https://github.com/akashwagh1703/autowave-clothes.git`.

Use one Git repository. `admin-portal` and `vendor-portal` both import `portal-ui` from the folder next to them.

## Branches

| Branch | Use |
| --- | --- |
| `development` | Day-to-day work and local testing |
| `release` | Candidate build for a production deploy |
| `v1.0` | Frozen snapshot of a shipped version |
| `master` | Code currently intended for production |

Work on `development`. Merge to `release` when a build is ready. After a successful production deploy, copy that commit to `v1.0` and `master`.

## What to create on DigitalOcean

Region: Bengaluru (`BLR1`).

1. Ubuntu 24.04 Droplet, 4 GB RAM, for Nginx, PHP-FPM, Node.js, the queue worker, and the scheduler.
2. Managed PostgreSQL database named `autowave_clothes`.
3. Spaces bucket for product images and other public media. Enable the CDN if you want image URLs on the Spaces CDN host.
4. Domain DNS records for four hosts:
   - Storefront, for example `www.example.com` or the apex domain
   - API, for example `api.example.com`
   - Admin, for example `admin.example.com`
   - Vendor, for example `vendor.example.com`

Replace `example.com` with the real domain before go-live.

## Server software

On the Droplet install:

- Nginx
- PHP 8.3 with `php-fpm`, `pgsql`, `mbstring`, `xml`, `curl`, `zip`, `bcmath`, `gd` or `imagick`
- Composer
- Node.js 22
- Supervisor or systemd units for the queue worker and scheduler
- Certbot for HTTPS

Do not install Redis. Queue and cache use the database.

## First clone and environment

```bash
sudo mkdir -p /var/www
sudo git clone -b master https://github.com/akashwagh1703/autowave-clothes.git /var/www/autowave-clothes
cd /var/www/autowave-clothes
```

Create environment files on the server. Never commit them.

`backend-api/.env` must include:

- `APP_ENV=production`
- `APP_DEBUG=false`
- a new `APP_KEY` from `php artisan key:generate`
- `APP_URL=https://api.example.com`
- Managed PostgreSQL host, database, user, password
- `DB_SSLMODE=require`
- `FILESYSTEM_DISK=s3`
- Spaces key, secret, region, bucket, endpoint, and public URL
- `AWS_USE_PATH_STYLE_ENDPOINT=false` for Spaces unless the bucket endpoint requires path style
- `FRONTEND_CUSTOMER_URL`, `FRONTEND_ADMIN_URL`, `FRONTEND_VENDOR_URL` as the HTTPS storefront, admin, and vendor origins
- `PAYMENTS_ALLOW_LOCAL_SANDBOX=false`

`customer-website/.env.production`:

```
NEXT_PUBLIC_API_URL=https://api.example.com/api/v1
NEXT_PUBLIC_SITE_URL=https://www.example.com
NEXT_PUBLIC_BRAND_NAME=AutoWave Clothes
```

`admin-portal/.env.production` and `vendor-portal/.env.production`:

```
VITE_API_URL=https://api.example.com/api/v1
```

Vite reads `VITE_API_URL` at build time. Rebuild the portals after changing the API URL.

Firebase web keys stay in Admin → Login settings, not in `.env`.

## Build and migrate

```bash
cd /var/www/autowave-clothes/backend-api
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan storage:link
php artisan config:cache
php artisan route:cache

cd /var/www/autowave-clothes/customer-website
npm ci
npm run build

cd /var/www/autowave-clothes/admin-portal
npm ci
npm run build

cd /var/www/autowave-clothes/vendor-portal
npm ci
npm run build
```

Do not run `php artisan db:seed` in production. Create the first admin account manually.

If the current local catalogue and orders should move, dump the local PostgreSQL database and restore it into Managed PostgreSQL, then copy MinIO objects into Spaces and update stored media URLs.

## Process layout

- Nginx serves the API through PHP-FPM from `backend-api/public`
- Next.js runs as a Node process, for example `npm run start` on port 3000, and Nginx proxies the storefront host to it
- Admin `dist` and vendor `dist` are static Nginx roots
- Keep `X-Robots-Tag: noindex, nofollow` on admin and vendor
- Queue worker: `php artisan queue:work --queue=default`
- Scheduler: a cron entry for `php artisan schedule:run` every minute, or `php artisan schedule:work`

The sample file `deployment/nginx/autowave.conf` covers API, admin, and vendor. Add a storefront server block that proxies to Next.js, then issue certificates for all four hosts.

## Before go-live

Complete these code checks on the server or in `release` before opening the site:

1. Make Laravel trust the Nginx proxy so HTTPS URLs and client IPs are correct.
2. Allow the Spaces or CDN image host in `customer-website/next.config.ts`.
3. Confirm CORS uses the production `FRONTEND_*` HTTPS origins.
4. Confirm `/api/v1/health` returns database and storage healthy.
5. In Firebase Authentication, add the production storefront domain, allow India (`IN`) for SMS, and keep Blaze billing enabled for phone OTP.
6. Save live payment keys in Admin → Payments.
7. Point payment webhooks at `https://api.example.com`.

## Deploy order

1. Push the tested commit to `release`.
2. On the Droplet, fetch `release` and check it out.
3. Install backend and frontend dependencies.
4. Run migrations.
5. Rebuild the three frontends.
6. Restart PHP-FPM, the Next.js process, the queue worker, and Nginx.
7. Check storefront, admin login, vendor login, health, one catalogue page, and one image from Spaces.
8. Fast-forward `master` and `v1.0` to the deployed commit.

## Rollback

Keep the previous release directory or Git commit. To roll back, check out the previous `v1.0` commit, rebuild the frontends, run `php artisan migrate` only if the new release did not add irreversible schema changes, then restart the services.

## Backups

- Nightly Managed PostgreSQL backups
- Spaces versioning or a second bucket copy
- Keep `.env` files and payment or Firebase secrets off GitHub

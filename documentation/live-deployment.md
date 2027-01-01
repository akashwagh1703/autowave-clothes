# Live deployment plan

This is the live deployment plan for AutoWave Clothes on DigitalOcean Bengaluru (`BLR1`). The matching files are in `deployment/`.

Repository: `https://github.com/akashwagh1703/autowave-clothes.git`

One repository is required. `admin-portal` and `vendor-portal` import `portal-ui` from the sibling folder.

## What goes live

| Host | App | How it is served |
| --- | --- | --- |
| `awc.autowave.co.in` | `customer-website` | Nginx proxies to Next.js on `127.0.0.1:3010` |
| `api-awc.autowave.co.in` | `backend-api` | Nginx + PHP 8.4 FPM |
| `admin-awc.autowave.co.in` | `admin-portal` | Static `dist`, `noindex, nofollow` |
| `vendor-awc.autowave.co.in` | `vendor-portal` | Static `dist`, `noindex, nofollow` |

Do not change `autowave.co.in`. That main domain stays as it is.

## Branches

| Branch | Use |
| --- | --- |
| `development` | Day-to-day work |
| `release` | Candidate production build |
| `v1.0` | Frozen shipped snapshot |
| `master` | Code currently intended for production |

Work on `development`. Merge to `release` when a build is ready. Deploy `release`. After a successful live deploy, fast-forward `master` and `v1.0`.

## DigitalOcean resources

1. Ubuntu 24.04 Droplet, 4 GB RAM.
2. Managed PostgreSQL database `autowave_clothes`. Allow the Droplet in trusted sources. Use SSL.
3. Spaces bucket in `BLR1` for product images. Create a Spaces key for the Laravel app, not the account root key.
4. DNS A records for `awc`, `api-awc`, `admin-awc`, and `vendor-awc` under `autowave.co.in`. Do not change the `autowave.co.in` record.

Do not create Redis. Queue and cache stay on the database.

## Files used on the server

- `deployment/scripts/setup-server.sh` installs Nginx, PHP 8.3, Composer, Node.js 22, Certbot, and the systemd units.
- `deployment/nginx/autowave.conf` is the live site file.
- `deployment/systemd/*.service` keep the storefront, queue worker, and scheduler running.
- `deployment/env/*.example` are copied to:
  - `backend-api/.env`
  - `customer-website/.env.production`
  - `admin-portal/.env.production`
  - `vendor-portal/.env.production`
- `deployment/scripts/deploy.sh` pulls `release`, migrates, rebuilds, and restarts.

## First live setup

1. Create the Droplet, database, Spaces bucket, and DNS records.
2. SSH to the Droplet and clone the repository to `/var/www/autowave-clothes`.
3. Run `sudo bash /var/www/autowave-clothes/deployment/scripts/setup-server.sh`.
4. Copy the env templates and fill production values. Generate `APP_KEY` with `php artisan key:generate`.
5. In `backend-api/.env` set `APP_ENV=production`, `APP_DEBUG=false`, a generated `APP_KEY`, database credentials, MinIO credentials, and the HTTPS `FRONTEND_*` origins. Point `AWS_ENDPOINT` at `http://127.0.0.1:9000` and `AWS_URL` at the public MinIO address.
6. In the storefront env set the live API URL, site URL, and the MinIO image host. In the admin env set `VITE_STORE_URL=https://awc.autowave.co.in`.
7. Confirm Nginx uses `deployment/nginx/autowave.conf` and does not include `autowave.co.in`.
8. Run `sudo bash /var/www/autowave-clothes/deployment/scripts/deploy.sh`.
9. Reuse the existing Let's Encrypt certificate for `autowave.co.in` and `*.autowave.co.in`. Do not run Certbot against `autowave.co.in`.
10. Create the first admin account on the server. Do not run `php artisan db:seed`.
11. In Admin, save Firebase login settings and live payment keys. Add `awc.autowave.co.in` in Firebase, allow India SMS, and point payment webhooks at `https://api-awc.autowave.co.in`.

If the current catalogue must move, restore a PostgreSQL dump into Managed PostgreSQL, copy MinIO objects into Spaces, and update stored media URLs.

## Deploy order after the first setup

1. Push the tested commit to `release`.
2. On the Droplet run `sudo bash /var/www/autowave-clothes/deployment/scripts/deploy.sh`.
3. Check:
   - `https://api-awc.autowave.co.in/api/v1/health` reports database and storage healthy
   - storefront home and one product image from MinIO
   - admin login
   - vendor login
4. Fast-forward `master` and `v1.0` to the deployed commit.

Vite reads `VITE_API_URL` at build time. Rebuild the portals after changing the API host.

## Go-live checks already prepared in this repository

- Laravel trusts the local Nginx proxy.
- Next.js can load images from `NEXT_PUBLIC_MEDIA_HOST` and `NEXT_PUBLIC_MEDIA_CDN_HOST`.
- CORS uses `FRONTEND_CUSTOMER_URL`, `FRONTEND_ADMIN_URL`, and `FRONTEND_VENDOR_URL`.
- Admin and vendor Nginx blocks send `X-Robots-Tag: noindex, nofollow`.

## Rollback

Keep the previous Git commit. Check out that commit, rebuild the frontends, restart the systemd units, and run `php artisan migrate` only if the failed release did not add irreversible schema changes.

## Backups

- Nightly Managed PostgreSQL backups
- Spaces versioning or a second bucket copy
- Keep `.env` files, payment keys, and Firebase secrets off GitHub

## What this plan does not do yet

This repository now contains the live plan and deployment files. It does not create the Droplet, buy the domain, or put the site on the public internet. Those steps need the DigitalOcean account, the real domain, and the production secrets.

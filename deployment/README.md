# Deployment files

These files deploy AutoWave Clothes to a DigitalOcean Droplet.

| File | Use |
| --- | --- |
| `nginx/autowave.conf` | Live Nginx hosts for storefront, API, admin, and vendor |
| `nginx/autowave.local.conf` | Local Nginx sample with `.local` hosts |
| `systemd/autowave-storefront.service` | Next.js process on port 3000 |
| `systemd/autowave-queue.service` | Database queue worker |
| `systemd/autowave-scheduler.service` | Laravel scheduler |
| `env/*.example` | Production environment templates. Copy them onto the server and fill secrets |
| `scripts/setup-server.sh` | First-time Ubuntu 24.04 package and service setup |
| `scripts/deploy.sh` | Pull `release`, migrate, rebuild, and restart |

The live plan is `documentation/live-deployment.md`.

Live hosts are `awc.autowave.co.in`, `api-awc.autowave.co.in`, `admin-awc.autowave.co.in`, and `vendor-awc.autowave.co.in`. Do not change `autowave.co.in`. Do not commit filled `.env` files.

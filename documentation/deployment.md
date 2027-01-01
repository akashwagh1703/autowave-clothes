# Deployment Guide

Live hosting uses `documentation/live-deployment.md` and the files in `deployment/`.

Local and simple server notes:

1. Provision PostgreSQL and MinIO.
2. Create a least-privilege MinIO application key for the Laravel bucket.
3. Copy `.env.example` files and set production secrets.
4. Run `php artisan migrate --force` and seed only in non-production.
5. Build the three frontends independently.
6. Serve the API behind Nginx with SSL.
7. Run a queue worker: `php artisan queue:work --queue=default`
8. Run the scheduler: `php artisan schedule:work`

Local MinIO currently uses `cgr.dev/chainguard/minio` because official `minio/minio` images are no longer publicly pullable.

## Backup

- Nightly PostgreSQL dump of `autowave_clothes`
- MinIO bucket replication or volume snapshot
- Keep `.env` secrets outside git

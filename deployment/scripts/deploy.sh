#!/usr/bin/env bash
set -euo pipefail

# Deploy AutoWave Clothes on the live Droplet.
# Usage: sudo bash /var/www/autowave-clothes/deployment/scripts/deploy.sh
# Optional: BRANCH=release APP_DIR=/var/www/autowave-clothes

APP_DIR="${APP_DIR:-/var/www/autowave-clothes}"
BRANCH="${BRANCH:-release}"

cd "$APP_DIR"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

cd "$APP_DIR/backend-api"
composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force
php artisan storage:link || true
php artisan config:cache
php artisan route:cache
php artisan view:cache

cd "$APP_DIR/customer-website"
npm ci
npm run build

cd "$APP_DIR/admin-portal"
npm ci
npm run build

cd "$APP_DIR/vendor-portal"
npm ci
npm run build

chown -R www-data:www-data \
  "$APP_DIR/backend-api/storage" \
  "$APP_DIR/backend-api/bootstrap/cache" \
  "$APP_DIR/customer-website/.next"

systemctl reload php8.3-fpm
systemctl restart autowave-storefront autowave-queue autowave-scheduler
nginx -t
systemctl reload nginx

echo "Deployed $BRANCH."
echo "Check https://api.example.com/api/v1/health after replacing the domain in Nginx and env files."

#!/usr/bin/env bash
set -euo pipefail

# Deploy AutoWave Clothes on the live Droplet.
# Usage: sudo bash /var/www/autowave-clothes/deployment/scripts/deploy.sh
# Optional: BRANCH=release APP_DIR=/var/www/autowave-clothes
# This host already serves other sites. Do not change autowave.co.in.

APP_DIR="${APP_DIR:-/var/www/autowave-clothes}"
BRANCH="${BRANCH:-release}"
STOREFRONT_PORT="${STOREFRONT_PORT:-3010}"

cd "$APP_DIR"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

install -d -o www-data -g www-data \
  "$APP_DIR/backend-api/storage/logs" \
  "$APP_DIR/backend-api/storage/framework/cache" \
  "$APP_DIR/backend-api/storage/framework/sessions" \
  "$APP_DIR/backend-api/storage/framework/views" \
  "$APP_DIR/backend-api/bootstrap/cache"

if [ -f "$APP_DIR/deployment/scripts/repair-live-env.sh" ]; then
  bash "$APP_DIR/deployment/scripts/repair-live-env.sh"
fi

cd "$APP_DIR/backend-api"
composer install --no-dev --optimize-autoloader --no-interaction
if ! grep -Eq '^APP_KEY=base64:.+' .env; then
  php artisan key:generate --force
fi
php -r 'require "vendor/autoload.php"; Dotenv\Dotenv::parse((string) file_get_contents(".env"));'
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

if systemctl list-unit-files --type=service --no-legend | grep -q '^php8.4-fpm.service'; then
  systemctl reload php8.4-fpm
elif systemctl list-unit-files --type=service --no-legend | grep -q '^php8.3-fpm.service'; then
  systemctl reload php8.3-fpm
fi

if systemctl list-unit-files --type=service --no-legend | grep -q '^autowave-storefront.service'; then
  systemctl restart autowave-storefront
else
  pid="$(ss -lntp | sed -n 's/.*:3010 .*pid=\([0-9][0-9]*\).*/\1/p' | head -n 1)"
  if [ -n "${pid}" ]; then
    kill "$pid" || true
    sleep 1
  fi
  cd "$APP_DIR/customer-website"
  nohup npm run start -- --hostname 127.0.0.1 --port "$STOREFRONT_PORT" \
    > /var/log/autowave-clothes-storefront.log 2>&1 &
fi

if systemctl list-unit-files --type=service --no-legend | grep -q '^autowave-queue.service'; then
  systemctl restart autowave-queue
fi
if systemctl list-unit-files --type=service --no-legend | grep -q '^autowave-scheduler.service'; then
  systemctl restart autowave-scheduler
fi

nginx -t
systemctl reload nginx

echo "Deployed $BRANCH."
echo "Check https://api-awc.autowave.co.in/api/v1/health"

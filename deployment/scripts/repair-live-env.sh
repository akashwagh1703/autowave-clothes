#!/usr/bin/env bash
set -euo pipefail

# Repair the live Laravel and storefront env files on the Droplet.
# Does not print secrets.

php /var/www/autowave-clothes/deployment/scripts/repair-live-env.php
chown www-data:www-data /var/www/autowave-clothes/backend-api/.env
chmod 640 /var/www/autowave-clothes/backend-api/.env

cd /var/www/autowave-clothes/backend-api
php artisan config:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache

echo "Live env repair finished."

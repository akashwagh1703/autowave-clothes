#!/usr/bin/env bash
set -euo pipefail

# First-time Ubuntu 24.04 setup for the AutoWave Clothes Droplet.
# Run as root: sudo bash deployment/scripts/setup-server.sh

export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y nginx git unzip curl certbot python3-certbot-nginx \
  php8.3-fpm php8.3-cli php8.3-pgsql php8.3-mbstring php8.3-xml php8.3-curl \
  php8.3-zip php8.3-bcmath php8.3-gd php8.3-intl

if ! command -v composer >/dev/null 2>&1; then
  curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer
fi

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

mkdir -p /var/www
if [ ! -d /var/www/autowave-clothes/.git ]; then
  git clone -b master https://github.com/akashwagh1703/autowave-clothes.git /var/www/autowave-clothes
fi

install -d -o www-data -g www-data \
  /var/www/autowave-clothes/backend-api/storage/logs \
  /var/www/autowave-clothes/backend-api/storage/framework/cache \
  /var/www/autowave-clothes/backend-api/storage/framework/sessions \
  /var/www/autowave-clothes/backend-api/storage/framework/views \
  /var/www/autowave-clothes/backend-api/bootstrap/cache

cp /var/www/autowave-clothes/deployment/nginx/autowave.conf /etc/nginx/sites-available/autowave-clothes
ln -sfn /etc/nginx/sites-available/autowave-clothes /etc/nginx/sites-enabled/autowave-clothes
rm -f /etc/nginx/sites-enabled/default

cp /var/www/autowave-clothes/deployment/systemd/autowave-storefront.service /etc/systemd/system/
cp /var/www/autowave-clothes/deployment/systemd/autowave-queue.service /etc/systemd/system/
cp /var/www/autowave-clothes/deployment/systemd/autowave-scheduler.service /etc/systemd/system/

systemctl daemon-reload
systemctl enable php8.3-fpm nginx autowave-storefront autowave-queue autowave-scheduler

echo "Server packages are installed."
echo "Copy the files in deployment/env to the app folders, replace example.com, then run deployment/scripts/deploy.sh."

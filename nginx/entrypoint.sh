#!/bin/sh
set -e

DOMAIN="your-domain.example.com"
EMAIL="admin@your-domain.example.com"
CERT_PATH="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"

# Check if SSL cert exists
if [ ! -f "$CERT_PATH" ]; then
  echo "=== No SSL certificate found. Starting HTTP-only mode for ACME challenge ==="

  # Use initial HTTP-only config
  cp /etc/nginx/conf.d/default.conf.initial /etc/nginx/conf.d/default.conf

  # Start nginx in background
  nginx &
  NGINX_PID=$!
  sleep 2

  # Get SSL certificate
  echo "=== Requesting SSL certificate from Let's Encrypt ==="
  certbot certonly \
    --webroot \
    --webroot-path=/var/www/certbot \
    -d "$DOMAIN" \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    --non-interactive

  # Stop background nginx
  kill $NGINX_PID 2>/dev/null || true
  sleep 1

  # Switch to HTTPS config
  cp /etc/nginx/conf.d/default.conf.https /etc/nginx/conf.d/default.conf
  echo "=== SSL certificate obtained. Switching to HTTPS ==="
else
  echo "=== SSL certificate found. Starting with HTTPS ==="
  cp /etc/nginx/conf.d/default.conf.https /etc/nginx/conf.d/default.conf
fi

# Start nginx in foreground
exec nginx -g "daemon off;"

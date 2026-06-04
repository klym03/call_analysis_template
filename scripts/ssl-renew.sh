#!/bin/bash
set -e

cd /opt/call-analyzer

docker compose -f docker-compose.prod.yml exec -T nginx certbot renew --quiet
docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload

echo "SSL renewed at $(date)"

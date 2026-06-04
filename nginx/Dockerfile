FROM nginx:1.27-alpine

# Install certbot
RUN apk add --no-cache certbot certbot-nginx

# Copy nginx configs
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/conf.d/default.conf.initial /etc/nginx/conf.d/default.conf.initial
COPY nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf.https
COPY nginx/entrypoint.sh /entrypoint.sh

RUN chmod +x /entrypoint.sh && mkdir -p /var/www/certbot

ENTRYPOINT ["/entrypoint.sh"]

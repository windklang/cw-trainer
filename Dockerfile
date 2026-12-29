FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY web /usr/share/nginx/html
HEALTHCHECK --interval=60s --timeout=5s --retries=3 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1

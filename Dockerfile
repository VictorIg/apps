FROM nginx:alpine

# Replace default nginx config with SPA/static-friendly routing.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static app files.
COPY index.html /usr/share/nginx/html/index.html
COPY styles /usr/share/nginx/html/styles
COPY js /usr/share/nginx/html/js
COPY data /usr/share/nginx/html/data

# Optional static error pages (if present).
RUN [ -f /usr/share/nginx/html/404.html ] || echo "Not Found" > /usr/share/nginx/html/404.html
RUN [ -f /usr/share/nginx/html/50x.html ] || echo "Server Error" > /usr/share/nginx/html/50x.html

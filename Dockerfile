# The website: static files behind nginx, on port 3000 as an unprivileged user.
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/headers.conf /etc/nginx/snippets/headers.conf
COPY index.html app.js styles.css favicon.svg apple-touch-icon.png og.jpg /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
COPY fonts /usr/share/nginx/html/fonts
COPY privacy /usr/share/nginx/html/privacy
COPY download /usr/share/nginx/html/download
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1

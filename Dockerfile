# GreenKudi is a static website (the web/ folder), served by a small rootless nginx
# image. Bash Cloud runs containers locked down (cap-drop ALL, no-new-privileges), so
# the app must run as a non-root user. GitHub builds this image; the server only runs it.
FROM nginxinc/nginx-unprivileged:1.27-alpine
USER root
ENV PORT=3000
COPY web/ /usr/share/nginx/html/
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
USER 101
EXPOSE 3000

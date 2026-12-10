# GreenKudi is a static website (the web/ folder). GitHub builds this image;
# Bash Cloud pulls and runs it, so the small server never has to build.
FROM nginx:1.27-alpine

# Serve on the port Bash Cloud gives the app (defaults to 3000 if none is set).
ENV PORT=3000

# The static site.
COPY web/ /usr/share/nginx/html/

# Listen on ${PORT}; unknown paths fall back to index.html.
RUN rm -f /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 3000

# Base images are pinned by digest so a build is reproducible; Dependabot (docker ecosystem) proposes the bumps.
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /src

# git is needed only to bake this build's own commit SHA into the bundle
# (BUILD_SHA below, read by vite.config.ts's `define` block) — the build
# context here is already this repo's own root, so .git is present.
RUN apk add --no-cache git

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN BUILD_SHA="$(git rev-parse HEAD)" BUILD_TIME="$(date -u +%Y-%m-%dT%H:%M:%SZ)" npm run build

FROM nginx:stable-alpine@sha256:8eb04fe3b385090e9aa02961f77398ad09b6bf33ab07f6669a5bb7acce22c0d3 AS runtime

# The 1.27 image this replaced carried 3 critical and 74 high advisories (openssl, libxml2, libexpat); the stable line plus
# the fixes Alpine has published since leaves none (notes.md 110).
RUN apk upgrade --no-cache

COPY --from=build /src/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Run as the image's built-in unprivileged user rather than root — nginx's
# own master process would otherwise start as root even though it only
# listens on the unprivileged port 8080 below. The image ships an "nginx"
# user already; it just isn't activated by default. Only these directories
# need to be writable at runtime (cache dirs nginx opens on start, and the
# pid file) — everything else served is read-only.
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /etc/nginx/conf.d && \
    touch /var/run/nginx.pid && chown nginx:nginx /var/run/nginx.pid
USER nginx

EXPOSE 8080

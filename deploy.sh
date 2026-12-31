#!/bin/sh
# Put the game on https://bloom.vogel.dev. Run ./build.sh first.
set -e
cd "$(dirname "$0")"
[ -f doom1.wad ] || { echo "Deploying both games requires doom1.wad" >&2; exit 1; }
[ -f node_modules/three/build/three.module.js ] || npm ci
rm -rf dist && mkdir -p dist/site
node site.js
cp Caddyfile dist
(cd dist/site && for f in index.html doom.wasm doom1.wad afterglow/*.js afterglow/*.css afterglow/*.html afterglow/*/*.js afterglow/*/*.wasm design/*.js design/*.css design/*.html design/*.json design/*/*.wasm three/*.js three/*/*.js; do
  brotli -q 11 -w 24 -k "$f"
  gzip -9nk "$f"
done)
cat > dist/Dockerfile <<'E'
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY site /srv
EXPOSE 8080
E
vserve deploy dist --name bloom --port 8080 --domain bloom.vogel.dev --cpus 1 --memory 256m "$@"

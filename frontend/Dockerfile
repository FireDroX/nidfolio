ARG NODE_IMAGE=node:24.24.0-alpine3.24
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine3.24

FROM ${NODE_IMAGE} AS manifests
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY templates/package.json templates/package.json
COPY patches patches
RUN node -e "const fs = require('node:fs'); for (const file of ['package.json', 'backend/package.json', 'frontend/package.json', 'templates/package.json']) { const manifest = JSON.parse(fs.readFileSync(file, 'utf8')); delete manifest.version; fs.writeFileSync(file, JSON.stringify(manifest, null, 2)); }"

FROM ${NODE_IMAGE} AS base
WORKDIR /app
COPY --from=manifests /app/package.json ./
RUN npm install -g "$(node -p "require('./package.json').packageManager")"

FROM base AS deps
COPY --from=manifests /app ./
RUN pnpm install --frozen-lockfile --filter frontend...

FROM deps AS build
ARG APP_NAME
ARG SITE_ORIGIN
RUN test -n "$APP_NAME" || { echo "The build argument APP_NAME is required" >&2; exit 1; }
RUN test -n "$SITE_ORIGIN" || { echo "The build argument SITE_ORIGIN is required" >&2; exit 1; }
COPY frontend frontend
RUN pnpm --filter frontend run build

FROM ${NGINX_IMAGE} AS runtime
ARG SITE_ORIGIN
ENV BACKEND_URL=http://backend:3000 \
    SITE_ORIGIN=${SITE_ORIGIN} \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER='^(BACKEND_URL|NGINX_LOCAL_RESOLVERS|SITE_ORIGIN)$'
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
    && apk add --no-cache -X "https://nginx.org/packages/alpine/v$(cut -d. -f1,2 /etc/alpine-release)/main" nginx=1.30.9-r1 \
    && apk upgrade --no-cache
COPY frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html
USER 101
EXPOSE 8080

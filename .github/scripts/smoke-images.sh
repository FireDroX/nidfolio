#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <backend image> <frontend image>" >&2
  exit 2
fi

BACKEND_IMAGE=$1
FRONTEND_IMAGE=$2
SCRIPTS=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$SCRIPTS/../.." && pwd)
PREFIX="nidfolio-smoke-${SMOKE_ID:-$$}"
NETWORK=$PREFIX
DB="$PREFIX-db"
STORAGE="$PREFIX-storage"
BACKEND="$PREFIX-backend"
FRONTEND="$PREFIX-frontend"
MISSING="$PREFIX-missing"
FAILING="$PREFIX-failing"
STARTUP="$PREFIX-startup"
CONTENT="$PREFIX-content"

if docker ps -a --format '{{.Names}}' | grep -q "^$PREFIX-" \
  || docker network inspect "$NETWORK" > /dev/null 2>&1; then
  echo "Docker objects named $PREFIX already exist, choose another SMOKE_ID" >&2
  exit 1
fi

random_secret() {
  openssl rand -hex 32
}

export APP_NAME=Smoke
export APP_ORIGIN=https://app.smoke.test
export SITE_ORIGIN=https://site.smoke.test
export PROJECTS_ORIGIN=https://site.smoke.test
APP_HOST=app.smoke.test
SITE_HOST=site.smoke.test
CALLBACK_PATH=/api/auth/github/callback
CALLBACK_QUERY='code=test-code&state=test-state'
export PORT=3000 TRUST_PROXY_HOPS=1
export DB_HOST=db DB_PORT=3306 DB_USERNAME=root DB_DATABASE=smoke
export MINIO_ENDPOINT=storage MINIO_PORT=9000 MINIO_ACCESS_KEY=smoke
export MINIO_BUCKET=smoke MINIO_USE_SSL=false
export LEGAL_PUBLISHER='Camille Exemple' LEGAL_CONTACT_EMAIL=contact@example.org
export LEGAL_HOST='Exemple Hébergement, Paris, France'
export TURNSTILE_SITE_KEY=smoke-turnstile-site-key
DB_PASSWORD=$(random_secret)
MINIO_SECRET_KEY=$(random_secret)
JWT_ACCESS_SECRET=$(random_secret)
JWT_REFRESH_SECRET=$(random_secret)
GITHUB_CLIENT_ID=$(random_secret)
GITHUB_CLIENT_SECRET=$(random_secret)
TURNSTILE_SECRET_KEY=$(random_secret)
export DB_PASSWORD MINIO_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET
export GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET TURNSTILE_SECRET_KEY

SECRET_NAMES="DB_PASSWORD MINIO_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET TURNSTILE_SECRET_KEY"
BACKEND_NAMES="APP_NAME APP_ORIGIN SITE_ORIGIN PROJECTS_ORIGIN PORT TRUST_PROXY_HOPS
  DB_HOST DB_PORT DB_USERNAME DB_DATABASE MINIO_ENDPOINT MINIO_PORT
  MINIO_ACCESS_KEY MINIO_BUCKET MINIO_USE_SSL
  LEGAL_PUBLISHER LEGAL_CONTACT_EMAIL LEGAL_HOST TURNSTILE_SITE_KEY $SECRET_NAMES"

WORK=$(mktemp -d)
FOCUS=

redact() {
  local script="" name
  for name in $SECRET_NAMES; do
    script="${script}s/${!name}/<$name>/g;"
  done
  sed "$script"
}

cleanup() {
  local status=$?
  trap - EXIT
  if [ "$status" -ne 0 ] && [ -n "$FOCUS" ]; then
    echo "--- last lines of the logs of $FOCUS" >&2
    docker logs --tail 80 "$FOCUS" 2>&1 | redact >&2 || true
  fi
  local name
  for name in "$CONTENT" "$MISSING" "$FAILING" "$STARTUP" "$FRONTEND" "$BACKEND" "$STORAGE" "$DB"; do
    docker rm -fv "$name" > /dev/null 2>&1 || true
  done
  docker network rm "$NETWORK" > /dev/null 2>&1 || true
  rm -rf "$WORK"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

ok() {
  echo "ok $1  $2"
}

fail() {
  echo "FAIL $1  $2" >&2
  exit 1
}

wait_for() {
  local attempts=$1 attempt
  shift
  for ((attempt = 0; attempt < attempts; attempt++)); do
    "$@" > /dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

running() {
  [ "$(docker inspect -f '{{.State.Running}}' "$1")" = true ]
}

stopped() {
  ! running "$1"
}

exit_code() {
  docker inspect -f '{{.State.ExitCode}}' "$1"
}

host_port() {
  local address
  address=$(docker port "$1" "$2" | head -n 1)
  echo "${address##*:}"
}

status_of() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "Host: $2" "$1"
}

answers() {
  [ "$(status_of "$1" "$2")" = 200 ]
}

callback_answers() {
  local status
  status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "Host: $APP_HOST" \
    -H "Referer: $APP_ORIGIN$CALLBACK_PATH?$CALLBACK_QUERY" \
    "$FRONTEND_URL$CALLBACK_PATH?$CALLBACK_QUERY") || return 1
  [ "$status" = "$1" ]
}

db_query() {
  MYSQL_PWD="$DB_PASSWORD" docker exec -e MYSQL_PWD "$DB" \
    mariadb -uroot -N -B -e "$1"
}

db_ready() {
  MYSQL_PWD="$DB_PASSWORD" docker exec -e MYSQL_PWD "$DB" \
    mariadb-admin ping -h 127.0.0.1 -uroot --silent
}

run_backend() {
  local name=$1 variable flags=()
  shift
  for variable in $BACKEND_NAMES; do
    flags+=(-e "$variable")
  done
  docker run -d --name "$name" --network "$NETWORK" "${flags[@]}" "$@" \
    "$BACKEND_IMAGE" > /dev/null
}

refuses_to_start() {
  local check=$1 name=$2 variable logs
  wait_for 30 stopped "$name" || fail "$check" "the container is still running"
  [ "$(exit_code "$name")" != 0 ] || fail "$check" "the container exited with code 0"
  logs=$(docker logs "$name" 2>&1)
  for variable in $SECRET_NAMES; do
    case $logs in
      *"${!variable}"*) fail "$check" "the value of $variable is in the logs" ;;
    esac
  done
}

has_stack_trace() {
  grep -Eq '^[[:space:]]+at |node:internal|file:///' <<< "$1"
}

in_image() {
  local image=$1 script=$2
  shift 2
  docker run --rm --name "$CONTENT" --network none "$@" --entrypoint sh "$image" -c "$script"
}

check_image_content() {
  local image found user metadata

  found=$(in_image "$BACKEND_IMAGE" '
    find / -xdev -name ".env*"
    find /app -name node_modules -prune -o \( -type d -name src -o -name "*.spec.*" \) -print
    find / -xdev \( -path "*/node_modules/typescript" -o -path "*/node_modules/tsx" \
      -o -path "*/node_modules/vitest" -o -path "*/node_modules/@nestjs/cli" \) -print' --user 0)
  [ -z "$found" ] || fail a "unexpected files in the backend image: $found"

  found=$(in_image "$FRONTEND_IMAGE" '
    find / -xdev -name ".env*"
    find /usr/share/nginx/html \( -name src -o -name node_modules -o -name "*.spec.*" -o -name "*.ts" -o -name "*.tsx" \) -print
    command -v node || true' --user 0)
  [ -z "$found" ] || fail a "unexpected files in the frontend image: $found"

  for image in "$BACKEND_IMAGE" "$FRONTEND_IMAGE"; do
    user=$(in_image "$image" 'id -u')
    [ "$user" != 0 ] || fail a "$image runs as root"
    metadata=$(
      docker history --no-trunc --format '{{.CreatedBy}}' "$image"
      docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}{{json .Config.Labels}}' "$image"
    )
    if grep -Eq '(PASSWORD|SECRET|TOKEN|ACCESS_KEY|CLIENT_ID)[A-Z_]*=' <<< "$metadata"; then
      fail a "$image carries a secret in its history or environment"
    fi
  done

  in_image "$BACKEND_IMAGE" '
    test -f /app/templates/minimal/layout.liquid &&
    test -f /app/templates/signature/layout.liquid &&
    test -f /app/backend/platform/pages/error.liquid &&
    test -f /app/backend/platform/public/fonts/urbanist-latin-wght-normal.woff2' \
    || fail a "templates, fonts or platform files are missing"

  ok a "image content: no .env, sources, specs or development tools, non-root users, no secret, templates and platform present"
}

start_services() {
  docker network create "$NETWORK" > /dev/null
  MARIADB_ROOT_PASSWORD="$DB_PASSWORD" MARIADB_DATABASE="$DB_DATABASE" \
    docker run -d --name "$DB" --network "$NETWORK" --network-alias db \
    -p 127.0.0.1::3306 -e MARIADB_ROOT_PASSWORD -e MARIADB_DATABASE \
    mariadb:11 > /dev/null
  RUSTFS_ACCESS_KEY="$MINIO_ACCESS_KEY" RUSTFS_SECRET_KEY="$MINIO_SECRET_KEY" \
    docker run -d --name "$STORAGE" --network "$NETWORK" --network-alias storage \
    -p 127.0.0.1::9000 -e RUSTFS_ACCESS_KEY -e RUSTFS_SECRET_KEY \
    -e RUSTFS_ADDRESS=:9000 -e RUSTFS_CONSOLE_ENABLE=false \
    rustfs/rustfs:latest /data > /dev/null
  DB_HOST_PORT=$(host_port "$DB" 3306)
  STORAGE_HOST_PORT=$(host_port "$STORAGE" 9000)
  FOCUS=$DB
  wait_for 120 db_ready || fail setup "MariaDB did not become ready"
  FOCUS=$STORAGE
  wait_for 60 curl -sf "http://127.0.0.1:$STORAGE_HOST_PORT/health" \
    || fail setup "the object storage did not become ready"
}

check_missing_variable() {
  local logs
  FOCUS=$MISSING
  (
    unset JWT_ACCESS_SECRET LEGAL_PUBLISHER
    run_backend "$MISSING"
  )
  refuses_to_start b "$MISSING"
  logs=$(docker logs "$MISSING" 2>&1)
  local variable
  for variable in JWT_ACCESS_SECRET LEGAL_PUBLISHER; do
    grep -q "$variable: is required" <<< "$logs" \
      || fail b "the logs do not name the missing variable $variable"
  done
  ok b "missing variables: exit code $(exit_code "$MISSING"), JWT_ACCESS_SECRET and LEGAL_PUBLISHER named, no secret value"
}

check_failing_migration() {
  local port deadline status logs
  FOCUS=$DB
  db_query 'CREATE DATABASE smoke_failing; CREATE TABLE smoke_failing.users (id INT)'
  port=$(node "$SCRIPTS/smoke-helper.mjs" free-port)
  FOCUS=$FAILING
  (
    export DB_DATABASE=smoke_failing
    run_backend "$FAILING" -p "127.0.0.1:$port:3000"
  )
  deadline=$((SECONDS + 30))
  while running "$FAILING" && [ "$SECONDS" -lt "$deadline" ]; do
    status=$(status_of "http://127.0.0.1:$port/api/health" "$APP_HOST") || true
    [ "$status" = 000 ] || fail c "the server answered $status although a migration fails"
    sleep 0.1
  done
  refuses_to_start c "$FAILING"
  logs=$(docker logs "$FAILING" 2>&1)
  grep -Eq 'Database migration failed, refusing to start: CreateMvpSchema[0-9]+ failed with ER_TABLE_EXISTS_ERROR' <<< "$logs" \
    || fail c "the logs do not name the failing migration and its error code"
  if grep -Eiq 'already exists|CREATE TABLE|QueryFailedError' <<< "$logs"; then
    fail c "the logs carry the SQL error"
  fi
  if has_stack_trace "$logs"; then
    fail c "the logs carry a stack trace"
  fi
  if grep -q 'Nest' <<< "$logs"; then
    fail c "the application started although a migration fails"
  fi
  ok c "failing migration: exit code $(exit_code "$FAILING"), migration and error code named, no SQL error or stack trace, never listened, no secret value"
}

check_failing_startup() {
  local logs wrong_secret
  FOCUS=$DB
  db_query 'CREATE DATABASE smoke_startup'
  wrong_secret=$(random_secret)
  FOCUS=$STARTUP
  (
    export DB_DATABASE=smoke_startup MINIO_SECRET_KEY="$wrong_secret"
    run_backend "$STARTUP"
  )
  refuses_to_start i "$STARTUP"
  [ "$(exit_code "$STARTUP")" = 1 ] || fail i "the exit code is $(exit_code "$STARTUP")"
  logs=$(docker logs "$STARTUP" 2>&1)
  case $logs in
    *"$wrong_secret"*) fail i "the storage secret is in the logs" ;;
  esac
  [ "$(grep -Ec '^Application failed to start: object storage check failed with [A-Za-z0-9_]+$' <<< "$logs")" = 1 ] \
    || fail i "the logs do not say why the application failed to start"
  if grep -q 'ERROR' <<< "$logs" || has_stack_trace "$logs"; then
    fail i "the logs carry an error of the framework or a stack trace"
  fi
  ok i "failing start: exit code 1, one line, no stack trace, no secret value"
}

start_frontend() {
  FOCUS=$FRONTEND
  docker run -d --name "$FRONTEND" --network "$NETWORK" -p 127.0.0.1::8080 \
    "$FRONTEND_IMAGE" > /dev/null
  FRONTEND_URL="http://127.0.0.1:$(host_port "$FRONTEND" 8080)"
  wait_for 30 answers "$FRONTEND_URL/" "$APP_HOST" \
    || fail g "the frontend did not start without the backend"
}

check_start() {
  local expected applied
  FOCUS=$BACKEND
  run_backend "$BACKEND" --network-alias backend -p 127.0.0.1::3000
  BACKEND_URL="http://127.0.0.1:$(host_port "$BACKEND" 3000)"
  wait_for 60 answers "$BACKEND_URL/api/health" "$APP_HOST" \
    || fail d "/api/health did not answer 200"
  expected=$(find "$ROOT/backend/src/database/migrations" -name '*.ts' ! -name '*.spec.ts' | wc -l | tr -d ' ')
  applied=$(db_query "SELECT COUNT(*) FROM $DB_DATABASE.migrations")
  [ "$applied" = "$expected" ] || fail d "$applied migrations applied out of $expected"
  [ "$(docker exec "$BACKEND" id -u)" != 0 ] || fail d "the server runs as root"
  ok d "start: $applied migrations applied, /api/health answers 200"
}

check_portfolio() {
  local page stylesheet fonts font type robots sitemap headers
  DB_HOST=127.0.0.1 DB_PORT="$DB_HOST_PORT" \
    MINIO_ENDPOINT=127.0.0.1 MINIO_PORT="$STORAGE_HOST_PORT" \
    pnpm --silent --dir "$ROOT" --filter backend seed:demo > /dev/null

  page=$(curl -sf --max-time 10 -H "Host: $SITE_HOST" "$BACKEND_URL/firedrox") \
    || fail e "the portfolio page did not answer 200"
  grep -q 'Développeur web, je cherche une alternance' <<< "$page" \
    || fail e "the portfolio page does not show its content"
  stylesheet=$(grep -o '/assets/templates/signature/style\.css[^"]*' <<< "$page" | head -n 1) \
    || fail e "the page links no template stylesheet"
  fonts=$(grep -o '/assets/platform/fonts\.css[^"]*' <<< "$page" | head -n 1) \
    || fail e "the page links no font stylesheet"
  type=$(curl -sf --max-time 10 -o /dev/null -w '%{content_type}' -H "Host: $SITE_HOST" "$BACKEND_URL$stylesheet") \
    || fail e "$stylesheet did not answer 200"
  case $type in
    text/css*) ;;
    *) fail e "$stylesheet is served as $type" ;;
  esac
  curl -sf --max-time 10 -o "$WORK/fonts.css" -H "Host: $SITE_HOST" "$BACKEND_URL$fonts" \
    || fail e "$fonts did not answer 200"
  font=$(grep -o 'fonts/urbanist-latin-wght-normal\.woff2' "$WORK/fonts.css" | head -n 1) \
    || fail e "the font stylesheet does not declare the template font"
  type=$(curl -sf --max-time 10 -o /dev/null -w '%{content_type}' -H "Host: $SITE_HOST" "$BACKEND_URL/assets/platform/$font") \
    || fail e "$font did not answer 200"
  [ "$type" = font/woff2 ] || fail e "$font is served as $type"
  robots=$(curl -sf --max-time 10 -H "Host: $SITE_HOST" "$BACKEND_URL/robots.txt") \
    || fail e "/robots.txt did not answer 200"
  grep -qxF "Sitemap: $SITE_ORIGIN/sitemap.xml" <<< "$robots" \
    || fail e "/robots.txt does not give the sitemap"
  sitemap=$(curl -sf --max-time 10 -H "Host: $SITE_HOST" "$BACKEND_URL/sitemap-1.xml") \
    || fail e "/sitemap-1.xml did not answer 200"
  grep -qF "<loc>$SITE_ORIGIN/firedrox</loc>" <<< "$sitemap" \
    || fail e "the sitemap does not list /firedrox"
  headers=$(curl -sfI --max-time 10 -H "Host: $SITE_HOST" "$BACKEND_URL/firedrox") \
    || fail e "/firedrox did not answer 200 to HEAD"
  if grep -qi '^X-Robots-Tag:' <<< "$headers"; then
    fail e "/firedrox is kept out of search engines"
  fi
  ok e "portfolio: /firedrox, its stylesheet and its font answer 200, indexable and in the sitemap"
}

check_sharp() {
  docker exec "$BACKEND" node -e '
    const sharp = require("sharp");
    (async () => {
      const png = await sharp({
        create: { width: 64, height: 48, channels: 3, background: "#c82828" },
      }).png().toBuffer();
      const webp = await sharp(png).resize(32).webp().toBuffer();
      const { format, width, height } = await sharp(webp).metadata();
      if (format !== "webp" || width !== 32 || height !== 24) {
        throw new Error(`unexpected image: ${format} ${width}x${height}`);
      }
    })();
  ' || fail f "sharp cannot resize an image"
  ok f "sharp: resizes a PNG to WebP inside the image"
}

check_share_image() {
  local fixtures="$ROOT/backend/test/fixtures/share-images" difference type
  docker exec -i "$BACKEND" node --input-type=module -e '
    await import("reflect-metadata");
    const { json } = await import("node:stream/consumers");
    const { ShareImageEncoderService } = await import("./dist/images/services/share-image-encoder.service.js");
    const { TextOutlinerService } = await import("./dist/images/services/text-outliner.service.js");
    const encoder = new ShareImageEncoderService(new TextOutlinerService());
    process.stdout.write(await encoder.encode(await json(process.stdin), async () => null));
  ' < "$fixtures/card.json" > "$WORK/share.jpg" \
    || fail k "the reference card cannot be rendered inside the image"
  difference=$(node "$SCRIPTS/smoke-helper.mjs" compare-images "$fixtures/reference.jpg" "$WORK/share.jpg") \
    || fail k "the rendering differs from the reference: $difference"
  type=$(curl -sf --max-time 10 -o /dev/null -w '%{content_type}' -H "Host: $SITE_HOST" "$BACKEND_URL/assets/portfolios/firedrox/share.jpg") \
    || fail k "the share image of /firedrox did not answer 200"
  [ "$type" = image/jpeg ] || fail k "the share image of /firedrox is served as $type"
  ok k "share images: same rendering as the reference ($difference), the one of /firedrox answers 200"
}

check_frontend() {
  local path page headers asset site policy
  FOCUS=$FRONTEND
  for path in / /login; do
    page=$(curl -sf --max-time 10 "$FRONTEND_URL$path") || fail g "$path did not answer 200"
    grep -q '<div id="root"></div>' <<< "$page" || fail g "$path is not the application shell"
  done
  headers=$(curl -sfI --max-time 10 "$FRONTEND_URL/login" | tr -d '\r')
  site=$(docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$FRONTEND_IMAGE" \
    | sed -n 's/^SITE_ORIGIN=//p')
  [ -n "$site" ] || fail g "the frontend image does not give SITE_ORIGIN"
  policy="default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src $site https://challenges.cloudflare.com; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'"
  for path in 'X-Content-Type-Options: nosniff' \
    'Referrer-Policy: strict-origin-when-cross-origin' \
    "Content-Security-Policy: $policy" \
    'Cache-Control: no-cache' \
    'X-Robots-Tag: noindex, nofollow' \
    'Server: nginx'; do
    grep -qixF "$path" <<< "$headers" || fail g "/login lacks the header $path"
  done
  asset=$(grep -o '/assets/[^"]*\.js' <<< "$page" | head -n 1) || fail g "the shell loads no script"
  for path in /login "$asset"; do
    headers=$(curl -sfI --max-time 10 -H 'X-Forwarded-Proto: https' "$FRONTEND_URL$path" | tr -d '\r') \
      || fail g "$path did not answer 200"
    grep -qix 'Strict-Transport-Security: max-age=31536000' <<< "$headers" \
      || fail g "$path does not send HSTS behind HTTPS"
    headers=$(curl -sfI --max-time 10 "$FRONTEND_URL$path" | tr -d '\r') || fail g "$path did not answer 200"
    if grep -qi '^Strict-Transport-Security:' <<< "$headers"; then
      fail g "$path sends HSTS over HTTP"
    fi
  done
  headers=$(curl -sfI --max-time 10 "$FRONTEND_URL$asset" | tr -d '\r') || fail g "$asset did not answer 200"
  grep -qix 'Cache-Control: public, max-age=31536000, immutable' <<< "$headers" \
    || fail g "$asset is not cached as immutable"
  grep -qix 'X-Robots-Tag: noindex, nofollow' <<< "$headers" \
    || fail g "$asset is not kept out of search engines"
  [ "$(status_of "$FRONTEND_URL/assets/missing.js" "$APP_HOST")" = 404 ] \
    || fail g "a missing asset does not answer 404"
  wait_for 30 answers "$FRONTEND_URL/api/health" "$APP_HOST" \
    || fail g "/api/health does not answer 200 through nginx"
  [ "$(docker exec "$FRONTEND" id -u)" != 0 ] || fail g "nginx runs as root"
  callback_answers 302 || fail g "the sign-in callback does not answer 302 through nginx"
  ok g "frontend: shell on / and /login, missing asset 404, /api proxied to the backend"
}

remaining_requests() {
  curl -sf --max-time 10 -o /dev/null -D - -H "Host: $APP_HOST" \
    -H "X-Forwarded-For: $2" "$1/api/health" \
    | tr -d '\r' | sed -n 's/^x-ratelimit-remaining: //Ip'
}

check_visitor_address() {
  local first forged direct other
  FOCUS=$FRONTEND
  first=$(remaining_requests "$FRONTEND_URL" '198.51.100.1, 203.0.113.10')
  forged=$(remaining_requests "$FRONTEND_URL" '198.51.100.2, 203.0.113.10')
  direct=$(remaining_requests "$BACKEND_URL" '198.51.100.3, 203.0.113.10')
  other=$(remaining_requests "$FRONTEND_URL" '198.51.100.1, 203.0.113.11')
  [ "$first $forged $direct $other" = '299 298 297 299' ] \
    || fail l "the remaining requests are $first, $forged, $direct and $other instead of 299, 298, 297 and 299"
  ok l "visitor address: same one through nginx and directly, a forged one gives no new quota"
}

check_graceful_stop() {
  local account saved
  FOCUS=$BACKEND
  account=$(db_query "SELECT id, session_version FROM $DB_DATABASE.users WHERE email = 'firedrox@demo.invalid'")
  node "$SCRIPTS/smoke-helper.mjs" graceful-stop "$BACKEND" \
    "${BACKEND_URL##*:}" "$APP_HOST" "$APP_ORIGIN" $account
  saved=$(db_query "SELECT COUNT(*) FROM $DB_DATABASE.skills WHERE name = 'Graceful stop'")
  [ "$saved" = 1 ] || fail h "the request in progress was not saved"
}

check_frontend_logs() {
  local logs line
  FOCUS=$FRONTEND
  wait_for 30 callback_answers 502 \
    || fail j "the sign-in callback does not answer 502 once the backend is stopped"
  logs=$(docker logs "$FRONTEND" 2>&1)
  case $logs in
    *test-code* | *test-state*) fail j "the query of the sign-in callback is in the logs" ;;
  esac
  for line in "GET $CALLBACK_PATH HTTP/1.1\" 302" \
    "GET $CALLBACK_PATH HTTP/1.1\" 502" \
    'GET /login HTTP/1.1" 200'; do
    grep -qF "\"$line " <<< "$logs" || fail j "no access line for $line"
  done
  ok j "frontend logs: method, path and status of each request, no query string, backend up or stopped"
}

check_image_content
start_services
check_missing_variable
check_failing_migration
check_failing_startup
start_frontend
check_start
check_portfolio
check_sharp
check_share_image
check_frontend
check_visitor_address
check_graceful_stop
check_frontend_logs
echo "All image checks passed"

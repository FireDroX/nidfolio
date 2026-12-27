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
PREFIX="nidfolio-trial-${TRIAL_ID:-$$}"
REGISTRY="$PREFIX-registry"
DB="$PREFIX-db"
STORAGE="$PREFIX-storage"
DATABASE_NET="$PREFIX-database"
STORAGE_NET="$PREFIX-objects"
BACKEND="$PREFIX-backend-1"
FRONTEND="$PREFIX-frontend-1"
UPGRADE=TrialUpgrade1999000000000
UNHEALTHY=TrialColumn1999000000001
FAILING=TrialFailing1999000000002
STUCK=TrialStuck1999000000003

if docker ps -a --format '{{.Names}}' | grep -q "^$PREFIX-" \
  || docker network inspect "$DATABASE_NET" > /dev/null 2>&1; then
  echo "Docker objects named $PREFIX already exist, choose another TRIAL_ID" >&2
  exit 1
fi

random_secret() {
  openssl rand -hex 32
}

free_port() {
  node "$SCRIPTS/smoke-helper.mjs" free-port
}

WORK=$(mktemp -d)
APP="$WORK/app"
IMAGES=

unset BIND_ADDRESS BACKEND_HOST_PORT DASHBOARD_HOST_PORT DATABASE_NETWORK STORAGE_NETWORK \
  BACKEND_MEM_LIMIT LOG_DRIVER NIDFOLIO_IMAGE NIDFOLIO_TAG
export COMPOSE_PROJECT_NAME=$PREFIX

cleanup() {
  local status=$?
  trap - EXIT
  if [ -f "$APP/.env" ]; then
    NIDFOLIO_TAG=cleanup docker compose --project-directory "$APP" -f "$APP/docker-compose.prod.yml" \
      down --volumes --remove-orphans > /dev/null 2>&1 || true
  fi
  docker rm -fv "$REGISTRY" "$DB" "$STORAGE" > /dev/null 2>&1 || true
  docker network rm "$DATABASE_NET" "$STORAGE_NET" > /dev/null 2>&1 || true
  if [ -n "$IMAGES" ]; then
    docker images --format '{{.Repository}}:{{.Tag}}' | grep "^$IMAGES-" \
      | xargs docker rmi > /dev/null 2>&1 || true
  fi
  rm -rf "$WORK"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

ok() {
  echo "ok $1"
}

fail() {
  echo "FAIL $1" >&2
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

db_query() {
  MYSQL_PWD="$DB_PASSWORD" docker exec -e MYSQL_PWD "$DB" mariadb -uroot -N -B trial -e "$1"
}

db_ready() {
  MYSQL_PWD="$DB_PASSWORD" docker exec -e MYSQL_PWD "$DB" \
    mariadb-admin ping -h 127.0.0.1 -uroot --silent
}

storage_ready() {
  docker exec "$STORAGE" curl -sf http://127.0.0.1:9000/health
}

migration_count() {
  db_query 'SELECT COUNT(*) FROM migrations'
}

table_exists() {
  [ "$(db_query "SHOW TABLES LIKE '$1'")" = "$1" ]
}

has_column() {
  [ -n "$(db_query "SHOW COLUMNS FROM $1 LIKE '$2'")" ]
}

answers() {
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "Host: app.deploy.test" "$1")" = 200 ]
}

serving() {
  local tag=$1 container
  for container in "$BACKEND" "$FRONTEND"; do
    [ "$(docker inspect -f '{{.Config.Image}}' "$container" | sed 's/.*://')" = "$tag" ] || return 1
  done
  answers "http://127.0.0.1:$BACKEND_PORT/api/health" && answers "http://127.0.0.1:$DASHBOARD_PORT/"
}

kept_data() {
  [ "$(db_query 'SELECT note FROM trial_marker')" = kept ]
}

deploy() {
  local name
  STATUS=0
  "$APP/scripts/deploy.sh" "$@" > "$WORK/output" 2>&1 || STATUS=$?
  cat "$WORK/output" >> "$WORK/all-output"
  for name in $SECRET_NAMES; do
    if grep -qF "${!name}" "$WORK/output"; then
      fail "the value of $name is in the output of deploy.sh"
    fi
  done
  echo "--- deploy.sh $* (exit code $STATUS)"
  sed 's/^/    /' "$WORK/output"
}

printed() {
  grep -qF -- "$1" "$WORK/output"
}

last_healthy() {
  [ "$(cat "$APP/.last-healthy-tag")" = "$1" ]
}

migration() {
  local name=$1 up=$2 down=$3
  cat > "$WORK/context/$name.js" <<EOF
export class $name {
  async up(queryRunner) {
    await queryRunner.query('$up');
  }
  async down(queryRunner) {
    await queryRunner.query('$down');
  }
}
EOF
}

publish() {
  docker push --quiet "$1" > /dev/null
  docker rmi "$1" > /dev/null
}

publish_images() {
  local tag
  mkdir "$WORK/context"
  migration "$UPGRADE" 'CREATE TABLE trial_upgrade (id INT)' 'DROP TABLE trial_upgrade'
  migration "$UNHEALTHY" 'ALTER TABLE trial_upgrade ADD COLUMN note INT' 'ALTER TABLE trial_upgrade DROP COLUMN note'
  migration "$FAILING" 'ALTER TABLE trial_missing ADD COLUMN note INT' 'SELECT 1'
  migration "$STUCK" 'SELECT 1' 'DROP TABLE trial_gate'

  docker tag "$BACKEND_IMAGE" "$IMAGES-backend:v1"
  docker build --quiet -t "$IMAGES-backend:v2" -f - "$WORK/context" > /dev/null <<EOF
FROM $BACKEND_IMAGE
COPY $UPGRADE.js dist/database/migrations/
EOF
  docker build --quiet -t "$IMAGES-backend:v3" -f - "$WORK/context" > /dev/null <<EOF
FROM $IMAGES-backend:v2
COPY $UNHEALTHY.js dist/database/migrations/
USER root
RUN sed -i "s/return { status: 'ok' };/throw new Error('trial');/" dist/health/health.controller.js \\
    && grep -q "Error('trial')" dist/health/health.controller.js
USER node
EOF
  docker build --quiet -t "$IMAGES-backend:v4" -f - "$WORK/context" > /dev/null <<EOF
FROM $IMAGES-backend:v2
COPY $FAILING.js dist/database/migrations/
EOF
  docker build --quiet -t "$IMAGES-backend:v5" -f - "$WORK/context" > /dev/null <<EOF
FROM $IMAGES-backend:v3
COPY $STUCK.js dist/database/migrations/
EOF
  docker tag "$IMAGES-backend:v5" "$IMAGES-backend:v6"
  for tag in v1 v2 v3 v4 v5 v6; do
    docker tag "$FRONTEND_IMAGE" "$IMAGES-frontend:$tag"
    publish "$IMAGES-frontend:$tag"
  done
  for tag in v6 v5 v4 v3 v2 v1; do
    publish "$IMAGES-backend:$tag"
  done
}

start_services() {
  local port
  port=$(free_port)
  docker run -d --name "$REGISTRY" --network host -e REGISTRY_HTTP_ADDR="127.0.0.1:$port" registry:2 > /dev/null
  IMAGES="127.0.0.1:$port/nidfolio"
  wait_for 30 docker exec "$REGISTRY" wget -q -O /dev/null "http://127.0.0.1:$port/v2/" \
    || fail "the registry did not start"

  docker network create --internal "$DATABASE_NET" > /dev/null
  docker network create --internal "$STORAGE_NET" > /dev/null
  MARIADB_ROOT_PASSWORD="$DB_PASSWORD" \
    docker run -d --name "$DB" --network "$DATABASE_NET" --network-alias db \
    -e MARIADB_ROOT_PASSWORD -e MARIADB_DATABASE=trial mariadb:11 > /dev/null
  RUSTFS_ACCESS_KEY=trial RUSTFS_SECRET_KEY="$MINIO_SECRET_KEY" \
    docker run -d --name "$STORAGE" --network "$STORAGE_NET" --network-alias storage \
    -e RUSTFS_ACCESS_KEY -e RUSTFS_SECRET_KEY -e RUSTFS_ADDRESS=:9000 \
    -e RUSTFS_CONSOLE_ENABLE=false rustfs/rustfs:latest /data > /dev/null
  wait_for 120 db_ready || fail "MariaDB did not become ready"
  wait_for 60 storage_ready || fail "the object storage did not become ready"
}

write_project() {
  local name
  mkdir -p "$APP/scripts"
  cp "$ROOT/docker-compose.prod.yml" "$APP/"
  cp "$ROOT/scripts/deploy.sh" "$APP/scripts/"
  BACKEND_PORT=$(free_port)
  DASHBOARD_PORT=$(free_port)
  (
    umask 077
    cat > "$APP/.env" <<EOF
NIDFOLIO_IMAGE=$IMAGES
APP_NAME=Trial
APP_ORIGIN=https://app.deploy.test
SITE_ORIGIN=https://deploy.test
PROJECTS_ORIGIN=https://deploy.test
TRUST_PROXY_HOPS=1
DB_HOST=db
DB_PORT=3306
DB_USERNAME=root
DB_DATABASE=trial
MINIO_ENDPOINT=storage
MINIO_PORT=9000
MINIO_ACCESS_KEY=trial
MINIO_BUCKET=trial
MINIO_USE_SSL=false
LEGAL_PUBLISHER=Camille Exemple
LEGAL_CONTACT_EMAIL=contact@example.org
LEGAL_HOST=Exemple Hebergement, Paris, France
LEGAL_NETWORK_PROVIDER=Cloudflare
TURNSTILE_SITE_KEY=trial-turnstile-site-key
BACKEND_HOST_PORT=$BACKEND_PORT
DASHBOARD_HOST_PORT=$DASHBOARD_PORT
DATABASE_NETWORK=$DATABASE_NET
STORAGE_NETWORK=$STORAGE_NET
LOG_DRIVER=json-file
EOF
    for name in $SECRET_NAMES; do
      echo "$name=${!name}" >> "$APP/.env"
    done
  )
}

SECRET_NAMES="DB_PASSWORD MINIO_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET TURNSTILE_SECRET_KEY"
for name in $SECRET_NAMES; do
  printf -v "$name" '%s' "$(random_secret)"
done

start_services
publish_images
write_project

deploy v1
[ "$STATUS" = 0 ] || fail "the first deployment failed"
serving v1 || fail "v1 is not serving"
db_query "CREATE TABLE trial_marker (note VARCHAR(10)); INSERT INTO trial_marker VALUES ('kept')"
initial=$(migration_count)
ok "first deployment: v1 answers"

deploy v2
[ "$STATUS" = 0 ] || fail "the upgrade failed"
serving v2 || fail "v2 is not serving"
table_exists trial_upgrade || fail "the migration of v2 did not run"
[ "$(migration_count)" = $((initial + 1)) ] || fail "the migration of v2 is not recorded"
ok "upgrade with a new migration: v2 answers"

deploy v3
[ "$STATUS" = 1 ] || fail "an unhealthy version must give exit code 1"
printed "Reverting the migration $UNHEALTHY" || fail "the migration of v3 was not run then reverted"
serving v2 || fail "v2 is not back in service"
if has_column trial_upgrade note; then
  fail "the migration of v3 is still applied"
fi
[ "$(migration_count)" = $((initial + 1)) ] || fail "the migration table is not the one of v2"
kept_data || fail "the data is gone"
ok "unhealthy version: its migration reverted, v2 back in service, exit code 1"

before=$(docker inspect -f '{{.Id}} {{.State.StartedAt}}' "$BACKEND")
deploy v9
[ "$STATUS" = 1 ] || fail "a missing tag must give exit code 1"
printed 'nothing was changed' || fail "the failed pull is not reported"
[ "$(docker inspect -f '{{.Id}} {{.State.StartedAt}}' "$BACKEND")" = "$before" ] \
  || fail "the running container was touched"
serving v2 || fail "v2 is not serving"
ok "missing tag: the running version is untouched"

cp "$APP/.env" "$WORK/env"
head="head$(random_secret)"
tail="tail$(random_secret)"
printf 'TRIAL_DOLLAR=%s$%s\n' "$head" "$tail" >> "$APP/.env"
deploy v2
cp "$WORK/env" "$APP/.env"
[ "$STATUS" = 1 ] || fail "an unquoted \$ in .env must stop the deployment"
printed 'cannot be read' || fail "the refused configuration is not reported"
if printed "$head" || printed "$tail"; then
  fail "a part of a value of .env is in the output"
fi
[ "$(docker inspect -f '{{.Id}} {{.State.StartedAt}}' "$BACKEND")" = "$before" ] \
  || fail "the running container was touched"
ok "unquoted \$ in .env: nothing changed, no part of the value printed"

deploy v4
[ "$STATUS" = 1 ] || fail "a failing migration must give exit code 1"
printed 'did not complete' && grep -qx "$FAILING" "$WORK/output" || fail "the pending migration is not named"
serving v2 || fail "v2 is not back in service"
[ "$(migration_count)" = $((initial + 1)) ] || fail "the migration table is not the one of v2"
kept_data || fail "the data is gone"
ok "failing migration: v2 back in service, the pending migration named"

deploy v5
[ "$STATUS" = 1 ] || fail "a failed return must give exit code 1"
printed 'the backend is stopped' || fail "the failed return is not reported"
last_healthy v2 || fail "v2 is no longer recorded as the last healthy version"
db_query 'CREATE TABLE trial_gate (id INT)'
deploy v6
[ "$STATUS" = 1 ] || fail "an unhealthy version must give exit code 1"
printed 'Version v2 is back in service' || fail "the return did not go to the last healthy version"
serving v2 || fail "v2 is not back in service"
last_healthy v2 || fail "v2 is not recorded as the last healthy version"
if has_column trial_upgrade note; then
  fail "the migration of v3 is still applied"
fi
[ "$(migration_count)" = $((initial + 1)) ] || fail "the migration table is not the one of v2"
kept_data || fail "the data is gone"
ok "failed return then failed deployment: v2, the last healthy version, back in service"

deploy --rollback v1
[ "$STATUS" = 0 ] || fail "the rollback failed"
printed "Reverting the migration $UPGRADE" || fail "the migration of v2 was not reverted"
serving v1 || fail "v1 is not serving"
last_healthy v1 || fail "the rollback is not recorded as the last healthy version"
if table_exists trial_upgrade; then
  fail "the table of v2 is still there"
fi
[ "$(migration_count)" = "$initial" ] || fail "the migration table is not the one of v1"
kept_data || fail "the data is gone"
ok "rollback with a migration: v1 answers, data kept"

docker restart "$DB" "$STORAGE" > /dev/null
wait_for 120 db_ready || fail "MariaDB did not come back"
wait_for 60 storage_ready || fail "the object storage did not come back"
docker restart "$BACKEND" "$FRONTEND" > /dev/null
wait_for 120 serving v1 || fail "v1 does not answer after the restart"
kept_data || fail "the data is gone"
ok "restarted containers: data kept"

if grep -Eq 'SELECT |INSERT INTO|DELETE FROM|CREATE TABLE|ALTER TABLE|DROP TABLE' "$WORK/all-output"; then
  fail "deploy.sh printed SQL"
fi
ok "output of deploy.sh: no secret value, no SQL"
echo "All deployment checks passed"

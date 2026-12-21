#!/bin/sh
# MariaDB and S3-compatible storage for the e2e tests. Started with
# `docker run -d` rather than as `services:` so they boot while the job
# installs dependencies, and because services can't override CMD.
set -e

LOG_DIR="${RUNNER_TEMP:-/tmp}"

case "$1" in
  start)
    nohup docker run -d --name mariadb -p "$DB_PORT:3306" --tmpfs /var/lib/mysql \
      -e MARIADB_ROOT_PASSWORD="$DB_PASSWORD" -e MARIADB_DATABASE="$DB_DATABASE" \
      mariadb:11 > "$LOG_DIR/mariadb-start.log" 2>&1 &
    nohup docker run -d --name minio -p "$MINIO_PORT:9000" \
      -e RUSTFS_ACCESS_KEY="$MINIO_ACCESS_KEY" -e RUSTFS_SECRET_KEY="$MINIO_SECRET_KEY" \
      -e RUSTFS_ADDRESS=":9000" -e RUSTFS_CONSOLE_ENABLE="false" \
      rustfs/rustfs:latest /data > "$LOG_DIR/minio-start.log" 2>&1 &
    ;;
  wait)
    for _ in $(seq 1 120); do
      if docker exec mariadb mariadb-admin ping -h 127.0.0.1 -uroot -p"$DB_PASSWORD" --silent 2> /dev/null \
        && curl -sf "http://127.0.0.1:$MINIO_PORT/health" > /dev/null; then
        exit 0
      fi
      sleep 1
    done
    cat "$LOG_DIR/mariadb-start.log" "$LOG_DIR/minio-start.log"
    docker logs mariadb || true
    docker logs minio || true
    echo "MariaDB or object storage did not become healthy in time" >&2
    exit 1
    ;;
  *)
    echo "usage: $0 start|wait" >&2
    exit 2
    ;;
esac

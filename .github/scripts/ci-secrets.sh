#!/bin/sh
# Random secrets for one CI job, exported to its later steps through
# GITHUB_ENV and masked in the logs.
set -e

for name in DB_PASSWORD MINIO_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET; do
  value="$(openssl rand -hex 32)"
  echo "::add-mask::$value"
  echo "$name=$value" >> "$GITHUB_ENV"
done

#!/usr/bin/env bash
set -euo pipefail
exec < /dev/null

HEALTHY_TAG_FILE=.last-healthy-tag

usage() {
  echo "usage: $0 [--rollback] <tag>" >&2
  exit 2
}

die() {
  echo "$1" >&2
  exit 1
}

compose() {
  local tag=$1
  shift
  NIDFOLIO_TAG=$tag docker compose -f docker-compose.prod.yml "$@"
}

typeorm() {
  local tag=$1
  compose "$tag" run --rm --no-deps -T backend node node_modules/typeorm/cli.js \
    "migration:$2" -d dist/config/data-source.js 2> /dev/null
}

list_migrations() {
  local output
  output=$(typeorm "$1" show) || return 1
  output=$(printf '%s\n' "$output" | sed -e "s/$(printf '\033')\[[0-9;]*m//g" \
    | sed -n -e 's/^\[X\] \([0-9][0-9]*\) \([A-Za-z0-9_]*\)$/X \1 \2/p' \
      -e 's/^\[ \] \([A-Za-z0-9_]*\)$/- 0 \1/p')
  [ -n "$output" ] || return 1
  printf '%s\n' "$output"
}

knows() {
  awk -v name="$2" '$3 == name { found = 1 } END { exit !found }' <<< "$1"
}

running_tag() {
  local ids id image
  ids=$(compose none ps -a -q backend) || die "Could not look for the running version"
  for id in $ids; do
    [ "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.oneoff"}}' "$id")" = False ] || continue
    image=$(docker inspect -f '{{.Config.Image}}' "$id")
    echo "${image##*:}"
    return 0
  done
}

start() {
  compose "$1" up -d --wait --wait-timeout 180 || return 1
  { echo "$1" > "$HEALTHY_TAG_FILE.new" && mv "$HEALTHY_TAG_FILE.new" "$HEALTHY_TAG_FILE"; } \
    || echo "Could not record $1 as the last healthy version" >&2
}

healthy_tag() {
  [ ! -f "$HEALTHY_TAG_FILE" ] || cat "$HEALTHY_TAG_FILE"
}

go_back() {
  local from=$1 to=$2 current known executed name unknown last
  local stuck="the backend is stopped. Once the cause is fixed, run: $0 --rollback $to"
  compose "$from" stop backend || die "Could not stop the backend of $from"
  known=$(list_migrations "$to") || die "Could not list the migrations of $to: $stuck"

  while true; do
    current=$(list_migrations "$from") || die "Could not list the migrations of $from: $stuck"
    executed=$(awk '$1 == "X" { print $2, $3 }' <<< "$current" | sort -rn | awk '{ print $2 }')
    unknown=
    for name in $executed; do
      knows "$known" "$name" || unknown="$unknown $name"
    done
    [ -n "$unknown" ] || break
    last=${executed%%$'\n'*}
    knows "$known" "$last" \
      && die "The last executed migration, $last, is known to $to but these older ones are not:$unknown. Revert them by hand (docs/deployment.md): $stuck"
    echo "Reverting the migration $last"
    typeorm "$from" revert > /dev/null || die "Reverting the migration $last failed, check the schema by hand (docs/deployment.md): $stuck"
  done

  start "$to"
}

deploy() {
  local tag=$1 previous current pending
  previous=$(healthy_tag)
  compose "$tag" pull --quiet || die "Could not pull the images of $tag: nothing was changed"
  if start "$tag"; then
    echo "Version $tag is running"
    return 0
  fi

  echo "Version $tag did not become healthy. Its logs, on the server: journalctl CONTAINER_NAME=${COMPOSE_PROJECT_NAME:-nidfolio-prod}-backend-1 --since -15min" >&2
  [ -n "$previous" ] || die "No version has been healthy yet: there is no version to go back to"
  [ "$previous" != "$tag" ] || die "Version $tag is the last healthy one: there is no other version to go back to"

  compose "$tag" stop backend || die "Could not stop the backend of $tag"
  if current=$(list_migrations "$tag"); then
    pending=$(awk '$1 == "-" { print $3 }' <<< "$current")
    if [ -n "$pending" ]; then
      echo "Migrations of $tag that did not complete:" >&2
      echo "$pending" >&2
      echo "MariaDB does not undo DDL: check the schema by hand (docs/deployment.md)" >&2
    fi
  fi

  go_back "$tag" "$previous" || die "Version $previous did not become healthy either"
  die "Version $previous is back in service, $tag was not deployed"
}

rollback() {
  local tag=$1 running
  running=$(running_tag)
  [ -n "$running" ] || die "Nothing is deployed: there is no version to roll back from"
  compose "$tag" pull --quiet --policy missing || die "Could not pull the images of $tag: nothing was changed"
  go_back "$running" "$tag" || die "Version $tag did not become healthy"
  echo "Version $tag is running"
}

action=deploy
if [ "${1:-}" = --rollback ]; then
  action=rollback
  shift
fi
[ "$#" -eq 1 ] && [[ $1 =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]*$ ]] || usage

cd "$(dirname "$0")/.."
check=$(compose "$1" config --quiet 2>&1) && [ -z "$check" ] \
  || die "docker-compose.prod.yml or .env cannot be read. On the server, run: NIDFOLIO_TAG=$1 docker compose -f docker-compose.prod.yml config --quiet"
"$action" "$1"

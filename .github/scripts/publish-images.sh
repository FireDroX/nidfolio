#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <backend image> <frontend image>" >&2
  exit 2
fi

registry=${REGISTRY:-ghcr.io}
repository=$(printf '%s' "${GITHUB_REPOSITORY:?}" | tr '[:upper:]' '[:lower:]')
revision=${GITHUB_SHA:?}

publish() {
  local image=$1 target="$registry/$repository-$2" version answer
  version=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.version"}}' "$image")
  if [ -z "$version" ]; then
    echo "::error::$image has no version label" >&2
    return 1
  fi

  docker tag "$image" "$target:sha-$revision"
  docker push "$target:sha-$revision"

  if answer=$(docker buildx imagetools inspect "$target:$version" 2>&1); then
    echo "::warning::$target:$version is already published and was left untouched"
  elif grep -qF "$target:$version: not found" <<< "$answer"; then
    docker tag "$image" "$target:$version"
    docker push "$target:$version"
  else
    echo "$answer" >&2
    echo "::error::Could not check whether $target:$version is already published" >&2
    return 1
  fi
}

publish "$1" backend
publish "$2" frontend

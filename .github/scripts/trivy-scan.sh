#!/usr/bin/env bash
set -euo pipefail

TRIVY_IMAGE=aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36

case "${1:-} $#" in
  'repository 2' | 'image 3') ;;
  *)
    echo "usage: $0 repository <report.sarif>" >&2
    echo "       $0 image <image> <report.sarif>" >&2
    exit 2
    ;;
esac

MODE=$1
REPORT=${!#}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
trap 'exit 130' INT TERM

mkdir "$WORK/cache"
cp "$ROOT/.trivyignore.yaml" "$WORK/.trivyignore.yaml"

if [ "$MODE" = repository ]; then
  mkdir "$WORK/repository"
  git -C "$ROOT" ls-files -z | tar -C "$ROOT" --null -T - -cf - | tar -xf - -C "$WORK/repository"
  directory=/work/repository
  scan=(fs --scanners 'vuln,secret,misconfig' .)
else
  name=${2##*/}
  name=${name%%[:@]*}
  docker save -o "$WORK/$name.tar" "$2"
  directory=/work
  scan=(image --scanners 'vuln,secret' --input "$name.tar")
fi

run_trivy() {
  docker run --rm --user "$(id -u):$(id -g)" -v "$WORK:/work" -w "$directory" "$TRIVY_IMAGE" \
    "${scan[@]}" --cache-dir /work/cache --severity HIGH,CRITICAL \
    --ignorefile /work/.trivyignore.yaml \
    --no-progress --skip-version-check --disable-telemetry "$@"
}

run_trivy --format sarif --output /work/report.sarif
cp "$WORK/report.sarif" "$REPORT"
run_trivy --ignore-unfixed --exit-code 1 --skip-db-update --skip-check-update

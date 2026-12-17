#!/usr/bin/env sh
set -eu

: "${BB_GO_URL:?Set the public BB_GO_URL}"
: "${BB_GO_HEALTH_URL:=$BB_GO_URL/}"

status="$(curl -L --fail --silent --show-error --output /dev/null --write-out '%{http_code}' "$BB_GO_HEALTH_URL")"
if [ "$status" != "200" ]; then
  echo "BB GO health check failed with HTTP $status" >&2
  exit 1
fi

echo "BB GO healthy: HTTP $status"

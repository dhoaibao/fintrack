#!/usr/bin/env bash
# Builds both production images and runs infra/docker-compose.yml on this
# machine as the project fintrack-smoke, with throwaway values. The containers,
# the network, and the volume are removed at the end; the images are kept.
set -euo pipefail

cd "$(dirname "$0")/.."

# A variable of the shell would win over the env file, a real key included.
unset IMAGE_PREFIX IMAGE_TAG WEB_PORT POSTGRES_PASSWORD BETTER_AUTH_SECRET \
  BETTER_AUTH_URL BREVO_API_KEY EMAIL_FROM AI_MASTER_KEY AI_ALLOWED_ORIGINS \
  GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET ADMIN_ORIGIN \
  COMPOSE_FILE COMPOSE_PROFILES COMPOSE_PROJECT_NAME

port="${SMOKE_WEB_PORT:-18080}"
base="http://127.0.0.1:$port"
work="$(mktemp -d)"

cat >"$work/env" <<EOF
IMAGE_PREFIX=fintrack-smoke
IMAGE_TAG=local
WEB_PORT=$port
POSTGRES_PASSWORD=$(openssl rand -hex 16)
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
BETTER_AUTH_URL=$base
BREVO_API_KEY=smoke-test-not-a-key
EMAIL_FROM=noreply@example.com
EOF

compose() {
  docker compose -p fintrack-smoke -f infra/docker-compose.yml \
    --env-file "$work/env" "$@" </dev/null
}

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

started=
cleanup() {
  status=$?
  if [[ -n $started ]]; then
    if ((status != 0)); then
      compose ps --all >&2 || true
      compose logs --tail 50 >&2 || true
    fi
    compose --profile tools down --volumes --remove-orphans || status=1
  fi
  rm -r "$work"
  exit "$status"
}
trap cleanup EXIT

docker build -f apps/api/Dockerfile -t fintrack-smoke-api:local .
docker build -f apps/web/Dockerfile -t fintrack-smoke-web:local .

# Neither image may hold an env file or run as root.
for image in fintrack-smoke-api:local fintrack-smoke-web:local; do
  user_id="$(docker run --rm --entrypoint id "$image" -u)"
  [[ $user_id != 0 ]] || fail "$image runs as root"
  env_files="$(docker run --rm --user 0 --entrypoint find "$image" / -xdev \
    \( -name .env -o -name '.env.*' \) ! -name .env.example)"
  [[ -z $env_files ]] || fail "$image holds env files: $env_files"
done
docker run --rm --entrypoint test fintrack-smoke-api:local ! -e /app/apps/e2e ||
  fail 'the api image holds apps/e2e'

started=yes
compose --profile tools run --rm -T migrate
compose up -d --wait --wait-timeout 120

running="$(compose ps --status running --services | sort | tr '\n' ' ')"
[[ $running == 'api postgres web worker ' ]] || fail "running services: $running"

published="$(compose port web 8080)"
[[ $published == "127.0.0.1:$port" ]] || fail "web is published on $published"
for service in postgres api worker web; do
  bindings="$(docker inspect --format '{{range $p, $b := .HostConfig.PortBindings}}{{range $b}}{{.HostIp}}:{{.HostPort}} {{end}}{{end}}' "$(compose ps -q "$service")")"
  expected=
  [[ $service != web ]] || expected="127.0.0.1:$port "
  [[ $bindings == "$expected" ]] || fail "$service publishes: $bindings"
done

# get PATH: leaves the status in $code, the headers and the body in files.
get() {
  code="$(curl -sS --max-time 10 -D "$work/headers" -o "$work/body" \
    -w '%{http_code}' "$base$1")"
}

has_header() {
  grep -qiE "^$1: $2"$'\r?$' "$work/headers"
}

check_security_headers() {
  local header
  for header in 'Strict-Transport-Security: max-age=31536000' \
    'X-Content-Type-Options: nosniff' \
    'Referrer-Policy: strict-origin-when-cross-origin' \
    'X-Frame-Options: DENY'; do
    has_header "${header%%: *}" "${header#*: }" || fail "$1 lacks $header"
  done
  ! grep -qi '^Content-Security-Policy:' "$work/headers" ||
    fail "$1 has a Content-Security-Policy"
}

for path in / /transactions; do
  get "$path"
  [[ $code == 200 ]] || fail "$path answered $code"
  grep -q 'id="root"' "$work/body" || fail "$path is not the app"
  has_header Cache-Control no-cache || fail "$path may be cached"
  check_security_headers "$path"
done

asset="$(grep -oE '/assets/[^"]+\.js' "$work/body" | head -n 1)"
get "$asset"
[[ $code == 200 ]] || fail "$asset answered $code"
has_header Cache-Control 'public, max-age=31536000, immutable' ||
  fail "$asset is not cached as immutable"
check_security_headers "$asset"

get /api/health
[[ $code == 200 && $(<"$work/body") == '{"status":"ok"}' ]] ||
  fail "/api/health answered $code"
check_security_headers /api/health

get /api/auth-config
[[ $code == 200 && $(<"$work/body") == '{"google":false}' ]] ||
  fail 'Google must be off without credentials'
has_header Cache-Control no-store || fail 'auth capability may be cached'

get /api/no-such-route
[[ $code == 404 ]] || fail "an unknown API path answered $code"
! grep -q 'id="root"' "$work/body" || fail 'an unknown API path returned the app'

# The address that the host nginx sets must reach Better Auth unchanged.
code="$(curl -sS --max-time 10 -o "$work/body" -w '%{http_code}' \
  -H 'Content-Type: application/json' -H "Origin: $base" \
  -H 'X-Forwarded-For: 203.0.113.7' \
  --data '{"email":"smoke@example.com","password":"not-the-password"}' \
  "$base/api/auth/sign-in/email")"
[[ $code == 401 ]] || fail "the sign-in attempt answered $code"
counted="$(compose exec -T postgres psql -U fintrack -d fintrack -tAc \
  "select count(*) from rate_limits where key like '203.0.113.7%'")"
[[ $counted -ge 1 ]] || fail 'the sign-in was not counted under the forwarded address'

# Only exercise OAuth initiation and a callback that cannot contact Google.
printf '\nGOOGLE_CLIENT_ID=smoke-google-client\nGOOGLE_CLIENT_SECRET=smoke-google-not-a-secret\n' >>"$work/env"
compose up -d --wait --wait-timeout 120 --no-deps --force-recreate api web
get /api/auth-config
[[ $code == 200 && $(<"$work/body") == '{"google":true}' ]] ||
  fail 'configured Google capability was not forwarded'
for service in worker web; do
  compose exec -T "$service" sh -c 'test -z "${GOOGLE_CLIENT_ID+x}${GOOGLE_CLIENT_SECRET+x}"' ||
    fail "$service received Google settings"
done

code="$(curl -sS --max-time 10 -o "$work/body" -w '%{http_code}' \
  -H 'Content-Type: application/json' -H "Origin: $base" \
  -H 'X-Forwarded-For: 203.0.113.8' --data '{"provider":"google"}' \
  "$base/api/auth/sign-in/social")"
[[ $code == 200 ]] && grep -q 'https://accounts.google.com/' "$work/body" ||
  fail "Google initiation answered $code"

get '/api/auth/callback/google?code=smoke-callback-log-marker'
[[ $code == 302 ]] || fail "Google callback proxy answered $code"
has_header Location "$base/sign-in[?]google=failed" || fail 'Google callback exposed raw error or was routed incorrectly'
web_logs="$(compose logs --no-color web)"
[[ $web_logs != *smoke-callback-log-marker* ]] || fail 'Google callback query was logged'

echo 'Smoke test passed'

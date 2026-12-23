#!/usr/bin/env bash
# Builds the three production images and runs infra/docker-compose.yml on this
# machine as the project fintrack-smoke, with throwaway values. The containers,
# the networks, and the volume are removed at the end; the images are kept.
#
# It never reaches Cloudflare: cloudflared is created and not started. The
# tunnel, the Access check, and the client address that arrives through them are
# checked on the server (docs/runbooks/deploy-production.md).
set -euo pipefail

cd "$(dirname "$0")/.."

# A variable of the shell would win over the env file, a real key included.
unset IMAGE_PREFIX IMAGE_TAG WEB_PORT POSTGRES_PASSWORD BETTER_AUTH_SECRET \
  BETTER_AUTH_URL BREVO_API_KEY EMAIL_FROM AI_MASTER_KEY AI_ALLOWED_ORIGINS \
  GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET ADMIN_ORIGIN CLOUDFLARE_TUNNEL_TOKEN \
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
    compose --profile tools --profile admin down --volumes --remove-orphans ||
      status=1
  fi
  rm -r "$work"
  exit "$status"
}
trap cleanup EXIT

docker build -f apps/api/Dockerfile -t fintrack-smoke-api:local .
docker build -f apps/web/Dockerfile -t fintrack-smoke-web:local .
docker build -f apps/admin/Dockerfile -t fintrack-smoke-admin:local .

# No image may hold an env file or run as root.
for image in fintrack-smoke-api:local fintrack-smoke-web:local \
  fintrack-smoke-admin:local; do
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

# Without the admin profile, nothing of the admin app exists.
enabled="$(compose config --services | sort | tr '\n' ' ')"
[[ $enabled == 'api postgres web worker ' ]] || fail "enabled services: $enabled"
running="$(compose ps --status running --services | sort | tr '\n' ' ')"
[[ $running == 'api postgres web worker ' ]] || fail "running services: $running"

# The API image runs on Bun. Compose calls `node`, which the image links to Bun,
# so that the same Compose file still starts an older Node.js image (ADR-101).
runtime="$(docker run --rm --entrypoint node fintrack-smoke-api:local \
  -p process.versions.bun)"
[[ $runtime == 1.5.0 ]] || fail "node in the api image is not Bun 1.5.0: $runtime"
for service in api worker; do
  exe="$(compose exec -T "$service" readlink /proc/1/exe)"
  [[ $exe == /usr/local/bin/bun ]] || fail "$service runs $exe"
done

published="$(compose port web 8080)"
[[ $published == "127.0.0.1:$port" ]] || fail "web is published on $published"
# bindings SERVICE: the host ports that its container publishes.
bindings() {
  docker inspect --format '{{range $p, $b := .HostConfig.PortBindings}}{{range $b}}{{.HostIp}}:{{.HostPort}} {{end}}{{end}}' "$(compose ps --all -q "$1")"
}

for service in postgres api worker web; do
  bound="$(bindings "$service")"
  expected=
  [[ $service != web ]] || expected="127.0.0.1:$port "
  [[ $bound == "$expected" ]] || fail "$service publishes: $bound"
done

# get PATH: leaves the status in $code, the headers and the body in files.
get() {
  code="$(curl -sS --max-time 10 --path-as-is -D "$work/headers" \
    -o "$work/body" -w '%{http_code}' "$base$1")"
}

# The 404 page of nginx itself, so the request went no further.
refused_by_nginx() {
  [[ $code == 404 ]] && grep -q '<center>nginx</center>' "$work/body"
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

# The admin routes never pass the main site, however the path is written.
for path in /api/admin /api/admin/users /api/ADMIN/users /API/Admin/users \
  /api/%61dmin/users /api%2Fadmin/users //api/admin/users /api//admin/users \
  /api/./admin/users /api/auth/../admin/users \
  '/api/admin/users/..%2F..%2Fhealth' '/api/admin/users?query=x'; do
  get "$path"
  refused_by_nginx || fail "web let $path through: $code"
done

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

# The admin profile, with no tunnel token.
admin_origin=https://admin.smoke.test
printf 'ADMIN_ORIGIN=%s\nCOMPOSE_PROFILES=admin\n' "$admin_origin" >>"$work/env"
enabled="$(compose config --services | sort | tr '\n' ' ')"
[[ $enabled == 'admin api cloudflared postgres web worker ' ]] ||
  fail "enabled services with the admin profile: $enabled"
compose up -d --wait --wait-timeout 120 --no-deps --force-recreate api admin
compose create --no-recreate cloudflared

for service in admin cloudflared; do
  bound="$(bindings "$service")"
  [[ -z $bound ]] || fail "$service publishes: $bound"
done

networks() {
  docker inspect --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}' \
    "$(compose ps --all -q "$1")"
}
[[ $(networks cloudflared) == 'fintrack-smoke_admin-edge ' ]] ||
  fail "cloudflared is on: $(networks cloudflared)"
[[ $(networks admin) == 'fintrack-smoke_admin-edge fintrack-smoke_default ' ]] ||
  fail "admin is on: $(networks admin)"

tunnel_image="$(docker inspect --format '{{.Config.Image}}' "$(compose ps --all -q cloudflared)")"
[[ $tunnel_image =~ ^cloudflare/cloudflared:[0-9]{4}\.[0-9]+\.[0-9]+$ ]] ||
  fail "cloudflared is not pinned: $tunnel_image"
# Over the default protocol, a failed delivery logs the address with its query.
tunnel_command="$(docker inspect --format '{{join .Config.Cmd " "}}' "$(compose ps --all -q cloudflared)")"
[[ $tunnel_command == *'--protocol http2'* ]] ||
  fail "cloudflared would log searches: $tunnel_command"
# With no tunnel running, the health command has to fail by asking for /ready.
ready="$(docker run --rm --network none "$tunnel_image" \
  tunnel --metrics 127.0.0.1:20241 ready 2>&1)" && fail 'ready passed with no tunnel'
[[ $ready == */ready* ]] || fail "cloudflared has no ready command: $ready"

# admin_get PATH [CURL OPTIONS]: as get, sent from inside the admin container,
# which publishes no port.
admin_get() {
  local path="$1"
  shift
  code="$(compose exec -T admin curl -sS --max-time 10 --path-as-is \
    -D /tmp/headers -o /tmp/body -w '%{http_code}' "$@" "http://127.0.0.1:8080$path")"
  compose exec -T admin cat /tmp/headers >"$work/headers"
  compose exec -T admin cat /tmp/body >"$work/body"
}

for path in / /users/some-user; do
  admin_get "$path"
  [[ $code == 200 ]] || fail "admin $path answered $code"
  grep -q '<title>FinTrack Quản trị</title>' "$work/body" ||
    fail "admin $path is not the admin app"
  has_header Cache-Control no-cache || fail "admin $path may be cached"
  check_security_headers "admin $path"
done

asset="$(grep -oE '/assets/[^"]+\.js' "$work/body" | head -n 1)"
admin_get "$asset"
[[ $code == 200 ]] || fail "admin $asset answered $code"
has_header Cache-Control 'public, max-age=31536000, immutable' ||
  fail "admin $asset is not cached as immutable"
check_security_headers "admin $asset"

# What the API itself answers: these four routes pass.
admin_get '/api/admin/users?query=smoke-search-log-marker'
[[ $code == 401 ]] && grep -q '"UNAUTHORIZED"' "$work/body" ||
  fail "anonymous /api/admin/users on admin answered $code"
admin_get /api/auth/get-session
[[ $code == 200 ]] || fail "get-session on admin answered $code"
admin_get /api/auth/sign-out -X POST -H "Origin: $admin_origin"
[[ $code == 200 ]] || fail "sign-out on admin answered $code"
# Of the two addresses, only the one that Cloudflare sets may count.
admin_get /api/auth/sign-in/email -H "Origin: $admin_origin" \
  -H 'Content-Type: application/json' \
  -H 'CF-Connecting-IP: 203.0.113.9' -H 'X-Forwarded-For: 198.51.100.1' \
  --data '{"email":"smoke@example.com","password":"not-the-password"}'
[[ $code == 401 ]] || fail "sign-in on admin answered $code"
counted="$(compose exec -T postgres psql -U fintrack -d fintrack -tAc \
  "select count(*) filter (where key like '203.0.113.9%') > 0, count(*) filter (where key like '198.51.100.1%') from rate_limits")"
[[ $counted == 't|0' ]] || fail "the admin sign-in was counted as: $counted"

# Everything else of the API is refused, in any spelling.
for path in /api /api/ /api/health /api/auth-config /api/workspaces \
  /api/auth/sign-up/email /api/auth/sign-in/social /api/auth/request-password-reset \
  /api/auth/get-session/ /api/auth/Get-Session /API/auth/get-session \
  /api/AUTH/get-session /api/auth/sign%2Din/email /api%2Fauth/get-session \
  //api/auth/get-session /api/auth/get-session/../sign-up/email \
  /api/ADMIN/users /api/admin/%75sers /api/admin/../health \
  '/api/admin/users/..%2F..%2Fhealth'; do
  admin_get "$path"
  refused_by_nginx || fail "admin let $path through: $code"
done
admin_get /api/admin/users -X DELETE
[[ $code == 405 ]] || fail "DELETE on admin answered $code"

# A failed request must not put its search in the log either.
compose stop api
admin_get '/api/admin/users?query=smoke-failed-log-marker'
[[ $code == 502 ]] || fail "admin without the API answered $code"
admin_logs="$(compose logs --no-color admin)"
[[ $admin_logs == *'GET /api/admin/users'* ]] || fail 'admin logged no request'
[[ $admin_logs != *log-marker* ]] || fail 'an admin search was logged'

echo 'Smoke test passed'

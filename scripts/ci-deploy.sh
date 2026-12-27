#!/usr/bin/env bash
set -Eeo pipefail

trap 'echo "[CI/CD ERROR] line=${LINENO} exit=$? cmd=${BASH_COMMAND}" >&2' ERR

echo "=== [CI/CD] 0. Inisialisasi Docker & Cleanup Aman ==="
DOCKER_CMD="docker"
if ! docker ps >/dev/null 2>&1; then
  DOCKER_CMD="sudo docker"
fi

# Safe cleanup ONLY (never prune volumes, never truncate active container logs)
$DOCKER_CMD container prune -f >/dev/null 2>&1 || true
sudo -n journalctl --vacuum-size=20M >/dev/null 2>&1 || true
sudo -n apt-get clean >/dev/null 2>&1 || true

echo "Kapasitas disk sebelum pembaruan:"
df -h /

echo "=== [CI/CD] 1. Membersihkan cache lokal & sinkronisasi environment ==="
rm -rf node_modules apps/*/node_modules .turbo .mypy_cache apps/api/.venv* bin/dotenvx 2>/dev/null || true
sudo -n chown -R "$USER:$USER" . 2>/dev/null || true

sync_xendit_env() {
  local env_file="$1"
  if [ ! -f "$env_file" ]; then
    echo "[CI/CD] Skip sync_xendit_env: $env_file tidak ditemukan"
    return 0
  fi
  sudo -n chown "$USER:$USER" "$env_file" 2>/dev/null || true
  sudo -n chmod 664 "$env_file" 2>/dev/null || true
  if [ -n "${XENDIT_SECRET_KEY:-}" ]; then
    grep -vE '^(MIDTRANS_SERVER_KEY|MIDTRANS_CLIENT_KEY|MIDTRANS_IS_PRODUCTION)=' "$env_file" > "${env_file}.tmp" || true
    mv "${env_file}.tmp" "$env_file" || sudo -n mv "${env_file}.tmp" "$env_file"
    for kv in "XENDIT_SECRET_KEY=$XENDIT_SECRET_KEY" "XENDIT_CALLBACK_TOKEN=${XENDIT_CALLBACK_TOKEN:-}" "XENDIT_IS_PRODUCTION=${XENDIT_IS_PRODUCTION:-false}"; do
      key="${kv%%=*}"
      val="${kv#*=}"
      if [ -n "$val" ]; then
        grep -v "^${key}=" "$env_file" > "${env_file}.tmp" || true
        printf '%s=%s\n' "$key" "$val" >> "${env_file}.tmp"
        mv "${env_file}.tmp" "$env_file" || sudo -n mv "${env_file}.tmp" "$env_file"
      fi
    done
    echo "[CI/CD] Xendit env diperbarui di $env_file"
  else
    echo "[CI/CD] XENDIT_SECRET_KEY kosong di environment SSH, melewati sync_xendit_env"
  fi
}

ENV_FILE=""
COMPOSE_FILE=""
if [ -f .env.ip ]; then
  ENV_FILE=".env.ip"
  COMPOSE_FILE="docker-compose.ip.yml"
  sudo -n chown "$USER:$USER" .env.ip 2>/dev/null || true
  sudo -n chmod 664 .env.ip 2>/dev/null || true
  sync_xendit_env .env.ip
elif [ -f .env.prod ]; then
  ENV_FILE=".env.prod"
  COMPOSE_FILE="docker-compose.prod.yml"
  sudo -n chown "$USER:$USER" .env.prod 2>/dev/null || true
  sudo -n chmod 664 .env.prod 2>/dev/null || true
  sync_xendit_env apps/api/.env
else
  echo "Error: Tidak ditemukan .env.ip maupun .env.prod di $(pwd)!"
  exit 1
fi

if ! grep -q "WA_SERVICE_API_KEY=" "$ENV_FILE" 2>/dev/null; then
  WA_KEY=$(openssl rand -hex 32)
  WA_SECRET=$(openssl rand -hex 32)
  {
    echo "WA_SERVICE_API_KEY=${WA_KEY}"
    echo "WA_WEBHOOK_SECRET=${WA_SECRET}"
  } >> "$ENV_FILE" 2>/dev/null || {
    echo "WA_SERVICE_API_KEY=${WA_KEY}" | sudo -n tee -a "$ENV_FILE" >/dev/null 2>&1 || true
    echo "WA_WEBHOOK_SECRET=${WA_SECRET}" | sudo -n tee -a "$ENV_FILE" >/dev/null 2>&1 || true
  } || true
fi

COMPOSE="$DOCKER_CMD compose --env-file $ENV_FILE -f $COMPOSE_FILE"

echo "=== [CI/CD] 2. Preflight Validation ==="
$COMPOSE config -q
echo "[Preflight] Compose config valid ($COMPOSE_FILE)."
echo "[Preflight] Volume persistent terdeteksi:"
$DOCKER_CMD volume ls --format '  - {{.Name}}' | grep -E 'wa_session|redis_data|uploads_data|mysql_data' || echo "  (volume akan dibuat otomatis oleh Compose)"

echo "=== [CI/CD] 3. Memastikan Redis & database aktif tanpa recreate ==="
if $COMPOSE config --services | grep -qx "mysql"; then
  $COMPOSE up -d --no-recreate mysql redis
else
  $COMPOSE up -d --no-recreate redis
fi

for i in $(seq 1 20); do
  if $COMPOSE exec -T redis redis-cli ping 2>/dev/null | grep -q "PONG"; then
    echo "[Redis] Healthy (PONG)"
    break
  fi
  if [ "$i" -eq 20 ]; then
    echo "Error: Redis gagal healthy setelah preflight!"
    exit 1
  fi
  sleep 2
done

echo "=== [CI/CD] 4. Deploy service non-WhatsApp (isolated, tanpa menyentuh WA) ==="
FRONTEND_CHANGED="true"
FE_CID=$($COMPOSE ps -q frontend 2>/dev/null | head -n1 || true)
FE_RUNNING="false"
if [ -n "$FE_CID" ]; then
  FE_RUNNING=$($DOCKER_CMD inspect -f '{{.State.Running}}' "$FE_CID" 2>/dev/null || echo "false")
fi
if [ -n "$FE_CID" ] && [ "$FE_RUNNING" = "true" ] && [ -n "${PREV_SHA:-}" ] && [ "${PREV_SHA:-}" != "${NEW_SHA:-}" ]; then
  CHANGED_FILES_FE=$(git diff --name-only "$PREV_SHA" "$NEW_SHA" 2>/dev/null | grep -vE '\.md$' || true)
  if ! printf '%s\n' "$CHANGED_FILES_FE" | grep -qE "^(apps/(companyprofile|ppdb|superadmin)/|packages/|docker/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|turbo\.json$|${COMPOSE_FILE}$)"; then
    FRONTEND_CHANGED="false"
  fi
fi

NON_WA_SERVICES=$($COMPOSE config --services | grep -vE '^(whatsapp|redis|mysql)$' | tr '\n' ' ')
if [ "$FRONTEND_CHANGED" = "false" ]; then
  echo "[Frontend] Tidak ada perubahan kode frontend — skip rebuild frontend."
  NON_WA_SERVICES=$(printf '%s\n' $NON_WA_SERVICES | grep -vx "frontend" | tr '\n' ' ' || true)
fi
if [ -n "$NON_WA_SERVICES" ]; then
  $COMPOSE up -d --build --no-deps $NON_WA_SERVICES
fi

echo "Menunggu service API siap..."
for i in $(seq 1 30); do
  if $COMPOSE ps api 2>/dev/null | grep -qE "Up|running"; then
    break
  fi
  sleep 2
done

$COMPOSE exec -T api alembic upgrade heads || true
API_CID=$($COMPOSE ps -q api 2>/dev/null | head -n1 || true)
if [ -n "$API_CID" ]; then
  $DOCKER_CMD cp apps/api/scripts/. "${API_CID}:/app/scripts/" 2>/dev/null || true
fi
$COMPOSE exec -T -w /app api python -m scripts.seed || true

echo "=== [CI/CD] 5. Evaluasi Deployment Isolation untuk WhatsApp ==="
WA_CHANGED="false"
WA_CID=$($COMPOSE ps -q whatsapp 2>/dev/null | head -n1 || true)
WA_RUNNING="false"
if [ -n "$WA_CID" ]; then
  WA_RUNNING=$($DOCKER_CMD inspect -f '{{.State.Running}}' "$WA_CID" 2>/dev/null || echo "false")
fi

if [ "${WA_FORCE_DEPLOY:-false}" = "true" ]; then
  echo "[WhatsApp] WA_FORCE_DEPLOY=true - memaksa rebuild WhatsApp."
  WA_CHANGED="true"
elif [ -z "$WA_CID" ] || [ "$WA_RUNNING" != "true" ]; then
  echo "[WhatsApp] Container WhatsApp belum aktif (cid=${WA_CID:-none}, running=$WA_RUNNING) - akan dijalankan."
  WA_CHANGED="true"
elif [ -n "${PREV_SHA:-}" ] && [ "${PREV_SHA:-}" != "${NEW_SHA:-}" ]; then
  CHANGED_FILES=$(git diff --name-only "$PREV_SHA" "$NEW_SHA" 2>/dev/null || true)
  if printf '%s\n' "$CHANGED_FILES" | grep -qE "^(apps/whatsapp/|${COMPOSE_FILE}$)"; then
    echo "[WhatsApp] Perubahan di apps/whatsapp atau $COMPOSE_FILE terdeteksi."
    WA_CHANGED="true"
  fi
fi

echo "[WhatsApp] Evaluasi selesai: WA_CHANGED=$WA_CHANGED (cid=${WA_CID:-none}, running=$WA_RUNNING)"

WA_IMAGE=""
ROLLBACK_TAG="ptdarrahman-whatsapp:rollback"
HAS_ROLLBACK="false"

if [ "$WA_CHANGED" = "true" ]; then
  echo "[WhatsApp] Menyiapkan rollback tag & deploy terisolasi..."
  if [ -n "$WA_CID" ]; then
    WA_IMAGE=$($DOCKER_CMD inspect -f '{{.Config.Image}}' "$WA_CID" 2>/dev/null || echo "")
    if [ -n "$WA_IMAGE" ]; then
      $DOCKER_CMD tag "$WA_IMAGE" "$ROLLBACK_TAG" 2>/dev/null && HAS_ROLLBACK="true" || true
    fi
  fi

  $COMPOSE build whatsapp
  $COMPOSE up -d --no-deps whatsapp
else
  echo "[WhatsApp] Tidak ada perubahan di apps/whatsapp - container WhatsApp TIDAK di-restart (session aman)."
fi

echo "=== [CI/CD] 6. Post-Deployment Health Verification ==="
WA_OK="false"
for i in $(seq 1 30); do
  WA_CID=$($COMPOSE ps -q whatsapp 2>/dev/null | head -n1 || true)
  if [ -n "$WA_CID" ]; then
    WA_RUNNING=$($DOCKER_CMD inspect -f '{{.State.Running}}' "$WA_CID" 2>/dev/null || echo "false")
    if [ "$WA_RUNNING" = "true" ]; then
      if $COMPOSE exec -T whatsapp node -e "require('http').get('http://127.0.0.1:3100/health',(r)=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{console.log(b);process.exit(r.statusCode===200?0:1)})}).on('error',()=>process.exit(1))" 2>/dev/null; then
        WA_OK="true"
        break
      fi
    fi
  fi
  sleep 3
done

if [ "$WA_OK" != "true" ]; then
  echo "ERROR: WhatsApp service gagal health verification setelah deployment!"
  $COMPOSE logs --tail=80 whatsapp || true
  if [ "$HAS_ROLLBACK" = "true" ] && [ -n "$WA_IMAGE" ]; then
    echo "[Rollback] Mengembalikan image WhatsApp sebelumnya (volume wa_session tetap utuh)..."
    $DOCKER_CMD tag "$ROLLBACK_TAG" "$WA_IMAGE" || true
    $COMPOSE up -d --no-deps --no-build whatsapp || true
  fi
  exit 1
fi

if ! $DOCKER_CMD volume ls --format '{{.Name}}' | grep -q "wa_session"; then
  echo "WARNING: Volume wa_session tidak ditemukan!"
fi

echo "=== [CI/CD] 7. Membersihkan image usang tanpa menghapus volume atau active build cache ==="
$DOCKER_CMD image prune -f >/dev/null 2>&1 || true
$DOCKER_CMD builder prune -f --filter "until=168h" >/dev/null 2>&1 || true

echo "Kapasitas disk setelah selesai:"
df -h /

echo "=== [CI/CD] 8. Deploy Berhasil! ==="

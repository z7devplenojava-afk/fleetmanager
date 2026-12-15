#!/bin/bash
set -e
mkdir -p /var/www/fluxbus/prod
rm -rf /var/www/secured_guard 2>/dev/null || true
cd /var/www/fluxbus/prod
docker network create z7network 2>/dev/null || true
if [ -z "$(swapon --show --noheadings 2>/dev/null)" ] && [ "$(df -Pm / | awk 'NR==2{print $4}')" -ge 10240 ]; then
  echo "⚙️ Configurando swap de 4G para estabilidade da VPS..."
  (fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096) 2>/dev/null || true
  if [ -f /swapfile ]; then
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null 2>&1 || true
    swapon /swapfile 2>/dev/null || true
    sysctl -w vm.swappiness=10 >/dev/null 2>&1 || true
    grep -q '^/swapfile ' /etc/fstab 2>/dev/null || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
fi
echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin
docker tag z7design/fluxbus-backend:prod z7design/fluxbus-backend:backup-$(date +%Y%m%d-%H%M%S) 2>/dev/null || true
docker image prune -af --filter "until=24h" 2>/dev/null || true
docker builder prune -af 2>/dev/null || true
docker compose pull
docker compose down --remove-orphans || true
docker compose up -d postgres-prod redis-prod
docker exec fluxbus-db-prod sh -c 'until pg_isready -U "${POSTGRES_USER_PROD:-fluxbus_user_prod}" -d "${POSTGRES_DB_PROD:-fluxbus_db_prod}" >/dev/null 2>&1; do sleep 1; done'
docker compose up -d --force-recreate --remove-orphans || {
  echo "❌ Falha ao subir containers no PROD. Estado do host e logs:"
  free -m || true
  df -h / || true
  docker ps -a || true
  docker logs fluxbus-backend-prod --tail 100 || true
  echo "Logs da Evolution API:"
  docker logs fluxbus-evolution-api-prod --tail 50 || true
  exit 1
}
if ! docker ps --format '{{.Names}}' | grep -qx traefik; then
  docker start traefik 2>/dev/null || {
    [ -f /var/www/fluxbus/traefik/docker-compose.yml ] && docker compose -f /var/www/fluxbus/traefik/docker-compose.yml up -d
  } || true
fi
docker compose ps

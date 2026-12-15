#!/bin/bash
set -e
mkdir -p /var/www/fluxbus/dev
rm -rf /var/www/secured_guard 2>/dev/null || true
cd /var/www/fluxbus/dev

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
journalctl --vacuum-size=50M 2>/dev/null || true
docker image prune -af --filter "until=24h" 2>/dev/null || true
docker builder prune -af 2>/dev/null || true

echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin

for i in 1 2 3; do
  docker compose pull && break || {
    [ "$i" -lt 3 ] && sleep 10 || exit 1
  }
done

docker compose down --remove-orphans || true

# Iniciar banco e cache primeiro para reduzir pico de CPU/RAM na subida do backend
docker compose up -d postgres-dev redis-dev
docker exec fluxbus-db-dev sh -c 'until pg_isready -U "${POSTGRES_USER_DEV:-fluxbus_user_dev}" -d "${POSTGRES_DB_DEV:-fluxbus_db_dev}" >/dev/null 2>&1; do sleep 1; done'
docker exec fluxbus-db-dev sh -c 'psql -U "${POSTGRES_USER_DEV:-fluxbus_user_dev}" -d "${POSTGRES_DB_DEV:-fluxbus_db_dev}" -c "DELETE FROM flyway_schema_history WHERE success = false;"' || true

docker compose up -d --force-recreate --remove-orphans || {
  echo "❌ Falha ao subir containers no DEV. Estado do host e logs do backend:"
  free -m || true
  df -h / || true
  docker ps -a || true
  docker logs fluxbus-backend-dev --tail 100 || true
  exit 1
}

if ! docker ps --format '{{.Names}}' | grep -qx traefik; then
  docker start traefik 2>/dev/null || {
    mkdir -p /var/www/fluxbus/traefik/letsencrypt /var/www/fluxbus/traefik/logs /var/www/fluxbus/traefik/dynamic
    if [ ! -f /var/www/fluxbus/traefik/docker-compose.yml ]; then
      cat > /var/www/fluxbus/traefik/docker-compose.yml <<'EOF'
services:
  traefik:
    image: traefik:3.0
    container_name: traefik
    command:
      - "--api.dashboard=true"
      - "--api.insecure=true"
      - "--providers.docker=true"
      - "--providers.docker.exposedbydefault=false"
      - "--providers.docker.network=z7network"
      - "--providers.file.directory=/etc/traefik/dynamic"
      - "--providers.file.watch=true"
      - "--entrypoints.web.address=:80"
      - "--entrypoints.websecure.address=:443"
      - "--entrypoints.websecure.transport.respondingTimeouts.readTimeout=300"
      - "--entrypoints.websecure.transport.respondingTimeouts.writeTimeout=300"
      - "--entrypoints.websecure.transport.respondingTimeouts.idleTimeout=300"
      - "--certificatesresolvers.letsencryptresolver.acme.httpchallenge=true"
      - "--certificatesresolvers.letsencryptresolver.acme.httpchallenge.entrypoint=web"
      - "--certificatesresolvers.letsencryptresolver.acme.email=z7designcode@gmail.com"
      - "--certificatesresolvers.letsencryptresolver.acme.storage=/etc/traefik/letsencrypt/acme.json"
      - "--log.level=INFO"
      - "--log.format=common"
      - "--accesslog=true"
    volumes:
      - "/var/run/docker.sock:/var/run/docker.sock:ro"
      - "/var/www/fluxbus/traefik/letsencrypt:/etc/traefik/letsencrypt"
      - "/var/www/fluxbus/traefik/logs:/var/log/traefik"
      - "/var/www/fluxbus/traefik/dynamic:/etc/traefik/dynamic:ro"
    ports:
      - "80:80"
      - "443:443"
      - "8080:8080"
    networks:
      - z7network
    mem_limit: 256m
    restart: unless-stopped
    labels:
      - "traefik.enable=true"
      - "traefik.http.middlewares.redirect-https.redirectscheme.scheme=https"
      - "traefik.http.middlewares.redirect-https.redirectscheme.permanent=true"
      - "traefik.http.routers.http-catchall.rule=hostregexp(`{host:.+}`)"
      - "traefik.http.routers.http-catchall.entrypoints=web"
      - "traefik.http.routers.http-catchall.middlewares=redirect-https@docker"
      - "traefik.http.routers.http-catchall.priority=1"

networks:
  z7network:
    external: true
    name: z7network
EOF
    fi
    docker compose -f /var/www/fluxbus/traefik/docker-compose.yml up -d
  } || true
fi

docker compose ps

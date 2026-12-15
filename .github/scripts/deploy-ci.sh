#!/bin/bash
set -e
# Parar e remover qualquer container legado do secured_guard
docker stop secured-guard-db-ci secured-guard-redis-ci secured-guard-backend-ci secured-guard-frontend-ci secured-guard-whatsapp-ci secured-guard-nginx-ci secured-guard-evolution-ci 2>/dev/null || true
docker rm secured-guard-db-ci secured-guard-redis-ci secured-guard-backend-ci secured-guard-frontend-ci secured-guard-whatsapp-ci secured-guard-nginx-ci secured-guard-evolution-ci 2>/dev/null || true
rm -rf /var/www/secured_guard 2>/dev/null || true

# Remover containers orfaos de nomes fixos (conflito de container_name)
docker rm -f fluxbus-nginx-ci fluxbus-db-ci fluxbus-redis-ci fluxbus-backend-ci fluxbus-frontend-ci fluxbus-whatsapp-ci whatsapp-service-ci fluxbus-astracalls-ci fluxbus-astracalls-db-ci 2>/dev/null || true

# Derrubar stack legado antigo (compose renomeado em /var/www/fluxbus)
if [ -f /var/www/fluxbus/docker-compose.yml ]; then
  (cd /var/www/fluxbus && docker compose down --remove-orphans) 2>/dev/null || true
fi

cd /var/www/fluxbus/ci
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
docker network create z7network 2>/dev/null || true
docker compose -f docker-compose.ci.yml down --remove-orphans 2>/dev/null || true
# Limpar imagens antigas e camadas em cache sem remover containers parados de outros stacks
docker image prune -af --filter "until=24h" 2>/dev/null || true
docker builder prune -af 2>/dev/null || true
for i in 1 2 3; do
  docker pull z7design/fluxbus-backend:ci && \
  docker pull z7design/fluxbus-frontend:ci && \
  docker pull z7design/fluxbus-whatsapp:ci && \
  docker pull z7design/fluxbus-astracalls:ci && break || sleep 15
done

# Iniciar banco antes do backend para remover registros de migracao
# com falha (PostgreSQL faz rollback, mas o Flyway mantem a linha).
docker compose -f docker-compose.ci.yml up -d postgres-ci redis-ci
docker exec fluxbus-db-ci sh -c 'until pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do sleep 1; done'
docker exec fluxbus-db-ci sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_advisory_unlock_all(); DELETE FROM flyway_schema_history WHERE success = false;"' || true

docker compose -f docker-compose.ci.yml up -d --force-recreate --remove-orphans || {
  echo "❌ Falha ao subir containers no CI. Estado do host e logs:"
  free -m || true
  df -h / || true
  docker ps -a || true
  docker logs fluxbus-backend-ci --tail 100 || true
  echo "Logs do frontend:"
  docker logs fluxbus-frontend-ci --tail 50 || true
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
docker compose -f docker-compose.ci.yml ps

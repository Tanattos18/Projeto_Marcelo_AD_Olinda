#!/usr/bin/env bash
# Deploy na VPS sem Docker (mesmo padrão dos outros projetos do servidor: systemd + Caddy + PostgreSQL do host).
# Roda como root, a partir do código já extraído em $RELEASE (ver deploy/vps/README.md).
# Idempotente: a 1ª vez cria usuário, banco, .env, serviços e Caddy; as próximas só atualizam o código.
set -euo pipefail

APP=refrigeracao
BASE=/opt/$APP
RELEASE=${RELEASE:?informe RELEASE=/caminho/do/codigo}
DOMINIO=${DOMINIO:-refrigeracao.akyllagestao.com.br}
PORTA_API=3433
PORTA_WEB=3434
ENV_API=$BASE/api.env
ENV_WEB=$BASE/web.env

id -u $APP >/dev/null 2>&1 || useradd --system --create-home --home-dir $BASE --shell /usr/sbin/nologin $APP
mkdir -p $BASE/storage $BASE/backups

# Bibliotecas do Chrome headless (PDF).
if ! dpkg -s libnss3 libgbm1 >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 libcups2t64 libxkbcommon0 libxcomposite1 \
    libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2t64 fonts-dejavu-core >/dev/null
fi

# Banco próprio (1ª vez). A senha só existe no api.env do servidor.
if [ ! -f $ENV_API ]; then
  SENHA_DB=$(openssl rand -hex 24)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
CREATE ROLE $APP LOGIN PASSWORD '$SENHA_DB';
CREATE DATABASE $APP OWNER $APP;
SQL
  # btree_gist (conflito de agenda) precisa de superusuário para criar.
  sudo -u postgres psql -q -d $APP -c 'CREATE EXTENSION IF NOT EXISTS btree_gist;'
  SENHA_ADMIN=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
  cat > $ENV_API <<ENV
NODE_ENV=production
PORT=$PORTA_API
DATABASE_URL=postgresql://$APP:$SENHA_DB@127.0.0.1:5432/$APP
JWT_SECRET=$(openssl rand -hex 32)
WEB_URL=https://$DOMINIO
TRUST_PROXY=loopback
STORAGE_DRIVER=local
STORAGE_DIR=$BASE/storage
NFSE_PROVIDER=simulado
SEED_ADMIN_EMAIL=admin@refrigeracao.local
SEED_ADMIN_SENHA=$SENHA_ADMIN
ENV
  cat > $ENV_WEB <<ENV
NODE_ENV=production
PORT=$PORTA_WEB
HOSTNAME=127.0.0.1
API_URL=http://127.0.0.1:$PORTA_API
ENV
  chmod 600 $ENV_API $ENV_WEB
fi

# Código novo em $BASE/app (troca atômica: a versão anterior fica em app.anterior).
rm -rf $BASE/app.novo && cp -a "$RELEASE" $BASE/app.novo
chown -R $APP:$APP $BASE
cd $BASE/app.novo
como() { sudo -u $APP -H env COREPACK_ENABLE_DOWNLOAD_PROMPT=0 HOME=$BASE "$@"; }
como corepack pnpm install --frozen-lockfile --filter "@refrigeracao/api..." --filter "@refrigeracao/web..."
como corepack pnpm --filter @refrigeracao/shared build
como corepack pnpm --filter @refrigeracao/api exec prisma generate
como corepack pnpm --filter @refrigeracao/api build
como corepack pnpm --filter @refrigeracao/web build
# Next standalone precisa dos estáticos ao lado do server.js.
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static
# Chrome do Puppeteer (baixado uma vez para $BASE/.cache).
como sh -c 'cd apps/api && npx puppeteer browsers install chrome-headless-shell >/dev/null'

# Migrations versionadas + seed idempotente (cria o admin só se não existir).
como sh -c "cd apps/api && set -a && . $ENV_API && set +a && npx prisma migrate deploy && npx prisma db seed"

systemctl stop $APP-web $APP-api 2>/dev/null || true
rm -rf $BASE/app.anterior
[ -d $BASE/app ] && mv $BASE/app $BASE/app.anterior
mv $BASE/app.novo $BASE/app

cat > /etc/systemd/system/$APP-api.service <<UNIT
[Unit]
Description=Sistema de Refrigeração - api
After=network.target postgresql.service

[Service]
User=$APP
WorkingDirectory=$BASE/app/apps/api
EnvironmentFile=$ENV_API
ExecStart=/usr/bin/node dist/main.js
Restart=always
RestartSec=5
MemoryMax=900M

[Install]
WantedBy=multi-user.target
UNIT

cat > /etc/systemd/system/$APP-web.service <<UNIT
[Unit]
Description=Sistema de Refrigeração - web
After=network.target $APP-api.service

[Service]
User=$APP
WorkingDirectory=$BASE/app/apps/web/.next/standalone/apps/web
EnvironmentFile=$ENV_WEB
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
MemoryMax=600M

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now $APP-api $APP-web

# Caddy: acrescenta os dois sites só se ainda não existirem; valida antes de recarregar.
if ! grep -q "^$DOMINIO {" /etc/caddy/Caddyfile; then
  cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-$(date +%F-%H%M)
  cat >> /etc/caddy/Caddyfile <<CADDY

$DOMINIO {
	encode zstd gzip
	reverse_proxy 127.0.0.1:$PORTA_WEB
	request_body {
		max_size 30MB
	}
	header {
		Strict-Transport-Security "max-age=31536000"
		-Server
	}
}

api.$DOMINIO {
	encode zstd gzip
	reverse_proxy 127.0.0.1:$PORTA_API
	request_body {
		max_size 30MB
	}
}
CADDY
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  systemctl reload caddy
fi

# Backup diário 02:30, 30 dias (banco + arquivos).
cat > /etc/cron.d/$APP-backup <<CRON
30 2 * * * postgres pg_dump -Fc $APP > $BASE/backups/$APP-\$(date +\%F).dump && find $BASE/backups -name '$APP-*.dump' -mtime +30 -delete
45 2 * * * root tar -czf $BASE/backups/arquivos-\$(date +\%F).tgz -C $BASE storage && find $BASE/backups -name 'arquivos-*.tgz' -mtime +30 -delete
CRON
chown postgres $BASE/backups

echo "OK: https://$DOMINIO"

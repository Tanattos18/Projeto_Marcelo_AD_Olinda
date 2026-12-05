# Deploy em produção (VPS com Docker)

## 1. Servidor

- VPS Linux com Docker + Docker Compose (2 vCPU / 4 GB RAM sobra para até 5 técnicos).
- DNS: aponte `DOMINIO` (ex.: `sistema.suaempresa.com.br`) e `api.DOMINIO` para o IP da VPS. Portas 80 e 443 abertas.

## 2. Subir

```bash
git clone https://github.com/Tanattos18/Projeto_Marcelo_AD_Olinda.git
cd Projeto_Marcelo_AD_Olinda
cp .env.prod.example .env.prod   # preencha senhas fortes e o domínio
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

- O Caddy emite o certificado HTTPS automaticamente.
- A API aplica as migrations na subida (`prisma migrate deploy` — nunca `db push`).
- Arquivos (fotos, PDFs, XML) vão para o MinIO (bucket `refrigeracao`, criado sozinho).

## 3. Primeiro acesso

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -e SEED_ADMIN_SENHA='SENHA-FORTE-AQUI' api sh -c "cd apps/api && npx prisma db seed"
```

Entre com `admin@refrigeracao.local` e a senha escolhida, e **cadastre já o seu e-mail real** como admin em Usuários.
Depois preencha **Configurações** (dados da empresa, fiscal, SLA, comissão).

## 4. Backup (diário, 30 dias)

No servidor, agende no cron (`crontab -e`):

```
0 2 * * * cd /caminho/Projeto_Marcelo_AD_Olinda && docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres pg_dump -U refrigeracao -Fc refrigeracao > backups/refrigeracao-$(date +\%F).dump && find backups -name 'refrigeracao-*.dump' -mtime +30 -delete
```

- Copie a pasta `backups/` para fora da VPS (outro provedor/armazenamento) — backup no mesmo disco não protege contra perda da VPS.
- Arquivos: ative versionamento/replicação no MinIO ou copie o volume `miniodata` junto.
- **Teste a restauração** pelo menos uma vez: `pg_restore -d <banco_vazio> refrigeracao-AAAA-MM-DD.dump`.

No Windows (instalação local), use `agendar-backup.bat` (roda `scripts/backup.mjs` às 02:00, retenção de 30 dias).

## 5. Monitoramento

- `https://api.DOMINIO/v1/health` → `{"status":"ok"}` (use num monitor de uptime gratuito).
- Erros 500 vão para o **Sentry** se `SENTRY_DSN` estiver preenchido.
- Logs estruturados (JSON): `docker compose -f docker-compose.prod.yml logs -f api`.

## 6. App do técnico

Gere o APK apontando para `https://api.DOMINIO` (veja `apps/mobile/README.md`):
`EXPO_PUBLIC_API_URL=https://api.DOMINIO npx eas-cli@latest build --platform android --profile preview`.

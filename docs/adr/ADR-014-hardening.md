# ADR-014 — Hardening e go-live (Fatia 14)

- Status: aceito (política de retenção LGPD pendente)
- Data: 2026-12-05

## Decisões

1. **LGPD**
   - Consentimento de comunicação com data no cadastro (F2).
   - **Exportação** dos dados do titular em JSON (gestor/admin), auditada.
   - **Exclusão = anonimização irreversível** (gestor/admin, motivo + digitar ANONIMIZAR): nome, documento, contatos, endereço
     (fica só cidade/UF), observações, logins do portal (desativados, e-mail trocado, sessões derrubadas), convites e conversas de
     WhatsApp (telefone e conteúdo). **Mantidos**: chamados/OS/financeiro e **NFS-e** (obrigação fiscal), sem identificar a pessoa.
     O registro da anonimização no `audit_log` não guarda os dados apagados.
   - CPF/CNPJ mascarado nas listagens (F2). Logs com `authorization`/`cookie` mascarados (F1).
   - Pendente: prazo de retenção (auditoria antiga ainda contém dados pessoais em `dados_antes/depois`).
2. **Backup diário, 30 dias**: `scripts/backup.mjs` (pg_dump formato custom + cópia dos arquivos locais, apaga os com mais de 30
   dias), agendável no Windows (`agendar-backup.bat`); em produção, cron com `pg_dump` no container (ver `docs/deploy.md`).
   Restauração verificada com `pg_restore --list`.
3. **Observabilidade**: Sentry na API ligado por `SENTRY_DSN` (erros 500 capturados no filtro global; sem dados pessoais);
   `GET /v1/health` (checa o banco); logs JSON (pino).
4. **Segurança**: helmet na API (sem `x-powered-by`, `nosniff` etc.; CSP desligada por ser API JSON); cabeçalhos no web
   (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`); rate limit nas rotas de autenticação (F1).
5. **Deploy**: Dockerfiles da API (com Chromium do sistema para PDF) e do web (Next standalone), `docker-compose.prod.yml` com
   Postgres, MinIO (bucket criado sozinho), API, web e **Caddy** (HTTPS automático; `DOMINIO` para o web e `api.DOMINIO` para o
   app). Migrations com `prisma migrate deploy` na subida da API. `TRUST_PROXY=loopback,uniquelocal` para o IP real no audit.
   **Não testado com Docker neste ambiente** (sem Docker instalado); build de produção do web verificado localmente.

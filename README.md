# Sistema de Refrigeração

Do primeiro contato à cobrança, para empresa de refrigeração (instalação, manutenção, reparo) em Goiânia-GO:
chamados com SLA, orçamentos com PDF e aprovação, ordens de serviço com agenda sem conflito, execução em campo
(checklist, fotos, assinatura), estoque, contas a receber e comissões, NFS-e, WhatsApp, portal do cliente,
app offline do técnico e relatórios.

| Pasta | O quê |
|---|---|
| `apps/api` | API NestJS + Prisma + PostgreSQL (`/v1`, Swagger em `/docs`) |
| `apps/web` | Painel interno + portal do cliente (Next.js) |
| `apps/mobile` | App do técnico offline-first (Expo) — ver `apps/mobile/README.md` |
| `packages/shared` | Tipos e regras comuns (perfis, CPF/CNPJ) |
| `docs` | ADRs, backlog, deploy, go-live, OpenAPI |

## Jeito rápido (Windows)

Dois cliques em **`iniciar.bat`**: instala o que faltar, cria os `.env`, sobe o banco, aplica migrations e seed, inicia API +
site e abre o navegador em http://localhost:3000. Para encerrar: **`parar.bat`**. Backup diário: **`agendar-backup.bat`**.

Login inicial: `admin@refrigeracao.local` / valor de `SEED_ADMIN_SENHA` em `apps/api/.env`.

## Manual

Pré-requisitos: Node 20+, pnpm, PostgreSQL (Docker `docker compose up -d` **ou** um PostgreSQL instalado → `pnpm db:local`).

```bash
pnpm install
pnpm db:local                                  # ou: docker compose up -d
cp apps/api/.env.example apps/api/.env         # troque JWT_SECRET
cp apps/web/.env.example apps/web/.env.local
pnpm db:migrate && pnpm db:seed
pnpm dev                                       # API :3333 + web :3000
```

- Recuperação de senha: até haver provedor de e-mail, o link aparece no log da API (`[e-mail simulado]`).
- NFS-e: por padrão o emissor é **simulado** (notas marcadas "sem valor fiscal"). Produção: ver `docs/go-live.md`.
- PDFs: precisam de um Chrome; o `iniciar.bat` detecta um e grava `PUPPETEER_EXECUTABLE_PATH` no `.env`.

## Testes

```bash
pnpm lint
pnpm test     # unitários + integração (banco refrigeracao_test)
pnpm --filter @refrigeracao/mobile typecheck
```

## Perfis

admin · gestor · atendente · técnico (só as próprias OS; app) · financeiro · estoque · cliente_portal (só os próprios dados).

## Documentação

- Decisões por fatia: `docs/adr/ADR-001` … `ADR-014`
- Premissas a confirmar e próximos passos: `docs/backlog.md`
- Produção: `docs/deploy.md` · Checklist e critérios de aceite: `docs/go-live.md`
- API: http://localhost:3333/docs e `docs/api/openapi.json`

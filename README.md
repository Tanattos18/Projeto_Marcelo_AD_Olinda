# Sistema de Refrigeração

Gestão de chamados, orçamentos, OS, estoque, financeiro e NFS-e para empresa de refrigeração (Goiânia-GO).

| Pasta | O quê |
|---|---|
| `apps/api` | API NestJS + Prisma + PostgreSQL (`/v1`, Swagger em `/docs`) |
| `apps/web` | Painel web Next.js (App Router) + Tailwind |
| `apps/mobile` | App do técnico (Expo) — F12 |
| `packages/shared` | Tipos e constantes comuns (perfis, formato de erro) |
| `docs` | ADRs, backlog, OpenAPI, checklists |

## Pré-requisitos

- Node 20+ e pnpm (`npm i -g pnpm`)
- PostgreSQL: **Docker** (`docker compose up -d`) **ou** um PostgreSQL instalado na máquina (veja abaixo)

## Jeito rápido (Windows)

Dê dois cliques em **`iniciar.bat`**. Ele instala o que faltar, cria os `.env`, sobe o banco (`pnpm db:local`),
aplica as migrations e o seed, inicia API + site numa janela "Servidor - Refrigeracao" e abre o navegador em
http://localhost:3000. Para encerrar tudo: **`parar.bat`**.

## Subir localmente (manual)

```bash
pnpm install

# 1) Banco (escolha um)
docker compose up -d          # Postgres 16 + MinIO
pnpm db:local                 # sem Docker: usa o PostgreSQL instalado, cluster próprio na porta 5433

# 2) Variáveis de ambiente
cp apps/api/.env.example apps/api/.env      # troque JWT_SECRET
cp apps/web/.env.example apps/web/.env.local

# 3) Banco: migrations + seed
pnpm db:migrate
pnpm db:seed

# 4) API (http://localhost:3333) + Web (http://localhost:3000)
pnpm dev
```

Login inicial: `admin@refrigeracao.local` / valor de `SEED_ADMIN_SENHA` no `apps/api/.env`.

> Recuperação de senha: até haver provedor de e-mail, o link aparece no log da API (`[e-mail simulado]`).

`pnpm db:local` cria (na primeira vez) e sobe um cluster próprio na porta 5433 com os bancos `refrigeracao` e
`refrigeracao_test`, sem mexer em outro Postgres da máquina. Para parar: `pnpm db:stop`.

## Testes

```bash
pnpm test     # unitários + integração (e2e da API contra o banco refrigeracao_test)
pnpm lint
```

## Documentação

- Decisões: `docs/adr/`
- Pendências e itens adiados: `docs/backlog.md`
- API: `http://localhost:3333/docs` e `docs/api/openapi.json`
- Critérios de aceite da F1: `docs/F1-checklist.md`

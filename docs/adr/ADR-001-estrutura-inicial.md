# ADR-001 — Estrutura inicial (Fatia 1)

- Status: aceito
- Data: 2026-12-05

## Contexto

Sistema único de refrigeração (um banco, um deploy, sem multiempresa). Stack definida no prompt mestre:
Next.js, NestJS + Prisma + PostgreSQL, Expo, S3/MinIO.

## Decisões

1. **Monorepo pnpm workspaces** (`apps/api`, `apps/web`, `packages/shared`), sem Turborepo/Nx — scripts na raiz bastam
   para 2 apps. Reavaliar se o build ficar lento.
2. **`apps/mobile` fora do workspace até a F12** — evita instalar Expo/React Native sem uso agora.
3. **`packages/shared`** compilado com `tsc` para CommonJS (consumido pela API e pelo web). Contém só o que os dois usam:
   perfis, rótulos, formato de erro, tipos de login.
4. **Perfil como enum** no Postgres (`perfil`), não tabela. Um perfil por usuário. RBAC por `@Roles()` + guard global.
   Escopo de dados por perfil (técnico só vê suas OS, cliente só os seus dados) será aplicado nas fatias que criam essas entidades.
5. **Autenticação**
   - Senha com Argon2id.
   - Access token JWT de 15 min (`sub`, `perfil`).
   - Refresh token opaco de 7 dias, guardado só como hash SHA-256, com **rotação**: cada token vale uma vez; reuso de um
     token já trocado revoga a família inteira (detecção de roubo).
   - Token de recuperação de senha: uso único, 1 h, só hash no banco. Redefinir senha derruba todas as sessões.
   - Mudança de perfil/ativação derruba as sessões do usuário.
   - Rate limit (10/min por IP) em login, esqueci-senha e redefinir-senha.
6. **Web usa BFF**: o Next guarda os tokens em cookies `httpOnly` e chama a API do lado do servidor (server components e
   server actions). O JS do navegador nunca vê tokens. O `middleware.ts` renova o access token via refresh.
7. **Auditoria**: middleware de request (AsyncLocalStorage) captura IP e usuário; `AuditService.log()` é chamado
   explicitamente nas ações sensíveis, dentro da mesma transação da alteração, com `dados_antes`/`dados_depois`
   (campos `senhaHash`/`tokenHash` removidos). Explícito em vez de interceptor genérico porque só o serviço sabe o
   "antes". A API confia no `X-Forwarded-For` apenas do proxy configurado em `TRUST_PROXY` (padrão `loopback` = BFF local).
8. **Erros** sempre `{ code, message, details }` (filtro global). Validação → `VALIDATION_ERROR` com `details` por campo.
9. **API versionada** em `/v1`. OpenAPI gerado pelo `@nestjs/swagger` (plugin CLI), servido em `/docs` e gravado em
   `docs/api/openapi.json` a cada subida em dev.
10. **Logs estruturados** com `nestjs-pino` (JSON), com `authorization` e `cookie` mascarados.
11. **`empresa_config` é singleton** (`id = 1` com `CHECK`).
12. **`portal_convite.cliente_id`** sem FK na F1 porque a tabela `cliente` nasce na F2; a FK entra na migration da F2.
13. **Banco local sem Docker**: `scripts/db-local.mjs` cria um cluster próprio (porta 5433) com o PostgreSQL já instalado.
    Postgres não aceita caminho de dados com acento, por isso os dados ficam em `C:/Users/Public/refrigeracao-pgdata`
    no Windows. `docker-compose.yml` usa a mesma porta/credenciais, então o `.env` é igual nos dois caminhos.
14. **Prisma 6** (não 7) e **TypeScript 5.9** (não 7): versões estáveis com suporte do Nest/ts-jest/typescript-eslint hoje.
15. **Testes e2e** rodam contra o banco `refrigeracao_test` com `prisma migrate deploy` e `TRUNCATE` no início
    (com trava: só em banco cujo nome termina em `_test`).

## Consequências

- Deploy precisa de dois processos (API e web) + Postgres; MinIO entra em uso na F4/F6.
- Trocar para multi-perfil por usuário exigiria tabela de junção — não previsto.

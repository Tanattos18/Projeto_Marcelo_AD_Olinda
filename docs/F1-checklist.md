# Fatia 1 — Critérios de aceite

| ID | Critério | Status | Como verificar |
|---|---|---|---|
| CA-F1-01 | Monorepo sobe localmente seguindo o README | ✅ | README |
| CA-F1-02 | Migrations criam `usuario`, `audit_log`, `empresa_config`, `portal_convite`, `refresh_token`, `senha_reset_token`, enum `perfil` | ✅ | `apps/api/prisma/migrations` |
| CA-F1-03 | Seed cria 1 admin e 1 `empresa_config` placeholder, idempotente | ✅ | `pnpm db:seed` 2x |
| CA-F1-04 | Login com e-mail/senha retorna access + refresh; senha errada/usuário inativo → 401 | ✅ | e2e `login` |
| CA-F1-05 | Refresh rotaciona e reuso revoga a sessão | ✅ | e2e `sessão` |
| CA-F1-06 | Recuperação: link de uso único, 1 h, não revela se o e-mail existe, derruba sessões | ✅ | e2e `recuperação de senha` |
| CA-F1-07 | RBAC: perfil sem permissão recebe 403 | ✅ | e2e `RBAC` + unit `RolesGuard` |
| CA-F1-08 | Ações sensíveis gravam `audit_log` com usuário, IP, antes/depois, sem senha | ✅ | e2e `mudança de perfil…` |
| CA-F1-09 | Erros no formato `{ code, message, details }` | ✅ | e2e (401, 400, 403, 409, 410) |
| CA-F1-10 | API em `/v1` + OpenAPI | ✅ | `http://localhost:3333/docs`, `docs/api/openapi.json` |
| CA-F1-11 | Web: login, esqueci/redefinir senha, layout com sidebar/header, menu por perfil | ✅ | navegador |
| CA-F1-12 | Admin gerencia usuários (criar, perfil, ativo) e dados da empresa | ✅ | navegador / e2e |
| CA-F1-13 | Convite do portal: gera link de 7 dias de uso único e valida | ✅ (esqueleto) | e2e `convite` |
| CA-F1-14 | Lint e testes passando | ✅ | `pnpm lint`, `pnpm test` |

## Fora da F1

Ver `docs/backlog.md` → "Itens técnicos adiados da F1".

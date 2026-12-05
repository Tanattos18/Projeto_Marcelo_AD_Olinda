# Backlog e pendências

## Pendências de negócio (perguntar antes da fatia indicada)

| Pendência | Necessária a partir de |
|---|---|
| Logo, dados cadastrais reais da empresa (dados editáveis em Configurações; falta só a logo) | antes do go-live |
| Formato da numeração de chamado/OS/orçamento (prefixo? ex.: `OS-2026-0001`) — RN-REF-009 | F3 |
| Fórmula exata de comissão (base, %, desconto) — RN-REF-006 | F8 |
| Provedor NFS-e (Focus NFe ou eNotas) e regime tributário (Simples?) — Goiânia-GO | F9 |
| Política de retenção LGPD | F14 |
| Provedor de e-mail (SMTP/SES/Resend) para recuperação de senha e convites | antes do go-live |

## Itens técnicos adiados da F1

- **E-mail real**: hoje `MailService` só registra o link no log da API (`[e-mail simulado]`).
- **Aceite do convite do portal** (definir senha + login do cliente) — F11. Hoje só gera e valida o convite.
- **Tela de convite no web** — F11.
- **Escopo de dados por perfil** (técnico só suas OS etc.) — nas fatias das entidades.
- **Sentry** (API e web) — F14.
- **Backup automatizado diário** (retenção ≥ 30 dias) — F14.
- **Forçar troca da senha inicial** do admin do seed no primeiro login.
- **Tela de auditoria** (consulta ao `audit_log`) — F13.
- **Upload de logo** (MinIO) — quando o MinIO estiver disponível (sem Docker nesta máquina).
- **Validar com o cliente as premissas da F2** (ADR-002): PF/PJ pelo documento, permissões de escrita, tipos de equipamento.
- **Código fiscal do serviço** (RN-REF-007) — F9.
- **Anonimização LGPD** ao excluir cliente — F14.
- **E2E web com Playwright** — quando houver o primeiro fluxo de negócio (F3).
- **App mobile** — F12 (ver `apps/mobile/README.md`).
- **Migrar config do Prisma** de `package.json#prisma` para `prisma.config.ts` ao subir para Prisma 7.

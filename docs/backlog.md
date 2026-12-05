# Backlog e pendências

## Decisões de negócio a confirmar com o cliente (kickoff)

Todas implementadas com uma premissa razoável; mudar é configuração ou ajuste pequeno.

| Tema | Premissa usada | Onde |
|---|---|---|
| Numeração | `CH-`, `ORC-`, `OS-AAAA-NNNN`, reinicia todo ano | ADR-003 |
| SLA por prioridade | urgente 4 h, alta 24 h, média 48 h, baixa 72 h (editável em Configurações) | ADR-003 |
| Duração padrão da OS na agenda | 120 min (editável por OS) | ADR-005 |
| Comissão | % do técnico × (serviços + peças − desconto), gerada na baixa de cada parcela; alternativa "só serviços" | ADR-008 |
| NFS-e | provedor (Focus × eNotas), regime (Simples?), alíquota ISS, se peças entram no valor | ADR-009 |
| Permissões de escrita por perfil | ver ADR-002 e seguintes | ADRs |
| PF/PJ | deduzido do documento | ADR-002 |
| Login offline do app | 7 dias | ADR-012 |
| LGPD | retenção; envio de documento a cliente sem consentimento (hoje: avisa, não bloqueia) | ADR-010, ADR-014 |

## Fora do MVP / próximos passos

- **E-mail real** (recuperação de senha, convite, envio de orçamento por e-mail) — hoje o link sai no log da API.
- **Upload de logo** da empresa e logo nos PDFs.
- **Focus NFe**: homologação real em Goiânia.
- **App do técnico**: teste em campo e publicação (EAS build / Play Store).
- **Forçar troca de senha** no primeiro login do admin do seed.
- **Pagamento parcial** de parcela; cancelamento de conta individual.
- **Tela de auditoria** (consulta ao `audit_log`) e política de retenção do log.
- **Sentry no web** (hoje só na API).
- **E2E de navegador** (Playwright) dos fluxos principais.
- **Migrar config do Prisma** para `prisma.config.ts` ao subir para Prisma 7.

## Fase 2 (não implementar sem pedido — seção 5.4)

Contratos/PMOC recorrente, offline total estendido, compras, estoque avançado, assinatura certificada, pesquisa de satisfação
automatizada, BI, WhatsApp Cloud API (classe já existe e responde "fase 2").

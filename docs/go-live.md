# Go-live — checklist

## Critérios de aceite do MVP (seção 5.11)

| ID | Critério | Situação | Evidência |
|---|---|---|---|
| CA-REF-001 | Fluxo ponta a ponta chamado → orçamento → aprovação → OS → execução → finalização → faturamento → NFS-e | ✅ (NFS-e no emissor simulado) | e2e de cada etapa; testado no navegador com CH/ORC/OS-2026-0001 |
| CA-REF-002 | App registra OS sem internet e sincroniza ao reconectar | ⚠️ API testada; app compila e gera bundle, **falta teste em aparelho real** | `app-tecnico.e2e-spec.ts`, ADR-012 |
| CA-REF-003 | Estoque desconta ao finalizar e nunca fica negativo sem autorização de gestor | ✅ | `estoque.e2e-spec.ts` |
| CA-REF-004 | PDF da OS com fotos, checklist, assinatura e dados do cliente | ✅ | `execucao.e2e-spec.ts` |
| CA-REF-005 | NFS-e emitida; XML e PDF acessíveis na OS | ✅ simulado / ⚠️ Focus NFe sem homologação | `nfse.e2e-spec.ts`, ADR-009 |
| CA-REF-006 | Comissão do mês bate com contas baixadas | ✅ | `financeiro.e2e-spec.ts` |
| CA-REF-007 | Cliente do portal vê só os próprios dados e aprova orçamento | ✅ | `portal.e2e-spec.ts` |
| CA-REF-008 | Aprovação pelo portal registra IP + data + usuário | ✅ | `portal.e2e-spec.ts` |

## Antes de ligar para o cliente final

- [ ] Kickoff: confirmar as premissas dos ADRs 002–013 (lista em `docs/backlog.md`).
- [ ] **NFS-e**: contratar Focus NFe (ou eNotas), cadastrar empresa/certificado, confirmar regime e alíquota com o contador,
      homologar em Goiânia, então `NFSE_PROVIDER=focus` e `FOCUS_NFE_AMBIENTE=producao`.
- [ ] **E-mail**: contratar provedor (SMTP/Resend/SES) e trocar o `MailService` simulado.
- [ ] **LGPD**: definir política de retenção (por quanto tempo guardar auditoria, conversas, clientes inativos).
- [ ] Dados reais em Configurações (razão social, CNPJ, IM, endereço, SLA, comissão) e logo (quando o upload existir).
- [ ] Trocar a senha do admin do seed e criar os usuários reais.
- [ ] Testar o app do técnico em campo (rede instável: elevador, subsolo, 3G).
- [ ] Deploy conforme `docs/deploy.md`; HTTPS ok; `/v1/health` monitorado; Sentry ligado.
- [ ] Backup diário rodando **e restauração testada**.
- [ ] Apagar os dados de teste (cliente "Condomínio Edifício Teste" etc.) ou subir banco limpo.

## Comandos de verificação

```bash
pnpm lint
pnpm test                                          # unitários + integração da API (banco refrigeracao_test)
pnpm --filter @refrigeracao/mobile typecheck
```

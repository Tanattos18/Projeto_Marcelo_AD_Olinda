# Fatia 2 — Critérios de aceite

| ID | Critério | Status | Como verificar |
|---|---|---|---|
| CA-F2-01 | CRUD de clientes PF/PJ com CPF/CNPJ validado e único (RF-REF-003) | ✅ | e2e `clientes` |
| CA-F2-02 | CPF/CNPJ mascarado na listagem, completo no detalhe | ✅ | e2e `listagem mascara…` |
| CA-F2-03 | Busca de cliente por nome ou documento, filtro ativos/inativos, paginação | ✅ | e2e + tela `/clientes` |
| CA-F2-04 | Locais por cliente (RF-REF-004) e equipamentos por local com garantia (RF-REF-005) | ✅ | e2e `local e equipamento…` + tela do cliente |
| CA-F2-05 | Catálogo de serviços e peças com preço, custo, ativo (RF-REF-006) | ✅ | e2e `catálogo` + telas |
| CA-F2-06 | Estoque atual não editável no cadastro; alerta visual abaixo do mínimo | ✅ | e2e `peça…` + tela `/pecas` |
| CA-F2-07 | Técnicos com especialidades, custo/hora e comissão (RF-REF-007) | ✅ | e2e `técnicos` + tela |
| CA-F2-08 | RBAC por perfil (técnico só lê; escrita conforme ADR-002) | ✅ | e2e |
| CA-F2-09 | Toda criação/alteração gravada no `audit_log` com antes/depois | ✅ | e2e |
| CA-F2-10 | Consentimento LGPD de comunicação com data | ✅ | e2e |
| CA-F2-11 | Endereço preenchido pelo CEP | ✅ | tela |
| CA-F2-12 | Mensagens de erro em português, formulário mantém dados em erro | ✅ | unit `validacao` + tela |

## Fora da F2

- Upload de logo da empresa (precisa do MinIO) — backlog.
- Agenda do técnico (RF-REF-007 "agenda") — F5.
- Código fiscal do serviço (RN-REF-007) — F9.
- Anonimização LGPD na exclusão — F14.

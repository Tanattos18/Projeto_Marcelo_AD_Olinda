# ADR-005 — OS, agenda e conflito de horário (Fatia 5)

- Status: aceito (premissa de duração a validar)
- Data: 2026-12-05

## Decisões

1. **OS nasce de orçamento aprovado** (mesma transação da aprovação, com os mesmos itens e desconto — RN-REF-004) **ou direto do
   chamado** (RF-REF-013). Número `OS-AAAA-NNNN`. Ao gerar a OS, o chamado vai para "em atendimento" (registrado no histórico).
2. **Janela de agendamento** `[agendado_para, agendado_ate)`; duração padrão 120 min (premissa), editável por OS.
3. **Conflito de horário (RN-REF-003) garantido pelo banco**: `EXCLUDE USING gist (tecnico_id WITH =, tsrange(...) WITH &&)` para OS
   agendadas/em execução (extensão `btree_gist`). A API confere antes para dar mensagem amigável com a OS conflitante; o `EXCLUDE`
   cobre pedidos simultâneos (testado). Horários encostados (11:00–13:00 após 09:00–11:00) são permitidos.
4. **Status**: aberta → agendada → em execução → finalizada (F6); cancelada exige motivo e perfil gestor/admin (RN-REF-008).
   OS finalizada/cancelada não aceita alteração (RN-REF-010; reabertura na F6).
5. **Escopo do técnico**: perfil `tecnico` só lista/abre/inicia as próprias OS (404 nas demais) e só vê a própria coluna da agenda.
6. Horários trafegam em ISO com fuso; o web converte `datetime-local` assumindo Goiânia (UTC-3, sem horário de verão).

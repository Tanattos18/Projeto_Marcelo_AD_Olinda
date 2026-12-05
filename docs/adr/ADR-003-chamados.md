# ADR-003 — Chamados (Fatia 3)

- Status: aceito (premissas a validar com o cliente)
- Data: 2026-12-05

## Decisões

1. **Numeração** `CH-AAAA-NNNN` (e `ORC-`, `OS-` nas próximas fatias), reiniciando a cada ano no fuso de Goiânia (RN-REF-009).
   Tabela `sequencia (tipo, ano, ultimo)` com `INSERT … ON CONFLICT DO UPDATE … RETURNING` dentro da transação: atômico, sem
   número repetido mesmo com pedidos simultâneos (testado com 8 em paralelo).
2. **SLA por prioridade configurável** em `empresa_config.sla_json` (padrão: urgente 4 h, alta 24 h, média 48 h, baixa 72 h —
   premissa). O prazo conta da abertura; mudar a prioridade recalcula a partir da abertura (RN-REF-005).
   Situação calculada na leitura: `ok`, `alerta` (≥ 80%), `estourado` (≥ 100%). Sem job em segundo plano nesta fatia.
3. **Status**: aberto → em_triagem → em_atendimento → concluído; cancelar a partir de qualquer status em aberto, sempre com motivo.
   Encerrado (concluído/cancelado) não aceita mais triagem. Todo passo gera linha em `chamado_historico`.
4. **Equipamento implica o local**: ao escolher equipamento, o local do chamado é o do equipamento; validação de que local e
   equipamento pertencem ao cliente.
5. **Anexos** em `chamado_anexo`, arquivos no `StorageService`: driver `local` (pasta `storage/`, padrão em dev sem Docker) ou
   `s3` (S3/MinIO, por variáveis de ambiente). Só imagem e PDF, até 10 MB, até 10 por envio. O web baixa via proxy autenticado
   `/arquivos/...` (o navegador nunca tem o token).
6. **Comentários** em tabela única `comentario (entidade, entidade_id)` para chamado e OS. `CHECK` no banco garante que comentário
   de cliente é sempre visível (RN-REF-012); comentário interno é visível ao cliente só se marcado.
7. Abrir/triar/cancelar: admin, gestor, atendente. Comentar e ver: todos os perfis internos.

# ADR-013 — Relatórios e painel (Fatia 13)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **Relatórios** (RF-REF-038) em `/v1/relatorios/*`, agregados em SQL, período em dias de Goiânia:
   - `os`: OS criadas no período por status e por técnico;
   - `faturamento`: valor das OS **finalizadas** no período (serviços + peças − desconto) por dia, recebido no período
     (parcelas baixadas) e a receber em aberto;
   - `sla`: chamados abertos no período — concluídos no prazo × fora do prazo (inclui abertos já vencidos), por prioridade;
   - `pecas`: peças consumidas (saídas − estornos de OS) com custo;
   - comissões: reaproveita o relatório da F8 (Financeiro → Comissões), que já bate com as baixas (CA-REF-006).
2. **Painel inicial** (`/relatorios/painel`): indicadores operacionais para todos os perfis internos (técnico só as próprias OS);
   indicadores financeiros apenas para admin/gestor/financeiro.
3. **Visual**: números em destaque + tabelas (o formato mais legível para estes dados); um único gráfico de barras (valor por
   dia, uma série, uma cor, dica ao passar o mouse, todos os dias do período no eixo) sempre acompanhado da tabela com os mesmos
   números. Sem biblioteca de gráficos.
4. BI avançado fica fora (fase 2 / sempre fora de escopo).

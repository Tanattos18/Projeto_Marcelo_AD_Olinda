# ADR-007 — Estoque (Fatia 7)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **`mov_estoque` é o histórico** (RF-REF-020): entrada, saída por OS, estorno por OS e ajuste. `qtd` com sinal e `saldo_apos`
   (saldo da peça logo após o movimento). `CHECK` garante o sinal por tipo e que movimento de OS tenha `os_id`.
2. **`peca.estoque_atual` só muda por movimento**, sempre com `SELECT … FOR UPDATE` na peça: duas baixas simultâneas não leem o
   mesmo saldo.
3. **Baixa por OS na finalização** (CA-REF-003), na mesma transação. Baixa só a diferença entre o usado na OS e o já baixado
   (soma dos movimentos da OS): reabrir e mudar peças gera saída ou **estorno** apenas do delta — nunca baixa em dobro.
4. **RN-REF-002**: se alguma peça ficaria negativa, a finalização é bloqueada (409 com a lista) até um gestor/admin autorizar a
   OS (`estoque_autorizado_por/em`, auditado). Com autorização o saldo pode ficar negativo. A tela da OS mostra o alerta antes.
5. **Ajuste de inventário** informa o saldo contado (motivo obrigatório); o sistema grava a diferença.
6. **Alerta de mínimo** (RF-REF-021): peças ativas com saldo < mínimo, na tela de Estoque e na de Peças.
7. Movimentar: admin, gestor, estoque. Consultar: todos os perfis internos.

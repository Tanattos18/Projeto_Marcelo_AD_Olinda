# ADR-008 — Financeiro e comissões (Fatia 8)

- Status: aceito (fórmula de comissão = padrão da RN-REF-006, a confirmar com o cliente)
- Data: 2026-12-05

## Decisões

1. **Contas a receber por OS finalizada**, em 1–24 parcelas com intervalo configurável (padrão 30 dias). Valor = serviços + peças −
   desconto. Divisão em centavos com a sobra na 1ª parcela (a soma sempre bate). Uma OS fatura uma vez; para refaturar, o gestor
   cancela as parcelas em aberto (com motivo) e fatura de novo.
2. **Baixa** registra data, forma de pagamento e valor pago (padrão = valor da parcela). Pagamento parcial fica para depois (backlog).
   Estorno de baixa: gestor/admin, com motivo; bloqueado se a comissão da parcela já foi paga ao técnico.
3. **Comissão nasce na baixa de cada parcela** (não no faturamento), com competência no mês do pagamento. Assim o relatório de
   comissão do mês bate com as contas a receber baixadas no mês (CA-REF-006).
4. **Fórmula (RN-REF-006)**: `comissão = % do técnico × base`; base padrão = serviços + peças com o desconto já abatido (= valor da
   parcela). Configurável em `empresa_config.regra_comissao_json.base`: `servicos_e_pecas` (padrão) ou `servicos` (só a fração de
   serviços, desconto rateado). O % é copiado do técnico no momento da baixa.
5. Contas e comissões: admin, gestor, financeiro. Técnico vê só as próprias comissões. Pagar comissão marca como paga (sem
   integração bancária).

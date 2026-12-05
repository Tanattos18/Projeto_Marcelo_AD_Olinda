# ADR-004 — Orçamentos e PDF (Fatia 4)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **Orçamento pertence a um chamado** aberto; número `ORC-AAAA-NNNN`. Itens de serviço ou peça do catálogo, com descrição
   copiada (o PDF antigo não muda se o catálogo mudar). Preço padrão do catálogo, editável por item.
2. **Dinheiro em `Decimal`** (Prisma/Postgres `numeric(12,2)`), nunca `float`; `CHECK` garante `total = subtotal - desconto` e
   desconto entre 0 e o subtotal.
3. **Ciclo**: rascunho → enviado → aprovado | reprovado. Aprovado/reprovado são definitivos (409 ao editar).
   Orçamento vencido (validade < hoje em Goiânia) não pode ser aprovado.
4. **Aprovação formal** registra `aprovado_por`, `aprovado_em`, `aprovado_ip` e `aprovado_via` (`interno` | `portal`) —
   RN-REF-012/013. Gancho `depois` na mesma transação para gerar a OS (F5, RN-REF-004).
5. **Reprovar** exige motivo e encerra o chamado com esse motivo (RN-REF-004).
6. **PDF com Puppeteer 23** (última versão com build CommonJS; a 24+ é só ESM e quebra Jest/Nest CJS). Um Chrome headless é
   reaproveitado entre chamadas e relançado se cair. `PUPPETEER_EXECUTABLE_PATH` permite usar um Chrome já instalado —
   o `scripts/preparar-env.mjs` detecta um (o download do Puppeteer falhou ao extrair em pasta com acento).
   Todo dado do usuário no HTML do PDF passa por `esc()`.
7. Envio: nesta fatia "marcar como enviado" + baixar PDF. Envio por WhatsApp é a F10.

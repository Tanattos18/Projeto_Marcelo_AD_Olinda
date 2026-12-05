# ADR-006 — Execução da OS (Fatia 6)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **Checklist configurável por serviço** (RF-REF-015): `checklist_modelo` (lista de perguntas) ligado ao `servico`. O checklist da OS
   é montado na leitura = perguntas dos modelos dos serviços da OS ∪ respostas já gravadas (`os.checklist_json`), sem perder
   resposta se o modelo mudar. Respostas: OK / Não OK / N/A + observação.
2. **Fotos** `os_foto` com tipo antes/depois/laudo/assinatura (foto do documento assinado), `criado_offline` e `id_cliente`
   único — reenvio da mesma foto pelo app não duplica (preparação da F12). Só JPEG/PNG/WebP, 10 MB.
3. **Assinatura em tela** desenhada em `<canvas>` (dedo/caneta/mouse, pointer events) e enviada como PNG com o nome de quem assinou.
4. **Finalização (RN-REF-001)** só a partir de "em execução" e com diagnóstico, solução e assinatura (em tela ou foto do documento);
   a API devolve 422 com a lista do que falta. Ao finalizar a última OS aberta, o chamado é concluído. Gancho na mesma transação
   para a baixa de estoque (F7).
5. **Reabertura (RN-REF-010)**: OS finalizada é imutável; reabrir exige gestor/admin e motivo, grava `os_reabertura` e volta a OS
   para execução (e o chamado para atendimento).
6. **PDF da OS (CA-REF-004)** com dados do cliente, itens, checklist, laudo, fotos e assinatura (imagens embutidas em data URI).
7. Execução liberada ao técnico da OS (escopo) e aos perfis de escritório.

# ADR-011 — Portal do cliente (Fatia 11)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **Login só por convite** (seção 5.8, RN-REF-014): o atendente gera o convite na ficha do cliente (link de uso único, 7 dias;
   pode ir pelo WhatsApp). O aceite cria o usuário `cliente_portal` ligado ao cliente (`usuario.cliente_id`, com `CHECK`:
   portal ⇔ tem cliente). Admin não cria login de portal pela tela de usuários. Aceite marca o convite como usado antes de criar
   o login (dois aceites simultâneos não passam).
2. **Escopo (RN-REF-011)**: o JWT do portal carrega `cli` (cliente). Toda rota `/v1/portal/*` filtra por ele; recurso de outro
   cliente → 404 (não revela que existe). Rotas internas continuam fechadas (`cliente_portal` fora de `INTERNOS` → 403).
3. **O que o cliente vê**: chamados (lista, linha do tempo com mudanças de status e OS, anexos, comentários visíveis),
   equipamentos, orçamentos a partir de "enviado" (rascunho é interno), NFS-e autorizadas/canceladas e PDFs. Nunca custo, margem,
   comissão, observações internas da triagem nem nome completo do técnico.
4. **Aprovação pelo portal = aprovação formal** (RN-REF-013): mesma rotina da aprovação interna com `aprovado_via=portal`, IP real
   (X-Forwarded-For do BFF) e usuário do portal; gera a OS na mesma transação. Recusar exige motivo e encerra o chamado.
5. **Abrir chamado**: origem `portal`, cliente informa a urgência (a triagem ajusta), fotos pela câmera do celular.
6. Web: rotas `/portal/*` com layout próprio e enxuto; quem é `cliente_portal` e cai no painel é mandado ao portal, e vice-versa.

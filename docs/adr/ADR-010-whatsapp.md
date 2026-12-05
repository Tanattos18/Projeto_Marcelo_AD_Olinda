# ADR-010 — WhatsApp com adaptador (Fatia 10)

- Status: aceito
- Data: 2026-12-05

## Decisões

1. **Interface `WhatsAppProvider`** (`enviar`) escolhida por `WHATSAPP_PROVIDER`:
   - `manual` (MVP, padrão): devolve o link `wa.me/<55+DDD+número>?text=…`; o atendente conclui pelo WhatsApp dele. Não lê
     conversas. O sistema registra a mensagem enviada e o documento anexado.
   - `cloud_api` (fase 2): classe existe e responde 501 — envio programático, webhook e templates só quando o cliente contratar.
2. **PDF por link público temporário** (`documento_publico`): token aleatório (só o hash no banco), 7 dias, contador de acessos.
   O cliente abre `WEB_URL/d/<token>` sem login; o Next repassa para `GET /v1/publico/documentos/:token`. Link expirado → 410 com
   mensagem amigável. (WhatsApp por `wa.me` não anexa arquivos; o link resolve isso nos dois modos.)
3. **Inbox** (`wa_conversa` por telefone, `wa_mensagem`): mensagens enviadas e respostas registradas manualmente, com vínculo a
   cliente, chamado e OS (RF-REF-025/026). Telefone normalizado para `55DDDNÚMERO`.
4. Enviar orçamento em rascunho por WhatsApp o marca como **enviado** (RF-REF-011).
5. **LGPD**: cliente sem consentimento de comunicação → envio permitido (documento que ele mesmo pediu), mas a tela avisa.
   Premissa a validar no kickoff de LGPD (F14).
6. Perfis: admin, gestor, atendente, financeiro.

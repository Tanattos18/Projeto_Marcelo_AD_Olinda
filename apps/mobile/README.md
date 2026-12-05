# App do técnico (Expo, offline-first)

App Android/iOS para o técnico executar a OS em campo, **com ou sem internet**.

## O que faz

- Login (online; offline por até 7 dias após o último login online).
- Lista das OS do técnico — **hoje** e **semana**.
- Iniciar atendimento, checklist, laudo (diagnóstico/solução), fotos antes/depois/laudo (comprimidas no aparelho),
  assinatura do cliente na tela ou foto do documento assinado, finalizar.
- Tudo é gravado primeiro no **SQLite** do aparelho e entra numa **fila**. Ao reconectar (e a cada minuto) o app envia:
  1. fotos e assinaturas; 2. a fila, em ordem; 3. baixa as OS atualizadas.
- **Indicador permanente** no topo: online/sem internet e quantas pendências faltam sincronizar. Toque para sincronizar agora.
- Falha de rede → tenta de novo com espera crescente (5 s, 10 s, 20 s… até 10 min).
- Recusa do servidor (OS cancelada, reatribuída ou já finalizada) → o item sai da fila e aparece como "recusado".

Regra de conflito (RN-REF-015): checklist, laudo, fotos e assinatura feitos no app valem; agendamento e status da OS
(cancelada, reatribuída, finalizada) valem os do servidor.

## Rodar

1. Descubra o IP da sua máquina na rede (ex.: `ipconfig` → `192.168.0.10`). O celular precisa estar na mesma rede Wi-Fi.
2. Na pasta `apps/mobile`, crie `.env` com:

   ```
   EXPO_PUBLIC_API_URL=http://192.168.0.10:3333
   ```

3. Suba a API (na raiz: `iniciar.bat` ou `pnpm dev`).
4. O app usa módulos nativos (SQLite, câmera, assinatura em WebView), então precisa de um **development build**
   (não roda no Expo Go puro):

   ```bash
   pnpm --filter @refrigeracao/mobile exec expo run:android
   ```

   ou na nuvem: `npx eas-cli@latest build --profile development --platform android`.
5. Entre com um usuário de perfil **Técnico** que tenha ficha em Técnicos e OS agendadas.

## Verificar

```bash
pnpm --filter @refrigeracao/mobile typecheck
pnpm --filter @refrigeracao/mobile exec expo export --platform android   # gera o bundle (valida imports)
```

O fluxo de sincronização do lado da API é testado em `apps/api/test/app-tecnico.e2e-spec.ts`
(ordem, reenvio sem duplicar, conflitos).

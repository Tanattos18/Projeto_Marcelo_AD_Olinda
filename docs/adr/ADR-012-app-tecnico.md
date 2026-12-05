# ADR-012 — App do técnico offline-first (Fatia 12)

- Status: aceito; **pendente teste em campo em aparelho real** (rede instável)
- Data: 2026-12-05

## Decisões

1. **Expo SDK 58 / React Native 0.88**, sem Expo Router (3 telas com estado simples: login, lista, OS). Módulos: expo-sqlite,
   expo-secure-store, expo-crypto, expo-image-picker, expo-image-manipulator, expo-file-system, NetInfo,
   react-native-signature-canvas (+ webview). Precisa de development build (módulos nativos).
2. **SQLite local** com 4 tabelas: `os` (cópia JSON das OS baixadas), `fila` (mutações ordenadas por `seq`), `fotos`,
   `assinaturas`. Toda ação aplica na cópia local na hora e entra na fila.
3. **API de sync** (`/v1/app/*`, só perfil técnico):
   - `GET /app/os`: OS do técnico de hoje até +6 dias + todas em execução, com cliente, local, equipamento, itens e checklist.
   - `POST /app/mutacoes`: lote ordenado `iniciar | checklist | laudo | finalizar`, **idempotente por id** (`app_mutacao`):
     reenvio devolve o resultado gravado sem executar de novo. Resposta por item: ok / erro / conflito.
   - Fotos e assinatura usam os endpoints da F6; foto com `idCliente` não duplica no reenvio.
4. **Ordem do sync**: fotos e assinaturas → fila → download. O "finalizar" de uma OS espera os uploads dela terminarem (senão o
   servidor recusaria por falta de assinatura).
5. **Conflito (RN-REF-015)**: checklist/laudo/fotos/assinatura do app vencem (no download, campos com pendência local não são
   sobrescritos); OS cancelada, reatribuída ou finalizada no servidor recusa a mutação (`conflito`), que vira erro visível.
6. **Retry**: erro de rede/5xx → backoff exponencial (5 s … 10 min). 4xx → erro final (não adianta repetir).
7. **Fotos** comprimidas no aparelho (lado maior 1600 px, JPEG 70%).
8. **Login offline** por 7 dias (N da seção 5.9 — premissa): guarda `SHA-256(sal:email:senha)` no SecureStore, nunca a senha;
   tokens também no SecureStore.
9. Verificado: typecheck, lint e bundle Android de produção (Metro/Hermes). **Não rodado em aparelho** neste ambiente.

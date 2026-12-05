# apps/mobile — App do técnico (React Native + Expo)

Reservado para a **F12** (app offline-first com SQLite + fila de mutações + sync).

Nada é instalado aqui antes da F12 de propósito: Expo traz React Native e uma árvore grande de dependências
que deixaria o `pnpm install` do monorepo lento e pode conflitar com a versão de React do Next.
Veja `docs/adr/ADR-001-estrutura-inicial.md`.

Na F12: `pnpm create expo-app apps/mobile` e incluir `apps/mobile` em `pnpm-workspace.yaml`.

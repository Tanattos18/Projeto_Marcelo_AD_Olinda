import 'server-only';
import type { Pagina } from '@refrigeracao/shared';
import type { ItemCatalogo } from '@/components/itens-editor';
import { api } from './api';

/** Serviços e peças ativos para os editores de itens. shortcut: até 100 de cada; paginar/buscar se o catálogo crescer. */
export async function carregarCatalogo() {
  const [s, p] = await Promise.all([
    api<Pagina<ItemCatalogo>>('/servicos?porPagina=100'),
    api<Pagina<ItemCatalogo>>('/pecas?porPagina=100'),
  ]);
  return { servicos: s.itens, pecas: p.itens };
}

'use client';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from './ui';

export type ItemCatalogo = { id: string; codigo: string; descricao: string; preco: string; unidade?: string };
export type ItemLinha = { tipo: 'servico' | 'peca'; refId: string; qtd: string; precoUnit: string };

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** Aceita "1.234,56" ou "1234.56". */
export const numBR = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v) || 0;

/**
 * Editor de itens (serviços e peças) com totais ao vivo. Envia os itens no campo oculto `itens` (JSON).
 * O cálculo aqui é só visual; o valor oficial é recalculado pela API.
 */
export function ItensEditor({
  servicos,
  pecas,
  inicial,
  descontoInicial = '0',
  comDesconto = true,
}: {
  servicos: ItemCatalogo[];
  pecas: ItemCatalogo[];
  inicial: ItemLinha[];
  descontoInicial?: string;
  comDesconto?: boolean;
}) {
  const [linhas, setLinhas] = useState<ItemLinha[]>(inicial.length ? inicial : [{ tipo: 'servico', refId: '', qtd: '1', precoUnit: '' }]);
  const [desconto, setDesconto] = useState(descontoInicial);
  const catalogo = (t: ItemLinha['tipo']) => (t === 'servico' ? servicos : pecas);
  const muda = (i: number, p: Partial<ItemLinha>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const subtotal = linhas.reduce((s, l) => s + Math.round(numBR(l.qtd) * numBR(l.precoUnit) * 100) / 100, 0);

  const json = JSON.stringify(
    linhas
      .filter((l) => l.refId)
      .map((l) => ({
        tipo: l.tipo,
        [l.tipo === 'servico' ? 'servicoId' : 'pecaId']: l.refId,
        qtd: numBR(l.qtd),
        precoUnit: numBR(l.precoUnit),
      })),
  );

  return (
    <div className="space-y-3">
      <input type="hidden" name="itens" value={json} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted uppercase">
            <tr>
              <th className="py-2 pr-2 font-medium">Tipo</th>
              <th className="py-2 pr-2 font-medium">Item</th>
              <th className="w-24 py-2 pr-2 font-medium">Qtd</th>
              <th className="w-32 py-2 pr-2 font-medium">Unitário (R$)</th>
              <th className="w-28 py-2 pr-2 text-right font-medium">Total</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => (
              <tr key={i} className="align-top">
                <td className="py-1 pr-2">
                  <Select
                    value={l.tipo}
                    aria-label={`Tipo do item ${i + 1}`}
                    onChange={(e) => muda(i, { tipo: e.target.value as ItemLinha['tipo'], refId: '', precoUnit: '' })}
                    className="w-28"
                  >
                    <option value="servico">Serviço</option>
                    <option value="peca">Peça</option>
                  </Select>
                </td>
                <td className="py-1 pr-2">
                  <Select
                    value={l.refId}
                    aria-label={`Item ${i + 1}`}
                    onChange={(e) => {
                      const cat = catalogo(l.tipo).find((c) => c.id === e.target.value);
                      muda(i, { refId: e.target.value, precoUnit: cat ? Number(cat.preco).toFixed(2).replace('.', ',') : '' });
                    }}
                  >
                    <option value="">Escolha…</option>
                    {catalogo(l.tipo).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.codigo} — {c.descricao}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="py-1 pr-2">
                  <Input value={l.qtd} inputMode="decimal" aria-label={`Quantidade do item ${i + 1}`} onChange={(e) => muda(i, { qtd: e.target.value })} />
                </td>
                <td className="py-1 pr-2">
                  <Input value={l.precoUnit} inputMode="decimal" aria-label={`Preço do item ${i + 1}`} onChange={(e) => muda(i, { precoUnit: e.target.value })} />
                </td>
                <td className="py-3 pr-2 text-right whitespace-nowrap">{brl(Math.round(numBR(l.qtd) * numBR(l.precoUnit) * 100) / 100)}</td>
                <td className="py-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="px-2"
                    aria-label={`Remover item ${i + 1}`}
                    onClick={() => setLinhas((ls) => ls.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="button" variant="outline" onClick={() => setLinhas((ls) => [...ls, { tipo: 'servico', refId: '', qtd: '1', precoUnit: '' }])}>
        <Plus className="h-4 w-4" /> Adicionar item
      </Button>
      <div className="ml-auto max-w-xs space-y-2 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
        {comDesconto && (
          <label className="flex items-center justify-between gap-3">
            <span>Desconto (R$)</span>
            <Input name="desconto" value={desconto} inputMode="decimal" onChange={(e) => setDesconto(e.target.value)} className="w-32 text-right" />
          </label>
        )}
        <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
          <span>Total</span>
          <span>{brl(subtotal - (comDesconto ? numBR(desconto) : 0))}</span>
        </div>
      </div>
    </div>
  );
}

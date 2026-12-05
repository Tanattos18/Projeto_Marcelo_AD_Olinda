'use client';
import { useState } from 'react';
import { Input } from './ui';

export type Resposta = { pergunta: string; resposta: 'ok' | 'nao_ok' | 'na' | null; obs?: string };
const OPCOES = [
  ['ok', 'OK'],
  ['nao_ok', 'Não OK'],
  ['na', 'N/A'],
] as const;

/** Checklist da OS; envia as respostas no campo oculto `respostas` (JSON). */
export function ChecklistEditor({ inicial, travado }: { inicial: Resposta[]; travado: boolean }) {
  const [itens, setItens] = useState(inicial);
  const muda = (i: number, p: Partial<Resposta>) => setItens((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <div className="space-y-3">
      <input type="hidden" name="respostas" value={JSON.stringify(itens)} />
      {itens.map((c, i) => (
        <fieldset key={c.pergunta} className="rounded-md border border-border p-3" disabled={travado}>
          <legend className="px-1 text-sm font-medium">{c.pergunta}</legend>
          <div className="flex flex-wrap items-center gap-2">
            {OPCOES.map(([v, l]) => (
              <label
                key={v}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm ${c.resposta === v ? (v === 'nao_ok' ? 'border-danger bg-red-50 text-danger' : 'border-primary bg-primary-soft text-primary') : 'border-border'}`}
              >
                <input type="radio" className="sr-only" name={`r-${i}`} checked={c.resposta === v} onChange={() => muda(i, { resposta: v })} />
                {l}
              </label>
            ))}
            <Input value={c.obs ?? ''} placeholder="Observação" aria-label={`Observação: ${c.pergunta}`} onChange={(e) => muda(i, { obs: e.target.value })} className="min-w-40 flex-1" />
          </div>
        </fieldset>
      ))}
    </div>
  );
}

'use client';
import { useRef, useState } from 'react';
import type { Endereco } from '@refrigeracao/shared';
import { Input } from './ui';

const CAMPOS: { k: keyof Endereco; label: string; col: string; obrigatorio?: boolean }[] = [
  { k: 'cep', label: 'CEP', col: 'sm:col-span-2', obrigatorio: true },
  { k: 'logradouro', label: 'Logradouro', col: 'sm:col-span-4', obrigatorio: true },
  { k: 'numero', label: 'Número', col: 'sm:col-span-2', obrigatorio: true },
  { k: 'complemento', label: 'Complemento', col: 'sm:col-span-4' },
  { k: 'bairro', label: 'Bairro', col: 'sm:col-span-3', obrigatorio: true },
  { k: 'cidade', label: 'Cidade', col: 'sm:col-span-2', obrigatorio: true },
  { k: 'uf', label: 'UF', col: 'sm:col-span-1', obrigatorio: true },
];

/** Campos de endereço com nome `prefixo.campo`; preenche pelo CEP (ViaCEP) ao sair do campo. */
export function EnderecoCampos({ valor, prefixo = 'end' }: { valor?: Partial<Endereco>; prefixo?: string }) {
  const form = useRef<HTMLDivElement>(null);
  const [aviso, setAviso] = useState('');

  async function buscarCep(cep: string) {
    const d = cep.replace(/\D/g, '');
    if (d.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`).then((x) => x.json());
      if (r.erro) return setAviso('CEP não encontrado.');
      setAviso('');
      const set = (k: string, v: string) => {
        const el = form.current?.querySelector<HTMLInputElement>(`[name="${prefixo}.${k}"]`);
        if (el && v) el.value = v;
      };
      set('logradouro', r.logradouro);
      set('bairro', r.bairro);
      set('cidade', r.localidade);
      set('uf', r.uf);
      set('ibge', r.ibge);
      form.current?.querySelector<HTMLInputElement>(`[name="${prefixo}.numero"]`)?.focus();
    } catch {
      setAviso('Não foi possível consultar o CEP; preencha manualmente.');
    }
  }

  return (
    <div ref={form} className="grid gap-4 sm:grid-cols-6">
      <input type="hidden" name={`${prefixo}.ibge`} defaultValue={valor?.ibge ?? ''} />
      {CAMPOS.map(({ k, label, col, obrigatorio }) => (
        <label key={k} className={`block space-y-1.5 ${col}`}>
          <span className="text-sm font-medium text-slate-700">{label}</span>
          <Input
            name={`${prefixo}.${k}`}
            defaultValue={valor?.[k] ?? ''}
            required={obrigatorio}
            maxLength={k === 'uf' ? 2 : undefined}
            inputMode={k === 'cep' ? 'numeric' : undefined}
            onBlur={k === 'cep' ? (e) => buscarCep(e.target.value) : undefined}
          />
        </label>
      ))}
      {aviso && <p className="text-sm text-muted sm:col-span-6">{aviso}</p>}
    </div>
  );
}

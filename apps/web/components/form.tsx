'use client';
import { startTransition, useActionState, useRef } from 'react';
import type { Estado } from '@/app/actions';
import { Alerta, Button } from './ui';

/**
 * Formulário ligado a uma server action, com estado de envio e mensagem de erro/sucesso.
 * Envia via onSubmit (e não `action=`) porque o React 19 limpa o form após todo envio — inclusive com erro,
 * o que apagaria o que o usuário digitou. Aqui só limpa em sucesso e quando `limpar` (formulários de criação).
 */
export function Form({
  action,
  children,
  enviar,
  className,
  limpar = false,
}: {
  action: (s: Estado, f: FormData) => Promise<Estado>;
  children: React.ReactNode;
  enviar: string;
  className?: string;
  limpar?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [estado, acao, pendente] = useActionState(async (s: Estado, f: FormData) => {
    const r = await action(s, f);
    if (limpar && r?.ok) ref.current?.reset();
    return r;
  }, undefined);

  return (
    <form
      ref={ref}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => acao(dados));
      }}
      className={className ?? 'space-y-4'}
    >
      {children}
      <Alerta>{estado?.erro}</Alerta>
      <Alerta tipo="ok">{estado?.ok}</Alerta>
      {estado?.link && (
        <a href={estado.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-md bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700">
          Abrir WhatsApp e enviar
        </a>
      )}
      <Button type="submit" disabled={pendente} className="w-full sm:w-auto">
        {pendente ? 'Enviando…' : enviar}
      </Button>
    </form>
  );
}

'use client';
import { useActionState } from 'react';
import type { Estado } from '@/app/actions';
import { Alerta, Button } from './ui';

/** Formulário ligado a uma server action, com estado de envio e mensagem de erro/sucesso. */
export function Form({
  action,
  children,
  enviar,
  className,
}: {
  action: (s: Estado, f: FormData) => Promise<Estado>;
  children: React.ReactNode;
  enviar: string;
  className?: string;
}) {
  const [estado, acao, pendente] = useActionState(action, undefined);
  return (
    <form action={acao} className={className ?? 'space-y-4'}>
      {children}
      <Alerta>{estado?.erro}</Alerta>
      <Alerta tipo="ok">{estado?.ok}</Alerta>
      <Button type="submit" disabled={pendente} className="w-full sm:w-auto">
        {pendente ? 'Enviando…' : enviar}
      </Button>
    </form>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LogOut, Snowflake } from 'lucide-react';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { logoutAction } from '@/app/actions';
import { Button } from '@/components/ui';

const MENU = [
  ['/portal', 'Meus chamados'],
  ['/portal/chamados/novo', 'Abrir chamado'],
  ['/portal/orcamentos', 'Orçamentos'],
  ['/portal/equipamentos', 'Equipamentos'],
  ['/portal/notas', 'Notas fiscais'],
] as const;

/** Portal do cliente: navegação simples, sem nada do painel interno (seção 5.8). */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [eu, empresa] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<{ nomeFantasia: string }>('/empresa-config')]);
  if (eu.perfil !== 'cliente_portal') redirect('/');

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/portal" className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
              <Snowflake aria-hidden className="h-4 w-4" />
            </span>
            {empresa.nomeFantasia}
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden text-muted sm:inline">{eu.nome}</span>
            <form action={logoutAction}>
              <Button variant="ghost" className="px-2" aria-label="Sair" title="Sair"><LogOut className="h-4 w-4" /></Button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-4xl gap-1 overflow-x-auto px-4 pb-2 text-sm" aria-label="Portal">
          {MENU.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-md px-3 py-1.5 whitespace-nowrap text-slate-700 hover:bg-slate-100">
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}

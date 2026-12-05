import { LogOut } from 'lucide-react';
import { redirect } from 'next/navigation';
import { PERFIL_LABEL, type UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { logoutAction } from '@/app/actions';
import { Sidebar } from '@/components/sidebar';
import { Button } from '@/components/ui';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [eu, empresa] = await Promise.all([
    api<UsuarioPublico>('/auth/me'),
    api<{ nomeFantasia: string }>('/empresa-config'),
  ]);
  // Cliente do portal nunca vê o painel interno (seção 5.8).
  if (eu.perfil === 'cliente_portal') redirect('/portal');

  return (
    <div className="min-h-screen">
      <Sidebar perfil={eu.perfil} empresa={empresa.nomeFantasia} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-4 border-b border-border bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="text-right leading-tight">
            <p className="text-sm font-medium">{eu.nome}</p>
            <p className="text-xs text-muted">{PERFIL_LABEL[eu.perfil]}</p>
          </div>
          <form action={logoutAction}>
            <Button variant="ghost" className="px-2" aria-label="Sair" title="Sair">
              <LogOut className="h-4 w-4" />
            </Button>
          </form>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

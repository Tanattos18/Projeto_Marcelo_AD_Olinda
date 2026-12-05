'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  BarChart3, Boxes, CalendarDays, ClipboardList, FileText, LayoutDashboard, Menu, MessageCircle,
  Receipt, Settings, Users, Wallet, Wrench, X, Building2, Snowflake, Hammer, Package, HardHat, ListChecks,
} from 'lucide-react';
import type { Perfil } from '@refrigeracao/shared';
import { cn } from './ui';

type Item = { href: string; label: string; icon: typeof Users; perfis?: Perfil[]; fatia?: string };

const ITENS: Item[] = [
  { href: '/', label: 'Início', icon: LayoutDashboard },
  { href: '/clientes', label: 'Clientes', icon: Building2 },
  { href: '/chamados', label: 'Chamados', icon: ClipboardList },
  { href: '/orcamentos', label: 'Orçamentos', icon: FileText },
  { href: '/os', label: 'Ordens de serviço', icon: Wrench },
  { href: '/agenda', label: 'Agenda', icon: CalendarDays },
  { href: '/servicos', label: 'Serviços', icon: Hammer },
  { href: '/pecas', label: 'Peças', icon: Package },
  { href: '/tecnicos', label: 'Técnicos', icon: HardHat },
  { href: '/checklists', label: 'Checklists', icon: ListChecks },
  { href: '/estoque', label: 'Estoque', icon: Boxes },
  { href: '/financeiro', label: 'Financeiro', icon: Wallet, perfis: ['admin', 'gestor', 'financeiro', 'tecnico'] },
  { href: '/nfse', label: 'NFS-e', icon: Receipt, perfis: ['admin', 'gestor', 'financeiro', 'atendente'] },
  { href: '/whatsapp', label: 'WhatsApp', icon: MessageCircle, perfis: ['admin', 'gestor', 'atendente', 'financeiro'] },
  { href: '/relatorios', label: 'Relatórios', icon: BarChart3, fatia: 'F13' },
  { href: '/usuarios', label: 'Usuários', icon: Users, perfis: ['admin'] },
  { href: '/configuracoes', label: 'Configurações', icon: Settings, perfis: ['admin'] },
];

export function Sidebar({ perfil, empresa }: { perfil: Perfil; empresa: string }) {
  const path = usePathname();
  const [aberto, setAberto] = useState(false);
  const itens = ITENS.filter((i) => !i.perfis || i.perfis.includes(perfil));

  return (
    <>
      <button
        className="fixed top-3 left-3 z-40 rounded-md p-2 hover:bg-slate-100 lg:hidden"
        onClick={() => setAberto(true)}
        aria-label="Abrir menu"
      >
        <Menu className="h-5 w-5" />
      </button>
      {aberto && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setAberto(false)} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-white transition-transform lg:translate-x-0',
          aberto ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
            <Snowflake aria-hidden className="h-4 w-4" />
          </span>
          <span className="truncate font-semibold">{empresa}</span>
          <button className="ml-auto p-1 lg:hidden" onClick={() => setAberto(false)} aria-label="Fechar menu">
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {itens.map(({ href, label, icon: Icon, fatia }) => {
            const ativo = href === '/' ? path === '/' : path.startsWith(href);
            const classe = 'flex items-center gap-3 rounded-md px-3 py-2 text-sm';
            return fatia ? (
              <span key={href} className={cn(classe, 'cursor-not-allowed text-slate-400')} title="Disponível nas próximas entregas">
                <Icon aria-hidden className="h-4 w-4" />
                {label}
                <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">em breve</span>
              </span>
            ) : (
              <Link
                key={href}
                href={href}
                onClick={() => setAberto(false)}
                className={cn(classe, ativo ? 'bg-primary-soft font-medium text-primary' : 'text-slate-700 hover:bg-slate-100')}
              >
                <Icon aria-hidden className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

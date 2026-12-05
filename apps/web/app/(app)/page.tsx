import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { brl } from '@/lib/formato';
import { Card } from '@/components/ui';

type Painel = {
  chamadosAbertos: number;
  slaAlerta: number;
  slaEstourado: number;
  osHoje: number;
  osEmExecucao: number;
  osAguardandoAgenda: number;
  pecasAbaixoMinimo: number;
  orcamentosAguardando?: number;
  aReceber?: number;
  vencido?: number;
  parcelasVencidas?: number;
  recebidoMes?: number;
};

function Indicador({ rotulo, valor, href, atencao }: { rotulo: string; valor: string | number; href: string; atencao?: boolean }) {
  return (
    <Link href={href}>
      <Card className={`h-full p-4 transition-colors hover:border-primary ${atencao ? 'border-amber-300 bg-amber-50' : ''}`}>
        <p className="flex items-center gap-1 text-sm text-muted">
          {atencao && <AlertTriangle aria-label="Atenção" className="h-4 w-4 text-amber-700" />}
          {rotulo}
        </p>
        <p className="text-2xl font-semibold tabular-nums">{valor}</p>
      </Card>
    </Link>
  );
}

/** Painel inicial: o que precisa de atenção agora. Números financeiros só para gestão. */
export default async function InicioPage() {
  const [eu, p] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<Painel>('/relatorios/painel')]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Olá, {eu.nome.split(' ')[0]}</h1>
        <p className="text-sm text-muted">Resumo de hoje.</p>
      </div>
      <section className="space-y-3">
        <h2 className="font-medium">Operação</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Indicador rotulo="OS hoje" valor={p.osHoje} href="/agenda" />
          <Indicador rotulo="Em execução" valor={p.osEmExecucao} href="/os?status=em_execucao" />
          <Indicador rotulo="OS sem agenda" valor={p.osAguardandoAgenda} href="/os?status=aberta" atencao={p.osAguardandoAgenda > 0} />
          <Indicador rotulo="Chamados em andamento" valor={p.chamadosAbertos} href="/chamados" />
          <Indicador rotulo="SLA vencendo (≥ 80%)" valor={p.slaAlerta} href="/chamados" atencao={p.slaAlerta > 0} />
          <Indicador rotulo="SLA estourado" valor={p.slaEstourado} href="/chamados" atencao={p.slaEstourado > 0} />
          <Indicador rotulo="Peças abaixo do mínimo" valor={p.pecasAbaixoMinimo} href="/estoque" atencao={p.pecasAbaixoMinimo > 0} />
          {p.orcamentosAguardando != null && (
            <Indicador rotulo="Orçamentos aguardando cliente" valor={p.orcamentosAguardando} href="/orcamentos?status=enviado" />
          )}
        </div>
      </section>
      {p.aReceber != null && (
        <section className="space-y-3">
          <h2 className="font-medium">Financeiro</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Indicador rotulo="Recebido no mês" valor={brl(p.recebidoMes ?? 0)} href="/relatorios" />
            <Indicador rotulo="A receber" valor={brl(p.aReceber)} href="/financeiro" />
            <Indicador rotulo={`Vencido (${p.parcelasVencidas} parcela(s))`} valor={brl(p.vencido ?? 0)} href="/financeiro?status=vencidas" atencao={(p.vencido ?? 0) > 0} />
          </div>
        </section>
      )}
    </div>
  );
}

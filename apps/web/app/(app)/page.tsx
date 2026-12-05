import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { Card } from '@/components/ui';

export default async function InicioPage() {
  const eu = await api<UsuarioPublico>('/auth/me');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Olá, {eu.nome.split(' ')[0]}</h1>
        <p className="text-sm text-muted">Bem-vindo ao Sistema de Refrigeração.</p>
      </div>
      <Card>
        <h2 className="mb-1 font-medium">Painel</h2>
        <p className="text-sm text-muted">
          Os indicadores (chamados abertos, OS do dia, SLA, faturamento) aparecem aqui conforme os módulos forem
          entregues.
        </p>
      </Card>
    </div>
  );
}

import Link from 'next/link';
import type { Pagina, UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { pode } from '@/lib/formato';
import { emitirAvulsaAction } from './actions';
import { Form } from '@/components/form';
import { NotaFiscal, type Nota } from '@/components/nfse-card';
import { Campo, Card, Label, Select } from '@/components/ui';

type NotaLista = Nota & { cliente: { nome: string }; os: { id: string; numero: string } | null };

export default async function NfsePage() {
  const [eu, notas] = await Promise.all([api<UsuarioPublico>('/auth/me'), api<Pagina<NotaLista>>('/nfse?porPagina=100')]);
  const emissor = pode(eu.perfil, 'financeiro');
  const clientes = emissor ? (await api<Pagina<{ id: string; nome: string }>>('/clientes?porPagina=100')).itens : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">NFS-e</h1>
        <p className="text-sm text-muted">Notas de serviço (Goiânia). Para emitir pela OS, abra a OS finalizada.</p>
      </div>

      <Card className="divide-y divide-border p-0">
        {notas.itens.length === 0 && <p className="p-6 text-sm text-muted">Nenhuma nota emitida.</p>}
        {notas.itens.map((n) => (
          <div key={n.id} className="p-4">
            <p className="mb-1 text-sm">
              <b>{n.cliente.nome}</b>
              {n.os && <> · <Link href={`/os/${n.os.id}`} className="font-mono text-primary hover:underline">{n.os.numero}</Link></>}
              {!n.os && <span className="text-muted"> · avulsa</span>}
            </p>
            <NotaFiscal n={n} podeCancelar={pode(eu.perfil, 'cancelarOs')} />
          </div>
        ))}
      </Card>

      {emissor && (
        <Card>
          <h2 className="mb-3 font-medium">Nota avulsa (sem OS)</h2>
          <Form action={emitirAvulsaAction} enviar="Emitir NFS-e">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="clienteId">Cliente</Label>
                <Select id="clienteId" name="clienteId" required defaultValue="">
                  <option value="" disabled>Escolha…</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Select>
              </div>
              <Campo nome="valor" label="Valor (R$)" required inputMode="decimal" />
              <Campo nome="codigoFiscal" label="Código fiscal (LC 116)" required placeholder="14.01" pattern="\d{1,2}\.\d{2}" />
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">Discriminação do serviço</span>
              <textarea name="discriminacao" required minLength={5} rows={3} className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary" />
            </label>
          </Form>
        </Card>
      )}
    </div>
  );
}

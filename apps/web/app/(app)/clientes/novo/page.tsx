import Link from 'next/link';
import { criarClienteAction } from '../../cadastros-actions';
import { ClienteCampos } from '@/components/cliente-campos';
import { Form } from '@/components/form';
import { Card } from '@/components/ui';

export default function NovoClientePage() {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/clientes" className="text-sm text-primary hover:underline">← Clientes</Link>
        <h1 className="text-2xl font-semibold">Novo cliente</h1>
      </div>
      <Card>
        <Form action={criarClienteAction} enviar="Criar cliente">
          <ClienteCampos />
        </Form>
      </Card>
    </div>
  );
}

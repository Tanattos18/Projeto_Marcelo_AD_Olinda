import { Snowflake } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { aceitarConviteAction } from '@/app/portal/actions';
import { Form } from '@/components/form';
import { Alerta, Card, Input, Label } from '@/components/ui';

/** Aceite do convite do portal: o cliente define nome e senha (sem cadastro aberto). */
export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await fetch(`${API_URL}/v1/portal-convites/validar/${encodeURIComponent(token)}`, { cache: 'no-store' });
  const convite = r.ok ? ((await r.json()) as { email: string }) : null;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-2 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
            <Snowflake aria-hidden className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-semibold">Portal do cliente</h1>
        </div>
        <Card>
          {!convite ? (
            <Alerta>Convite inválido, expirado ou já utilizado. Peça um novo à empresa.</Alerta>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted">Crie seu acesso para acompanhar chamados, aprovar orçamentos e baixar documentos.</p>
              <Form action={aceitarConviteAction} enviar="Criar acesso">
                <input type="hidden" name="token" value={token} />
                <div className="space-y-1.5">
                  <Label>E-mail</Label>
                  <Input value={convite.email} disabled aria-label="E-mail" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nome">Seu nome</Label>
                  <Input id="nome" name="nome" required minLength={2} autoComplete="name" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="senha">Senha (mínimo 8 caracteres)</Label>
                  <Input id="senha" name="senha" type="password" required minLength={8} autoComplete="new-password" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirmacao">Confirme a senha</Label>
                  <Input id="confirmacao" name="confirmacao" type="password" required minLength={8} autoComplete="new-password" />
                </div>
              </Form>
            </>
          )}
        </Card>
      </div>
    </main>
  );
}

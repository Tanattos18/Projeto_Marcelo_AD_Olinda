import Link from 'next/link';
import { redefinirSenhaAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Alerta, Card, Input, Label } from '@/components/ui';

export default async function RedefinirSenhaPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">Nova senha</h2>
      {!token ? (
        <Alerta>Link inválido. Solicite um novo.</Alerta>
      ) : (
        <Form action={redefinirSenhaAction} enviar="Salvar nova senha">
          <input type="hidden" name="token" value={token} />
          <div className="space-y-1.5">
            <Label htmlFor="novaSenha">Nova senha (mínimo 8 caracteres)</Label>
            <Input id="novaSenha" name="novaSenha" type="password" minLength={8} autoComplete="new-password" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirmacao">Confirme a senha</Label>
            <Input id="confirmacao" name="confirmacao" type="password" minLength={8} autoComplete="new-password" required />
          </div>
        </Form>
      )}
      <Link href="/esqueci-senha" className="mt-4 inline-block text-sm text-primary hover:underline">
        Solicitar novo link
      </Link>
    </Card>
  );
}

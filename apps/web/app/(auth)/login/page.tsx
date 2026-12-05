import Link from 'next/link';
import { loginAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Alerta, Card, Input, Label } from '@/components/ui';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ senha?: string; convite?: string }> }) {
  const { senha, convite } = await searchParams;
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">Entrar</h2>
      {convite === 'aceito' && (
        <div className="mb-4">
          <Alerta tipo="ok">Acesso criado. Entre com seu e-mail e senha.</Alerta>
        </div>
      )}
      {senha === 'redefinida' && (
        <div className="mb-4">
          <Alerta tipo="ok">Senha redefinida. Entre com a nova senha.</Alerta>
        </div>
      )}
      <Form action={loginAction} enviar="Entrar">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="senha">Senha</Label>
            <Link href="/esqueci-senha" className="text-sm text-primary hover:underline">
              Esqueci a senha
            </Link>
          </div>
          <Input id="senha" name="senha" type="password" autoComplete="current-password" required />
        </div>
      </Form>
    </Card>
  );
}

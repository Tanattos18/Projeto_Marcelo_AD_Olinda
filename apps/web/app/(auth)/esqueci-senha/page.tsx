import Link from 'next/link';
import { esqueciSenhaAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Card, Input, Label } from '@/components/ui';

export default function EsqueciSenhaPage() {
  return (
    <Card>
      <h2 className="mb-1 text-lg font-semibold">Recuperar senha</h2>
      <p className="mb-4 text-sm text-muted">Informe seu e-mail para receber o link de redefinição.</p>
      <Form action={esqueciSenhaAction} enviar="Enviar link">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </div>
      </Form>
      <Link href="/login" className="mt-4 inline-block text-sm text-primary hover:underline">
        Voltar para o login
      </Link>
    </Card>
  );
}

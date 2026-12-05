import { PERFIS, PERFIL_LABEL, type UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { alterarUsuarioAction, criarUsuarioAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Card, Input, Label, Select } from '@/components/ui';

const opcoesPerfil = PERFIS.map((p) => (
  <option key={p} value={p}>
    {PERFIL_LABEL[p]}
  </option>
));

export default async function UsuariosPage() {
  const usuarios = await api<UsuarioPublico[]>('/usuarios');
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Usuários</h1>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-border bg-slate-50 text-left text-xs text-muted uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">E-mail</th>
              <th className="px-4 py-3 font-medium">Perfil / Ativo</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0 align-top">
                <td className="px-4 py-3 font-medium">{u.nome}</td>
                <td className="px-4 py-3 text-muted">{u.email}</td>
                <td className="px-4 py-3">
                  <Form action={alterarUsuarioAction} enviar="Salvar" className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="id" value={u.id} />
                    <Select name="perfil" defaultValue={u.perfil} aria-label={`Perfil de ${u.nome}`} className="w-44">
                      {opcoesPerfil}
                    </Select>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="ativo" defaultChecked={u.ativo} className="h-4 w-4 accent-primary" />
                      Ativo
                    </label>
                  </Form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <h2 className="mb-4 font-medium">Novo usuário</h2>
        <Form action={criarUsuarioAction} limpar enviar="Criar usuário">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome</Label>
              <Input id="nome" name="nome" required minLength={2} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" name="email" type="email" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="perfil">Perfil</Label>
              <Select id="perfil" name="perfil" defaultValue="atendente">
                {opcoesPerfil}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha inicial (mín. 8)</Label>
              <Input id="senha" name="senha" type="password" required minLength={8} autoComplete="new-password" />
            </div>
          </div>
        </Form>
      </Card>
    </div>
  );
}

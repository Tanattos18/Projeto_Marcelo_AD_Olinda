import Link from 'next/link';
import type { UsuarioPublico } from '@refrigeracao/shared';
import { api } from '@/lib/api';
import { brl, num, pode } from '@/lib/formato';
import { alterarTecnicoAction, criarTecnicoAction } from '../cadastros-actions';
import { Form } from '@/components/form';
import { Badge, Campo, Card, Label, Select, Tabela, Td, Th } from '@/components/ui';

type Tecnico = {
  id: string;
  especialidades: string[];
  custoHora: string;
  comissaoPct: string;
  ativo: boolean;
  usuario: { nome: string; email: string; ativo: boolean };
};

function Campos({ t }: { t?: Tecnico }) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <Campo
        nome="especialidades"
        label="Especialidades (separe por vírgula)"
        valor={t?.especialidades.join(', ')}
        placeholder="Split, VRF, Câmara fria"
        className="sm:col-span-2"
      />
      <Campo nome="custoHora" label="Custo/hora (R$)" valor={t?.custoHora} required inputMode="decimal" />
      <Campo nome="comissaoPct" label="Comissão (%)" valor={t?.comissaoPct} required inputMode="decimal" />
    </div>
  );
}

export default async function TecnicosPage() {
  const eu = await api<UsuarioPublico>('/auth/me');
  const editor = pode(eu.perfil, 'tecnicos');
  const [tecnicos, disponiveis] = await Promise.all([
    api<Tecnico[]>('/tecnicos'),
    editor ? api<{ id: string; nome: string; email: string }[]>('/tecnicos/usuarios-disponiveis') : [],
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Técnicos</h1>

      <Tabela>
        <thead>
          <tr>
            <Th>Técnico</Th>
            <Th>Especialidades</Th>
            <Th className="text-right">Custo/hora</Th>
            <Th className="text-right">Comissão</Th>
          </tr>
        </thead>
        <tbody>
          {tecnicos.length === 0 && (
            <tr>
              <Td className="text-muted">Nenhum técnico cadastrado.</Td>
            </tr>
          )}
          {tecnicos.map((t) => (
            <tr key={t.id}>
              <Td>
                {editor ? (
                  <details>
                    <summary className="cursor-pointer font-medium text-primary">{t.usuario.nome}</summary>
                    <div className="mt-3 w-[min(80vw,560px)]">
                      <Form action={alterarTecnicoAction} enviar="Salvar">
                        <input type="hidden" name="id" value={t.id} />
                        <Campos t={t} />
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="ativo" defaultChecked={t.ativo} className="h-4 w-4 accent-primary" /> Ativo
                        </label>
                      </Form>
                    </div>
                  </details>
                ) : (
                  <span className="font-medium">{t.usuario.nome}</span>
                )}
                <span className="block text-xs text-muted">{t.usuario.email}</span>
                {(!t.ativo || !t.usuario.ativo) && <Badge tom="inativo">inativo</Badge>}
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {t.especialidades.map((e) => <Badge key={e}>{e}</Badge>)}
                </div>
              </Td>
              <Td className="text-right">{brl(t.custoHora)}</Td>
              <Td className="text-right">{num(t.comissaoPct)}%</Td>
            </tr>
          ))}
        </tbody>
      </Tabela>

      {editor && (
        <Card>
          <h2 className="mb-1 font-medium">Novo técnico</h2>
          <p className="mb-4 text-sm text-muted">
            O técnico precisa ter um login com perfil <b>Técnico</b>.{' '}
            {eu.perfil === 'admin' && (
              <Link href="/usuarios" className="text-primary hover:underline">Criar usuário</Link>
            )}
          </p>
          {disponiveis.length === 0 ? (
            <p className="text-sm text-muted">Nenhum usuário com perfil Técnico sem ficha.</p>
          ) : (
            <Form action={criarTecnicoAction} limpar enviar="Cadastrar técnico">
              <div className="space-y-1.5">
                <Label htmlFor="usuarioId">Usuário</Label>
                <Select id="usuarioId" name="usuarioId" required className="max-w-sm">
                  {disponiveis.map((u) => (
                    <option key={u.id} value={u.id}>{u.nome} — {u.email}</option>
                  ))}
                </Select>
              </div>
              <Campos />
            </Form>
          )}
        </Card>
      )}
    </div>
  );
}

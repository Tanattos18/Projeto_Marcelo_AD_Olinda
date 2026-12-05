import { api } from '@/lib/api';
import { salvarEmpresaAction } from '@/app/actions';
import { Form } from '@/components/form';
import { Card, Input, Label } from '@/components/ui';

type Config = {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoMunicipal: string | null;
  email: string | null;
  telefone: string | null;
  enderecoJson: Record<string, string | undefined>;
};

function Campo({ nome, label, valor, ...p }: { nome: string; label: string; valor?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{label}</Label>
      <Input id={nome} name={nome} defaultValue={valor ?? ''} {...p} />
    </div>
  );
}

export default async function ConfiguracoesPage() {
  const c = await api<Config>('/empresa-config');
  const e = c.enderecoJson;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dados da empresa</h1>
      <Card>
        <Form action={salvarEmpresaAction} enviar="Salvar">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nome="razaoSocial" label="Razão social" valor={c.razaoSocial} required />
            <Campo nome="nomeFantasia" label="Nome fantasia" valor={c.nomeFantasia} required />
            <Campo nome="cnpj" label="CNPJ (só números)" valor={c.cnpj} required inputMode="numeric" pattern="\d{14}" />
            <Campo nome="inscricaoMunicipal" label="Inscrição municipal" valor={c.inscricaoMunicipal} />
            <Campo nome="email" label="E-mail" valor={c.email} type="email" />
            <Campo nome="telefone" label="Telefone" valor={c.telefone} />
          </div>
          <h2 className="pt-2 font-medium">Endereço</h2>
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="sm:col-span-4"><Campo nome="logradouro" label="Logradouro" valor={e.logradouro} required /></div>
            <div className="sm:col-span-2"><Campo nome="numero" label="Número" valor={e.numero} required /></div>
            <div className="sm:col-span-3"><Campo nome="complemento" label="Complemento" valor={e.complemento} /></div>
            <div className="sm:col-span-3"><Campo nome="bairro" label="Bairro" valor={e.bairro} required /></div>
            <div className="sm:col-span-3"><Campo nome="cidade" label="Cidade" valor={e.cidade} required /></div>
            <div className="sm:col-span-1"><Campo nome="uf" label="UF" valor={e.uf} required maxLength={2} /></div>
            <div className="sm:col-span-2"><Campo nome="cep" label="CEP" valor={e.cep} required inputMode="numeric" /></div>
          </div>
        </Form>
      </Card>
    </div>
  );
}
